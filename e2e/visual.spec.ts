/**
 * Screenshots and an axe accessibility report for the key screens, in both themes at phone and
 * desktop widths. Runs only with PEPPER_SHOTS set: `PEPPER_SHOTS=.shots/before npm run test:ui`.
 * With PEPPER_AXE_STRICT=1 any serious or critical violation fails the run.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { api, authenticate, login, origin, tone, uploadSong, type List, type Session } from "./fixtures";

const out = process.env.PEPPER_SHOTS;
const strict = Boolean(process.env.PEPPER_AXE_STRICT);
test.skip(!out, "Set PEPPER_SHOTS to capture screenshots");

const THEMES = ["pepper", "salt"] as const;
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 800 } },
} as const;

type Theme = (typeof THEMES)[number];
type Size = keyof typeof SIZES;

interface Finding { screen: string; id: string; impact: string; nodes: number; help: string; targets: string[] }
const findings: Finding[] = [];

const SONGS = [
  ["Midnight Signal", "Nova Vale", "Night Atlas", "#c2412d", "#f59e0b"],
  ["Paper Lanterns", "Nova Vale", "Night Atlas", "#c2412d", "#f59e0b"],
  ["Slow Orbit", "The Quiet Arcade", "Low Tide", "#1d4ed8", "#22d3ee"],
  ["Salt Air", "The Quiet Arcade", "Low Tide", "#1d4ed8", "#22d3ee"],
  ["Glasshouse", "Mira Sol", "Verdant", "#15803d", "#a3e635"],
  ["Copper Wire", "Mira Sol", "Verdant", "#15803d", "#a3e635"],
  ["Violet Hour", "Juno Park", "After Rain", "#7e22ce", "#f472b6"],
  ["Northbound", "Juno Park", "After Rain", "#7e22ce", "#f472b6"],
] as const;

async function art(from: string, to: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="640" height="640" fill="url(#g)"/><circle cx="420" cy="240" r="150" fill="#fff" opacity="0.22"/><rect x="80" y="420" width="360" height="28" rx="14" fill="#000" opacity="0.25"/></svg>`;
  const lg = await sharp(Buffer.from(svg)).webp({ quality: 82 }).toBuffer();
  const sm = await sharp(lg).resize(160, 160).webp({ quality: 80 }).toBuffer();
  return { lg, sm, color: from };
}

let data: { admin: Session; listener: Session; friend: Session; fresh: Session; ids: string[]; curated: List; own: List; albumId: string; artistId: string; friendUid: string; invite: string };

test.beforeAll(async () => {
  if (!out) return;
  test.setTimeout(120_000);
  const admin = await login("Asha Admin", "admin"), listener = await login("Riya Listener"), friend = await login("Kabir Friend"), fresh = await login("New Person"), asker = await login("Devi Asker");
  const ids: string[] = [];
  for (const [i, [title, artist, album, from, to]] of SONGS.entries())
    ids.push(await uploadSong(admin, title, 301 + i * 23, artist, { album, genres: [i % 3 === 0 ? "Pop" : i % 3 === 1 ? "Ambient" : "Indie"], cover: await art(from, to) }));
  const list = async (name: string, trackIds: string[], session: Session): Promise<List> => (await api("/api/playlists", session, { name, trackIds }, "POST", 201)).playlist;
  const curated = await list("Evening Drive", ids, admin);
  await list("Focus Hours", ids.slice(2, 7), admin);
  const own = await list("Riya's Mix", ids.slice(0, 5), listener);
  const me = await api("/api/me", listener), friendMe = await api("/api/me", friend);
  await api("/api/me", asker);
  for (const s of [listener, friend, admin]) await api("/api/me/onboarding", s, { artistIds: [] });
  await api("/api/connections", listener, { userId: friendMe.user.uid }, "POST");
  await api("/api/connections", friend, { userId: me.user.uid, action: "accept" }, "PATCH");
  await api("/api/connections", asker, { userId: me.user.uid }, "POST");
  await api("/api/playlists/" + own.id + "/collaborators", listener, { uid: friendMe.user.uid }, "POST");
  await api("/api/playlists/" + own.id, friend, { add: [ids[6]] }, "PATCH");
  await api("/api/listening-activity", friend, { trackId: ids[2], playing: true, positionMs: 4000 }, "POST");
  const now = Date.now();
  for (let batch = 0; batch < 3; batch++) {
    const events = Array.from({ length: 20 }, (_, i) => {
      const n = batch * 20 + i;
      const full = n % 5 !== 0;
      return { trackId: ids[(n * n + n) % ids.length], startedAt: now - 3600_000 * (1 + ((n * 7) % 150)), listenedMs: full ? 30_000 : 6_000, durationMs: 30_000,
        endReason: full ? "ended" : "skip", source: { type: n % 3 === 0 ? "autoplay" : "playlist", id: curated.id }, sessionId: `shots-${batch}`, tz: 330 };
    });
    await api("/api/events/play", listener, { events });
  }
  for (const id of ids.slice(0, 3)) await api("/api/me/library", listener, { kind: "likes", id, on: true }, "PUT");
  await api("/api/jam-requests", friend, { toUid: me.user.uid, trackId: ids[2] }, "POST", 201);
  const catalog = await api("/api/catalog", listener);
  const first = catalog.tracks.find((t: { id: string }) => t.id === ids[0]);
  const invite = await api("/api/me/invite", friend);
  data = { admin, listener, friend, fresh, ids, curated, own, albumId: first.album.id, artistId: first.artists[0].id, friendUid: friendMe.user.uid, invite: invite.code };
});

test.afterAll(async () => {
  if (!out) return;
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "axe.json"), JSON.stringify(findings, null, 2));
  const totals = new Map<string, { impact: string; screens: number; help: string }>();
  for (const f of findings) {
    const t = totals.get(f.id) ?? { impact: f.impact, screens: 0, help: f.help };
    t.screens++;
    totals.set(f.id, t);
  }
  console.log("axe summary:", totals.size ? "" : "no violations");
  for (const [id, t] of totals) console.log(`  ${t.impact.padEnd(9)} ${id} on ${t.screens} screens: ${t.help}`);
});

/** The collection, detail pages and playable list that exist in each theme's catalog. */
async function screensFor(theme: Theme): Promise<{ pages: [string, string, boolean][]; collection: { path: string; name: string } }> {
  if (theme === "pepper")
    return {
      pages: [
        [`/playlist/${data.curated.id}`, "playlist", false],
        [`/playlist/${data.own.id}`, "playlist-collab", true],
        [`/album/${data.albumId}`, "album", false],
        [`/artist/${data.artistId}`, "artist", false],
        [`/track/${data.ids[0]}`, "track", true],
        ["/genre/pop", "genre", false],
      ],
      collection: { path: `/playlist/${data.curated.id}`, name: data.curated.name },
    };
  const salt = await api("/api/catalog?mode=salt", data.listener);
  const mix = await api("/api/mixes/salt-rain", data.listener);
  const track = salt.tracks[0];
  return {
    pages: [
      ["/mix/salt-rain", "mix", false],
      [`/album/${track.album.id}`, "album", false],
      [`/artist/${track.artists[0].id}`, "artist", false],
      [`/track/${track.id}`, "track", true],
    ],
    collection: { path: "/mix/salt-rain", name: mix.title },
  };
}

async function open(browser: Browser, theme: Theme, size: Size, session?: Session) {
  const context = await browser.newContext({ ...SIZES[size], reducedMotion: "reduce" });
  if (session) await authenticate(context, session);
  await context.addInitScript((mode) => localStorage.setItem("pepper.appMode", mode), theme);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return { context, page, errors };
}

async function settle(page: Page) {
  await page.waitForLoadState("load");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}

/** Grow the window so a screen that scrolls inside the app shell is captured whole. */
async function capture(page: Page, theme: Theme, size: Size, screen: string, tall = false) {
  await settle(page);
  const base = SIZES[size].viewport;
  if (tall) {
    const extra = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll<HTMLElement>("main, .scroll-area")].map((el) => el.scrollHeight - el.clientHeight)));
    if (extra > 0) {
      await page.setViewportSize({ width: base.width, height: Math.min(base.height + extra, 2600) });
      await page.waitForTimeout(250);
    }
  }
  const dir = join(out!, theme, size);
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${screen}.png`) });
  const result = await new AxeBuilder({ page }).analyze();
  for (const v of result.violations)
    findings.push({ screen: `${theme}/${size}/${screen}`, id: v.id, impact: v.impact ?? "minor", nodes: v.nodes.length, help: v.help, targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")) });
  if (strict) expect(result.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), `${theme}/${size}/${screen}`).toEqual([]);
  if (tall) await page.setViewportSize(base);
}

for (const theme of THEMES) {
  for (const size of Object.keys(SIZES) as Size[]) {
    test(`screens: ${theme} ${size}`, async ({ browser }) => {
      test.setTimeout(180_000);
      const signedOut = await open(browser, theme, size);
      await signedOut.page.goto(origin + "/login");
      await expect(signedOut.page.getByLabel("What should we call you?")).toBeVisible();
      await capture(signedOut.page, theme, size, "login");
      await signedOut.page.getByRole("button", { name: "Play the record" }).click();
      await signedOut.page.waitForTimeout(2200);
      await capture(signedOut.page, theme, size, "login-playing");
      await signedOut.context.close();

      const fresh = await open(browser, theme, size, data.fresh);
      await fresh.page.goto(origin + "/onboarding");
      await expect(fresh.page.locator("h1").first()).toBeVisible();
      await capture(fresh.page, theme, size, "onboarding");
      if (theme === "pepper") {
        await fresh.page.goto(origin + "/");
        await expect(fresh.page.getByRole("region", { name: "Pick your favourite artists" })).toBeVisible();
        await capture(fresh.page, theme, size, "home-new");
      }
      await fresh.context.close();

      const { context, page, errors } = await open(browser, theme, size, data.listener);
      // Salt has its own catalog; its audio files are not in the disposable library, so stand one in.
      await context.route("**/api/salt/stream/**", (route) => route.fulfill({ contentType: "audio/wav", body: tone(211) }));
      const content = await screensFor(theme);
      const visit = async (path: string, screen: string, tall = false) => {
        await page.goto(origin + path);
        await expect(page.locator("main h1, main h2").first()).toBeVisible();
        await capture(page, theme, size, screen, tall);
      };
      await visit("/", "home", true);
      if (size === "desktop") {
        await page.keyboard.press("Control+k");
        const quick = page.getByRole("dialog", { name: "Quick search" });
        await quick.getByRole("textbox", { name: "Search songs, artists and albums" }).fill("a");
        await capture(page, theme, size, "quick-search");
        // Arrow keys walk from the field into the results and back.
        await page.keyboard.press("ArrowDown");
        await expect(quick.locator("[data-nav-target]").first()).toBeFocused();
        await page.keyboard.press("ArrowUp");
        await expect(quick.getByRole("textbox")).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(quick).toBeHidden();
      }
      await visit("/search", "search");
      await page.getByRole("textbox", { name: "Search songs, artists and albums" }).fill("a");
      await capture(page, theme, size, "search-results", true);
      await visit("/library", "library");
      for (const [path, screen, tall] of content.pages) await visit(path, screen, tall);
      if (theme === "pepper") {
        const home = await api("/api/home", data.listener);
        await page.goto(origin + `/mix/${home.sections.find((s: { kind: string }) => s.kind === "mixes").items[0].id}`);
        await page.getByRole("button", { name: "Tune this mix" }).click();
        const energy = page.getByRole("slider", { name: "Energy" });
        await energy.focus();
        await energy.press("End");
        await expect(page.getByRole("heading", { name: "Autoplay would pick" })).toBeVisible();
        await page.waitForTimeout(600);
        await capture(page, theme, size, "mix-tuned", true);
        await page.getByRole("button", { name: "Reset" }).click();
        // A single seed leaves songs to pick from, so the preview has something to show.
        await page.goto(origin + `/track/${data.ids[0]}`);
        await page.getByRole("button", { name: "Tune this radio" }).click();
        const slider = page.getByRole("slider", { name: "Familiarity" });
        await slider.focus();
        await slider.press("End");
        await expect(page.getByRole("heading", { name: "Autoplay would pick" }).locator("xpath=../..").getByRole("listitem").first()).toBeVisible();
        await capture(page, theme, size, "radio-tuned", true);
        await page.getByRole("button", { name: "Reset" }).click();
      }
      await visit("/liked", "liked");
      await visit("/stats", "stats", true);
      await visit("/friends", "friends", true);
      await visit(`/user/${data.friendUid}`, "user", true);
      await visit(`/add/${data.invite}`, "invite");
      await visit("/you", "you", true);
      await page.getByRole("button", { name: /^Playback settings/ }).first().click();
      await expect(page.getByRole("dialog", { name: "Playback settings" })).toBeVisible();
      await capture(page, theme, size, "playback-settings");
      await page.getByRole("dialog", { name: "Playback settings" }).getByRole("button", { name: "Start", exact: true }).click();
      await page.getByRole("dialog", { name: "Playback settings" }).getByRole("timer").scrollIntoViewIfNeeded();
      await capture(page, theme, size, "sleep-running");
      await page.getByRole("button", { name: "Cancel timer" }).click();
      await page.keyboard.press("Escape");
      if (theme === "pepper") {
        await page.goto(origin + `/playlist/${data.own.id}`);
        await page.getByRole("button", { name: "Playlist options" }).click();
        await page.getByRole("button", { name: /^Who can see this/ }).click();
        await expect(page.getByRole("dialog", { name: "Who can see this playlist" })).toBeVisible();
        await capture(page, theme, size, "playlist-visibility");
        await page.keyboard.press("Escape");
      }

      await page.goto(origin + content.collection.path);
      await page.getByRole("button", { name: `Play ${content.collection.name}`, exact: true }).first().click();
      await expect.poll(() => page.evaluate(() => window.testAudio?.length ? window.activeAudio().currentTime : 0)).toBeGreaterThan(0.4);
      await page.getByRole("button", { name: "Pause", exact: true }).first().click();
      await capture(page, theme, size, "playing");
      await page.getByRole("button", { name: /^More options for / }).nth(1).click();
      await capture(page, theme, size, "track-menu");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      if (size === "phone") {
        // A swipe across the mini player skips; a tap still opens the full player.
        const mini = page.getByRole("button", { name: /Now playing:.*Open player/ });
        const before = await mini.getAttribute("aria-label");
        const box = (await mini.boundingBox())!;
        await page.mouse.move(box.x + 200, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + 60, box.y + box.height / 2, { steps: 8 });
        await page.mouse.up();
        await expect(mini).not.toHaveAttribute("aria-label", before!);
        await expect(page.getByRole("dialog", { name: "Now playing" })).toBeHidden();
        await page.getByRole("button", { name: /Now playing:.*Open player/ }).click();
        await capture(page, theme, size, "now-playing", true);
      }
      await page.getByRole("button", { name: "Queue", exact: true }).first().click();
      await capture(page, theme, size, "queue");
      await page.goto(origin + "/");
      await page.getByRole("button", { name: "Account", exact: true }).click();
      await capture(page, theme, size, "profile");
      expect(errors).toEqual([]);
      await context.close();

      const staff = await open(browser, theme, size, data.admin);
      for (const [path, screen] of [["/admin", "admin"], ["/admin/upload", "admin-upload"], ["/admin/library", "admin-library"]] as const) {
        await staff.page.goto(origin + path);
        await expect(staff.page.locator("main h1, main h2, main a").first()).toBeVisible();
        await staff.page.waitForTimeout(500);
        await capture(staff.page, theme, size, screen, true);
      }
      // Queue rows without uploading anything, so later runs see the same library.
      await staff.page.goto(origin + "/admin/upload");
      await staff.page.getByRole("switch", { name: "Upload automatically after reading" }).uncheck();
      await staff.page.locator('input[type="file"]').first().setInputFiles([
        { name: "Queue Sample.wav", mimeType: "audio/wav", buffer: tone(523) },
        { name: "Broken File.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("not audio") },
      ]);
      await expect(staff.page.getByRole("button", { name: "Upload", exact: true }).first()).toBeVisible();
      await capture(staff.page, theme, size, "admin-upload-queue", true);
      await staff.page.goto(origin + "/admin/library");
      await staff.page.getByRole("button", { name: /^Edit / }).first().click();
      const editor = staff.page.getByRole("dialog", { name: "Edit track" });
      await expect(editor.getByRole("button", { name: "Save", exact: true })).toBeVisible();
      await capture(staff.page, theme, size, "admin-edit");
      await staff.page.keyboard.press("Escape");
      await expect(editor).toBeHidden();
      expect(staff.errors).toEqual([]);
      await staff.context.close();
    });
  }
}
