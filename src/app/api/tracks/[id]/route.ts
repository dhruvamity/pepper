import { getBrainFmTrack, isBrainFmTrack } from "@/lib/salt/brainfm";
import { requireUser } from "@/lib/server/auth";
import { repo } from "@/lib/server/db";
import { HttpError, json, route } from "@/lib/server/http";

/** Full track details (credits, format, lyrics) for the song page and "Show credits". */
export const GET = route<{ params: Promise<{ id: string }> }>(async (req, ctx) => {
  await requireUser(req);
  const { id } = await ctx.params;
  if (isBrainFmTrack(id)) {
    const t = getBrainFmTrack(id);
    if (!t) throw new HttpError(404, "Soundscape not found");
    return json({
      track: {
        ...t,
        format: {
          codec: "mp3",
          container: "mp3",
          bitrate: t.audio.bitrate,
          sampleRate: t.audio.sampleRate,
          channels: 2,
          lossless: false,
          size: t.audio.size,
          provider: t.audio.provider,
        },
      },
      lyrics: null,
    });
  }
  const db = await repo();
  const [track, lyrics] = await Promise.all([db.getTrack(id), db.getLyrics(id)]);
  if (!track) throw new HttpError(404, "Track not found");
  const { audio, uploadedBy: _uploadedBy, ...rest } = track;
  void _uploadedBy;
  return json({
    track: {
      ...rest,
      format: {
        codec: audio.codec,
        container: audio.container,
        bitrate: audio.bitrate,
        sampleRate: audio.sampleRate,
        channels: audio.channels,
        lossless: audio.lossless,
        size: audio.size,
        provider: audio.provider,
      },
    },
    lyrics,
  });
});
