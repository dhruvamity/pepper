/** The optional features: timer, tuning, daily goals, retention, announcements, the turntable and Salt's focus tools. */
import { expect, test } from "@playwright/test";
import { api, authenticate, login, origin, playing, seed, tone } from "./fixtures";

let data: Awaited<ReturnType<typeof seed>>;
test.beforeAll(async () => { data = await seed(); });

test("sleep timer dial starts, counts down and cancels", async ({ context, page }) => {
  await authenticate(context, data.listener);
  await page.goto(origin + `/playlist/${data.a.id}`);
  await page.getByRole("button", { name: `Play ${data.a.name}`, exact: true }).first().click();
  await playing(page, data.ids[0]);
  await page.getByRole("button", { name: "Playback settings" }).first().click();
  const sheet = page.getByRole("dialog", { name: "Playback settings" });
  await sheet.getByRole("option", { name: "5 minutes", exact: true }).click();
  await sheet.getByRole("button", { name: "Start", exact: true }).click();
  await expect(sheet.getByRole("timer")).toHaveText(/^4:5\d$|^5:00$/);
  await sheet.getByRole("button", { name: "Cancel timer" }).click();
  await expect(sheet.getByRole("listbox", { name: "Minutes" })).toBeVisible();
});

test("tuning a mix steers the picks and survives a reload", async ({ context, page }) => {
  await authenticate(context, data.listener);
  const home = await api("/api/home", data.listener);
  const mix = home.sections.find((s: { kind: string }) => s.kind === "mixes").items[0];
  await page.goto(origin + `/mix/${mix.id}`);
  await page.getByRole("button", { name: "Tune this mix" }).click();
  const energy = page.getByRole("slider", { name: "Energy" });
  const tuned = page.waitForResponse((r) => r.url().includes("/api/radio?") && r.url().includes("energy=100"));
  await energy.focus();
  await energy.press("End");
  expect((await tuned).status()).toBe(200);
  await page.reload();
  await page.getByRole("button", { name: "Tune this mix" }).click();
  await expect(page.getByRole("slider", { name: "Energy" })).toHaveValue("100");
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByRole("slider", { name: "Energy" })).toHaveValue("50");
});

test("a play counts toward today, and the admin sees sources and retention", async ({ context, page }) => {
  // Both listeners need a saved profile to belong to a joining week, even when this test runs alone.
  const me = await api("/api/me", data.listener);
  await api("/api/me", data.admin);
  await api("/api/events/play", data.listener, { events: [{ trackId: data.ids[0], startedAt: Date.now() - 40_000, listenedMs: 30_000, durationMs: 30_000, endReason: "ended", source: { type: "mix", id: "m" }, sessionId: "optional", tz: 0 }] });
  const stats = await api("/api/me/stats?tz=0", data.listener);
  expect(stats.days.today.plays).toBeGreaterThanOrEqual(1);
  await api("/api/admin/retention", data.listener, undefined, "GET", 403);
  const retention = await api("/api/admin/retention", data.admin);
  const newest = retention.cohorts.at(-1);
  expect(newest.size).toBeGreaterThanOrEqual(2);
  expect(newest.retention[0]).toBeGreaterThan(0);
  expect(me.user.uid).toBeTruthy();
  await authenticate(context, data.admin);
  await page.goto(origin + "/admin");
  await expect(page.getByRole("heading", { name: "Plays by source" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Weekly retention table" })).toBeVisible();
  await page.getByRole("button", { name: "Source table" }).click();
  await expect(page.getByRole("region", { name: "Plays by source table" })).toBeVisible();
});

test("announcements stay dismissed and lead into Salt's focus tools", async ({ context, page }) => {
  const listener = await login("E2E Announcements");
  await api("/api/me", listener);
  await api("/api/me/onboarding", listener, { artistIds: [] });
  await authenticate(context, listener);
  await context.route("**/api/salt/stream/**", (route) => route.fulfill({ contentType: "audio/wav", body: tone(211) }));
  await page.goto(origin + "/");
  const news = page.getByRole("list", { name: "Announcements" });
  await news.getByRole("button", { name: /^Dismiss \d+ new songs? in the library$/ }).click();
  await page.reload();
  await expect(news.getByRole("button", { name: "Switch to Salt" })).toBeVisible();
  await expect(news.getByText(/new songs? in the library/)).toHaveCount(0);
  await news.getByRole("button", { name: "Switch to Salt" }).click();
  await expect(page.getByRole("heading", { name: "Salt Deep Focus Universe" })).toBeVisible();
  await expect(page.getByTestId("salt-orb")).toBeAttached();
  await page.getByRole("button", { name: "Start 25 min focus" }).click();
  await expect(page.getByText(/Focus session: 2[45]:\d\d left/)).toBeVisible();
  await page.getByRole("button", { name: "End session" }).click();
  await expect(page.getByRole("button", { name: "Start 25 min focus" })).toBeVisible();
});

test("the login turntable plays only when asked", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem("pepper.lastCoverColor", "#1d4ed8");
    const Native = window.AudioContext;
    (window as unknown as { decks: AudioContext[] }).decks = [];
    window.AudioContext = class extends Native {
      constructor() { super(); (window as unknown as { decks: AudioContext[] }).decks.push(this); }
    };
  });
  const decks = () => page.evaluate(() => (window as unknown as { decks: AudioContext[] }).decks.map((d) => d.state));
  await page.goto(origin + "/login");
  const play = page.getByRole("button", { name: "Play the record" });
  await expect(play).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("img", { name: "The record, still in its sleeve" })).toBeVisible();
  expect(await decks()).toEqual([]);
  await play.click();
  await expect(page.getByRole("button", { name: "Pause the record" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(decks).toEqual(["running"]);
  const record = page.getByRole("img", { name: "The record on the platter; drag it to scratch" });
  const turned = () => record.locator("div").first().evaluate((el) => (el as HTMLElement).style.transform);
  await expect.poll(turned).toContain("rotate");
  const box = (await record.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5, { steps: 5 });
  await page.mouse.up();
  await page.getByRole("radio", { name: "45" }).click();
  await page.getByRole("button", { name: "Pause the record" }).click();
  await expect(page.getByRole("button", { name: "Play the record" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("a phone reaches the timer from the song menu", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await authenticate(context, data.listener);
  const page = await context.newPage();
  try {
    await page.goto(origin + `/playlist/${data.a.id}`);
    await page.getByRole("button", { name: /^More options for / }).first().click();
    await page.getByRole("button", { name: "Sleep timer & playback" }).click();
    await expect(page.getByRole("dialog", { name: "Playback settings" }).getByRole("listbox", { name: "Minutes" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  } finally { await context.close(); }
});

test("admins edit library songs from Salt mode too", async ({ context, page }) => {
  await authenticate(context, data.admin);
  await context.addInitScript(() => localStorage.setItem("pepper.appMode", "salt"));
  await page.goto(origin + "/admin/library");
  await page.getByRole("button", { name: "Edit E2E Song One", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Edit track" });
  await expect(editor.getByRole("button", { name: "Save", exact: true })).toBeVisible();
});
