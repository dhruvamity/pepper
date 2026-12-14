import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { authenticate, playing, seed, type List } from "./fixtures";

/** Chrome's own list of media sessions: what Android's notification and the Mac's Now Playing are built from. */
async function watchSessions(context: BrowserContext) {
  const internals = await context.newPage();
  await internals.goto("chrome://media-internals/#audio-focus");
  await internals.evaluate(() => {
    const list = document.querySelector<HTMLElement>("#audio-focus-session-list")!;
    const w = window as unknown as { seen: string[] };
    w.seen = [];
    const note = () => {
      const text = list.innerText.replace(/\s+/g, " ").trim();
      const state = !text ? "none" : `${/Active/.test(text) ? "active" : /Suspended/.test(text) ? "suspended" : "inactive"}${/Controllable/.test(text) ? "" : " uncontrollable"}${/Playing/.test(text) ? " playing" : " paused"}`;
      if (w.seen.at(-1) !== state) w.seen.push(state);
    };
    note();
    new MutationObserver(note).observe(list, { childList: true, subtree: true, characterData: true });
  });
  return {
    reset: () => internals.evaluate(() => { const w = window as unknown as { seen: string[] }; w.seen = w.seen.slice(-1); }),
    seen: () => internals.evaluate(() => (window as unknown as { seen: string[] }).seen),
  };
}
const slowAudio = (page: Page, ms: number) => page.route("**/api/storage/**", async (route) => {
  await new Promise((r) => setTimeout(r, ms));
  await route.continue().catch(() => {});
});
const titleOf = (page: Page) => page.evaluate(() => navigator.mediaSession.metadata?.title);

let data: Awaited<ReturnType<typeof seed>>;
test.beforeAll(async () => { data = await seed(); });

async function open(context: BrowserContext, page: Page, list: List) {
  await authenticate(context, data.listener);
  await page.goto(`/playlist/${list.id}`);
  await page.getByRole("button", { name: `Play ${list.name}`, exact: true }).first().click();
  await playing(page, list.trackIds[0]);
}

test("skipping keeps one media session up while the next song loads", async ({ context, page }) => {
  await open(context, page, data.curated);
  const sessions = await watchSessions(context);
  await page.bringToFront();
  await page.waitForTimeout(1200);
  await slowAudio(page, 2500);
  await sessions.reset();

  await page.getByRole("button", { name: "Next", exact: true }).first().click();
  await expect.poll(() => titleOf(page)).toBe("E2E Song Two"); // the new title shows at once
  await playing(page, data.ids[1]);
  await page.waitForTimeout(800);
  expect(await sessions.seen()).not.toContain("none");
  expect((await sessions.seen()).join()).not.toMatch(/inactive|uncontrollable|paused/);

  // Impatient skips, landing before and just after the hand-over settles.
  await page.unroute("**/api/storage/**");
  for (const pause of [0, 0, 150]) {
    await page.getByRole("button", { name: "Next", exact: true }).first().click();
    await page.waitForTimeout(pause);
  }
  await playing(page, data.ids[4]);
  await page.waitForTimeout(800);
  console.log("sessions:", await sessions.seen());
  expect((await sessions.seen()).join()).not.toMatch(/none|inactive|uncontrollable/);
  // Only the current song is audible and the previous one has been let go.
  expect(await page.evaluate(() => window.testAudio.filter((a) => !a.paused).length)).toBe(1);
});

test("a song that ends hands over without dropping the session", async ({ context, page }) => {
  await open(context, page, data.a);
  const sessions = await watchSessions(context);
  await page.bringToFront();
  await page.waitForTimeout(6000); // long enough for the next song to be preloaded
  await sessions.reset();
  await page.evaluate(() => { const a = window.testAudio.find((x) => !x.paused)!; a.currentTime = a.duration - 1.5; });
  await playing(page, data.ids[1]);
  await page.waitForTimeout(800);
  console.log("ended:", await sessions.seen());
  expect((await sessions.seen()).join()).not.toMatch(/none|inactive|uncontrollable/);
});

test("the notification's buttons control Pepper, and position is only re-sent on change", async ({ context, page }) => {
  await context.addInitScript(() => {
    const w = window as unknown as { actions: Record<string, (d: object) => void>; positions: number };
    w.actions = {}; w.positions = 0;
    const set = navigator.mediaSession.setActionHandler.bind(navigator.mediaSession);
    navigator.mediaSession.setActionHandler = (name, fn) => { if (fn) w.actions[name] = fn as never; set(name, fn); };
    const pos = navigator.mediaSession.setPositionState.bind(navigator.mediaSession);
    navigator.mediaSession.setPositionState = (s) => { w.positions++; pos(s); };
  });
  await open(context, page, data.curated);
  const act = (name: string) => page.evaluate((n) => (window as unknown as { actions: Record<string, (d: object) => void> }).actions[n]({}), name);
  await act("nexttrack");
  await playing(page, data.ids[1]);
  await act("pause");
  await expect.poll(() => page.evaluate(() => window.testAudio.every((a) => a.paused))).toBe(true);
  expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe("paused");
  await act("play");
  await playing(page, data.ids[1]);
  await act("previoustrack");
  await playing(page, data.ids[0]);
  await page.waitForTimeout(800);
  const before = await page.evaluate(() => (window as unknown as { positions: number }).positions);
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => (window as unknown as { positions: number }).positions)).toBe(before);
});

test("losing the connection holds the song instead of running through the queue", async ({ context, page }) => {
  await open(context, page, data.curated);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Next", exact: true }).first().click();
  await page.getByRole("button", { name: "Next", exact: true }).first().click();
  await page.waitForTimeout(2500);
  expect(await titleOf(page)).toBe("E2E Song Three");
  await context.setOffline(false);
  await playing(page, data.ids[2]);
});

test("crossfade blends on both elements and leaves one session", async ({ context, page }) => {
  await context.addInitScript(() => {
    const saved = JSON.parse(localStorage.getItem("pepper.player") ?? '{"state":{},"version":1}');
    saved.state.crossfade = 3;
    localStorage.setItem("pepper.player", JSON.stringify(saved));
  });
  await open(context, page, data.a);
  const sessions = await watchSessions(context);
  await page.bringToFront();
  await page.waitForTimeout(6500);
  await sessions.reset();
  await page.evaluate(() => { const a = window.activeAudio(); a.currentTime = a.duration - 4; });
  await expect.poll(() => page.evaluate(() => window.testAudio.filter((a) => !a.paused).map((a) => a.volume > 0.1 && a.volume < 0.99)), { intervals: [100] }).toEqual([true, true]);
  await playing(page, data.ids[1]);
  await expect.poll(() => titleOf(page)).toBe("E2E Song Two");
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.testAudio.filter((a) => !a.paused).map((a) => a.volume))).toEqual([1]);
  expect((await sessions.seen()).join()).not.toMatch(/none|inactive|uncontrollable/);
});

test("repeat one and the end of the queue keep the controls up", async ({ context, page }) => {
  await open(context, page, data.a);
  const sessions = await watchSessions(context);
  await page.bringToFront();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Enable repeat", exact: true }).click();
  await page.getByRole("button", { name: "Enable repeat one", exact: true }).click();
  await sessions.reset();
  await page.evaluate(() => { const a = window.activeAudio(); a.currentTime = a.duration - 1.5; });
  await page.waitForTimeout(3000);
  await playing(page, data.ids[0]);
  expect(await page.evaluate(() => window.activeAudio().currentTime)).toBeLessThan(5);
  expect((await sessions.seen()).join()).not.toMatch(/none|inactive|uncontrollable/);
});

test("the floating window shows and controls what is playing", async ({ context, page }) => {
  await open(context, page, data.curated);
  const opened = context.waitForEvent("page");
  await page.getByRole("button", { name: "Floating player", exact: true }).first().click();
  const float = await opened;
  await expect(float.getByText("E2E Song One")).toBeVisible();
  await float.setViewportSize({ width: 360, height: 148 });
  // Nothing is cut off at the size it opens in.
  expect(await float.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  if (process.env.PEPPER_FLOAT_SHOT) await float.screenshot({ path: process.env.PEPPER_FLOAT_SHOT });
  await float.getByRole("button", { name: "Next", exact: true }).click();
  await playing(page, data.ids[1]);
  await expect(float.getByText("E2E Song Two")).toBeVisible();
  await float.getByRole("button", { name: "Pause", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.testAudio.every((a) => a.paused))).toBe(true);
  await page.getByRole("button", { name: "Close floating player", exact: true }).first().click();
  await expect.poll(() => float.isClosed()).toBe(true);
  await expect(page.getByRole("button", { name: "Floating player", exact: true }).first()).toBeVisible();
});

test("without floating windows (Android) a bubble follows the song", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await context.addInitScript(() => {
    delete (window as unknown as Record<string, unknown>).documentPictureInPicture;
    const open = HTMLVideoElement.prototype.requestPictureInPicture;
    HTMLVideoElement.prototype.requestPictureInPicture = function () { (window as unknown as { bubble: HTMLVideoElement }).bubble = this; return open.call(this); };
  });
  try {
    await open(context, page, data.curated);
    await page.getByRole("button", { name: /Now playing:.*Open player/ }).click();
    await page.getByRole("button", { name: "Floating player", exact: true }).click();
    await expect(page.getByRole("button", { name: "Close floating player", exact: true })).toBeVisible();
    const frames = () => page.evaluate(() => (window as unknown as { bubble: HTMLVideoElement }).bubble.getVideoPlaybackQuality().totalVideoFrames);
    const before = await frames();
    await expect.poll(frames).toBeGreaterThan(before);
    if (process.env.PEPPER_BUBBLE_SHOT) {
      const url = await page.evaluate(() => {
        const v = (window as unknown as { bubble: HTMLVideoElement }).bubble, c = document.createElement("canvas");
        c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d")!.drawImage(v, 0, 0); return c.toDataURL("image/png");
      });
      (await import("node:fs")).writeFileSync(process.env.PEPPER_BUBBLE_SHOT, Buffer.from(url.split(",")[1], "base64"));
    }
    await page.getByRole("button", { name: "Close floating player", exact: true }).click();
    await expect(page.getByRole("button", { name: "Floating player", exact: true })).toBeVisible();
  } finally { await context.close(); }
});

test("Safari's single-element path skips, hands over and resumes", async ({ context, page }) => {
  await context.addInitScript(() => Object.defineProperty(navigator, "vendor", { get: () => "Apple Computer, Inc." }));
  await open(context, page, data.curated);
  const used = () => page.evaluate(() => window.testAudio.filter((a) => a.lastPlay).length);
  await page.getByRole("button", { name: "Next", exact: true }).first().click();
  await playing(page, data.ids[1]);
  await page.evaluate(() => { const a = window.activeAudio(); a.currentTime = a.duration - 1.5; });
  await playing(page, data.ids[2]);
  await page.getByRole("button", { name: "Pause", exact: true }).first().click();
  await expect.poll(() => page.evaluate(() => window.activeAudio().paused)).toBe(true);
  await page.getByRole("button", { name: "Play", exact: true }).first().click();
  await playing(page, data.ids[2]);
  await page.getByRole("button", { name: "Previous", exact: true }).first().click();
  await playing(page, data.ids[1]);
  expect(await used()).toBe(1); // only the element that has permission to play
  await expect(page.getByRole("button", { name: "Floating player", exact: true })).toHaveCount(0);
});
