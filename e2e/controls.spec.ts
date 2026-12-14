import { expect, test, type Page } from "@playwright/test";
import { api, authenticate, playing, seed } from "./fixtures";

let data: Awaited<ReturnType<typeof seed>>;
test.beforeAll(async () => { data = await seed(); });
const start = async (page: Page) => {
  await page.goto(`/playlist/${data.curated.id}`);
  await page.getByRole("button", { name: `Play ${data.curated.name}`, exact: true }).first().click();
  await playing(page, data.ids[0]);
};

test("Escape closes one layer at a time", async ({ context, page }) => {
  await authenticate(context, data.listener);
  await start(page);
  await page.getByRole("button", { name: "Open now playing" }).click();
  const player = page.getByRole("dialog", { name: "Now playing" });
  await player.getByRole("button", { name: "More options", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(player).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Android's Back closes the full player and stays on the page", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.addInitScript(() => {
    // Stand in for the system gesture: Back asks the newest live watcher to close.
    const live: EventTarget[] = [];
    (window as unknown as { back(): boolean }).back = () => { const w = live.pop(); w?.dispatchEvent(new Event("close")); return Boolean(w); };
    window.CloseWatcher = class extends EventTarget { constructor() { super(); live.push(this); } destroy() { const i = live.indexOf(this); if (i >= 0) live.splice(i, 1); } };
  });
  await authenticate(context, data.listener);
  const page = await context.newPage();
  const back = () => page.evaluate(() => (window as unknown as { back(): boolean }).back());
  try {
    await start(page);
    await page.getByRole("button", { name: /Now playing:.*Open player/ }).click();
    const player = page.getByRole("dialog", { name: "Now playing" });
    await expect(player).toBeVisible();
    await player.getByRole("button", { name: "More options", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(2);
    expect(await back()).toBe(true);
    await expect(page.getByRole("dialog")).toHaveCount(1);
    expect(await back()).toBe(true);
    await expect(player).toBeHidden();
    expect(await back()).toBe(false); // nothing left open: Back is the browser's again
    await expect(page).toHaveURL(new RegExp(`/playlist/${data.curated.id}$`));
  } finally { await context.close(); }
});

test("Space pauses after a click on Next, and still presses a button reached by Tab", async ({ context, page }) => {
  await authenticate(context, data.listener);
  await start(page);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await playing(page, data.ids[1]);
  await page.keyboard.press("Space");
  await expect.poll(() => page.evaluate(() => window.testAudio.every((a) => a.paused))).toBe(true);
  expect(await page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe("E2E Song Two");
  await page.keyboard.press("Space");
  await playing(page, data.ids[1]);
  await page.keyboard.press("Tab");
  await page.getByRole("button", { name: "Next", exact: true }).focus();
  await page.keyboard.press("Space");
  await playing(page, data.ids[2]);
});

test("songs that can't play stop after three instead of emptying the queue", async ({ context, page }) => {
  await authenticate(context, data.listener);
  await page.route("**/api/storage/**", (route) => route.fulfill({ status: 404, body: "" }));
  await page.goto(`/playlist/${data.curated.id}`);
  await page.getByRole("button", { name: `Play ${data.curated.name}`, exact: true }).first().click();
  await expect(page.getByText("Several songs in a row couldn't play", { exact: false }).first()).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe("E2E Song Three");
  expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe("paused");
});

test("activity is sent while playing, not on a timer while paused", async ({ context, page }) => {
  await api("/api/me", data.listener);
  await authenticate(context, data.listener);
  const sent: { trackId: string | null; playing: boolean }[] = [];
  page.on("request", (r) => { if (r.url().endsWith("/api/listening-activity") && r.method() === "POST") sent.push(r.postDataJSON()); });
  await page.clock.install();
  await start(page);
  await expect.poll(() => sent.some((s) => s.playing && s.trackId === data.ids[0])).toBe(true);
  await page.getByRole("button", { name: "Pause", exact: true }).first().click();
  await expect.poll(() => sent.at(-1)?.playing).toBe(false);
  const count = sent.length;
  await page.clock.runFor(180_000);
  expect(sent.length).toBe(count);
});
