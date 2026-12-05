import { autoplay } from "@/lib/recs/autoplay";
import { isKnown, recommend, type RecMode } from "@/lib/recs/engine";
import { readTune, tuneFactor } from "@/lib/recs/tune";
import { requireUser } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";
import { loadRecData } from "@/lib/server/recdata";

const ids = (v: string | null, max: number) => (v ?? "").split(",").filter(Boolean).slice(0, max);

/**
 * GET /api/radio?seeds=a,b&exclude=x,y&limit=30&mode=radio|discover|mix
 *   Song radio and generic recommendations.
 * GET /api/radio?mode=autoplay&seeds=…&skipped=…&anchor=…&exclude=…
 *   Autoplay: seeds are the songs played this session (most recent first), skipped are songs the
 *   listener skipped early, anchor is the album/playlist the session started from.
 * Either mode also takes energy, tempo and familiarity (0..100, 50 neutral): "tune this mix".
 */
export const GET = route(async (req) => {
  const u = await requireUser(req);
  const url = new URL(req.url);
  const seeds = ids(url.searchParams.get("seeds"), 10);
  const exclude = ids(url.searchParams.get("exclude"), 500);
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 30));
  const modeParam = url.searchParams.get("mode");
  const tune = readTune((key) => url.searchParams.get(key));

  if (modeParam === "autoplay") {
    const skipped = ids(url.searchParams.get("skipped"), 10);
    const anchor = ids(url.searchParams.get("anchor"), 10);
    const { data } = await loadRecData(u.uid, [...seeds, ...anchor]);
    return json({ items: autoplay(data, { recent: seeds, skipped, anchor, exclude, limit, tune }) });
  }

  const mode: RecMode = modeParam === "discover" || modeParam === "mix" ? modeParam : seeds.length ? "radio" : "discover";
  const { data } = await loadRecData(u.uid, seeds);
  const options = { mode, seeds: seeds.length ? seeds : undefined, exclude };
  if (!tune) return json({ items: recommend(data, { ...options, limit }) });
  const byId = new Map(data.tracks.map((t) => [t.id, t]));
  const items = recommend(data, { ...options, limit: Math.max(limit * 6, 200) })
    .map((item) => ({ ...item, score: item.score * tuneFactor(byId.get(item.id)!, isKnown(data, item.id), tune) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  return json({ items });
});
