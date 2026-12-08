import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { config, requireUser, getTrack, storage, presignGet } = vi.hoisted(() => {
  const presignGet = vi.fn();
  return {
    config: { auth: "firebase", storage: { kind: "s3" } },
    requireUser: vi.fn(),
    getTrack: vi.fn(),
    storage: { kind: "s3", presignGet },
    presignGet,
  };
});
vi.mock("@/lib/server/env", () => ({ config }));
vi.mock("@/lib/server/auth", () => ({ requireUser }));
vi.mock("@/lib/server/db", () => ({ repo: async () => ({ getTrack }) }));
vi.mock("@/lib/server/storage", () => ({ provider: () => storage }));

import { GET, POST } from "@/app/api/alexa/route";
import { HttpError } from "@/lib/server/http";

const speaker = { name: "Bedroom Echo Dot", flow: "1234" };
const trackId = "t0123456789abcde";
const audio = { provider: "r2", key: `audio/${trackId}.m4a`, contentType: "audio/mp4" };
const signedUrl = `https://storage.example/${audio.key}?signature=temporary`;
const linkedDevice = { id: "bedroom-echo", name: "Bedroom Echo Dot", capability: "speakers" };
const send = vi.fn();

function discover(flows: { requestRef: string; name: string; isEnabled: boolean }[] = []) {
  vi.stubEnv("ALEXA_SPEAKERS", "");
  send.mockImplementation(async (url: string) => {
    if (url.endsWith("/devices")) return Response.json({ success: true, data: [linkedDevice, { id: "door-routine", name: "Door routine", capability: "routines" }] });
    if (url.endsWith("/flows")) return Response.json({ success: true, data: flows });
    if (url.endsWith("/announce")) return Response.json({ success: true, data: "OK" });
    if (url.endsWith("/flow")) return Response.json({ success: true, variableUpdates: [{ name: "PEPPER_AUDIO_URL_1234", created: true }] });
    throw new Error("Unexpected provider call");
  });
}

function playback(speakerId = speaker.flow, id = trackId) {
  return new Request("https://pepper.test/api/alexa", {
    method: "POST",
    body: JSON.stringify({ speakerId, trackId: id }),
  });
}

describe("Alexa playback", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ALEXA_PEPPER_USER_ID", "owner");
    vi.stubEnv("VOICE_MONKEY_API_TOKEN", "test-token");
    vi.stubEnv("ALEXA_SPEAKERS", JSON.stringify([speaker]));
    vi.stubGlobal("fetch", send);
    requireUser.mockResolvedValue({ uid: "owner" });
    getTrack.mockResolvedValue({ id: trackId, audio, durationMs: 255_000 });
    presignGet.mockResolvedValue(signedUrl);
    send.mockImplementation(async () => Response.json({
      success: true,
      variableUpdates: [{ name: "PEPPER_AUDIO_URL_1234", created: true, updated: false }],
    }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    config.auth = "firebase";
  });

  it("lists only configured speakers for the linked account", async () => {
    const response = await GET(playback(), {});
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ speakers: [{ id: "1234", name: "Bedroom Echo Dot" }] });
    requireUser.mockResolvedValue({ uid: "other", isAdmin: true });
    expect(await (await GET(playback(), {})).json()).toEqual({ speakers: [] });
    expect((await POST(playback(), {})).status).toBe(403);
    requireUser.mockRejectedValue(new HttpError(401, "Sign in required"));
    expect((await POST(playback(), {})).status).toBe(401);
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps demo login and invalid configuration from controlling a real speaker", async () => {
    config.auth = "local";
    expect((await POST(playback(), {})).status).toBe(403);
    config.auth = "firebase";
    vi.stubEnv("ALEXA_SPEAKERS", JSON.stringify([speaker, speaker]));
    expect((await POST(playback(), {})).status).toBe(503);
    expect(send).not.toHaveBeenCalled();
  });

  it("sends only the selected track and a temporary URL to the configured Flow", async () => {
    const response = await POST(playback(), {});
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ accepted: true });
    expect(getTrack).toHaveBeenCalledWith(trackId);
    expect(presignGet).toHaveBeenCalledWith(audio.key, { expiresIn: 900, contentType: "audio/mp4" });
    expect(send).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledWith("https://api-v3.voicemonkey.io/flow", expect.objectContaining({
      method: "POST",
      headers: { Authorization: "Bearer test-token", "Content-Type": "application/json" },
      body: JSON.stringify({ flow: "1234", "var-PEPPER_AUDIO_URL_1234": signedUrl }),
      redirect: "error",
    }));
  });

  it("rejects unknown speakers, invalid track IDs, and incompatible tracks before calling Voice Monkey", async () => {
    expect((await POST(playback("9999"), {})).status).toBe(404);
    expect((await POST(playback("1234", "tracks/other"), {})).status).toBe(400);
    expect(getTrack).not.toHaveBeenCalled();
    getTrack.mockResolvedValueOnce(null).mockResolvedValueOnce({ audio: { ...audio, contentType: "audio/flac" } });
    expect((await POST(playback(), {})).status).toBe(404);
    expect((await POST(playback(), {})).status).toBe(422);
    expect(presignGet).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("reports failed URL updates and provider failures without leaking credentials or retrying the Flow", async () => {
    send.mockResolvedValueOnce(Response.json({
      success: true,
      variableUpdates: [{ name: "PEPPER_AUDIO_URL_1234", error: "UPSERT_FAILED" }],
    }));
    expect((await POST(playback(), {})).status).toBe(502);
    expect(send).toHaveBeenCalledOnce();
    send.mockRejectedValueOnce(new Error(`test-token ${signedUrl}`));
    const response = await POST(playback(), {});
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "Pepper couldn't reach Voice Monkey. Check your Echo before retrying." });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("discovers only speakers and sends short audio to the selected speaker without a Flow", async () => {
    discover();
    expect(await (await GET(playback(), {})).json()).toEqual({ speakers: [{ id: linkedDevice.id, name: linkedDevice.name, maxDurationMs: 240_000 }] });
    const id = linkedDevice.id;
    expect((await POST(playback("door-routine"), {})).status).toBe(404);
    expect((await POST(playback(id), {})).status).toBe(422);
    expect(presignGet).not.toHaveBeenCalled();
    getTrack.mockResolvedValueOnce({ id: trackId, audio, durationMs: 240_000 });
    expect((await POST(playback(id), {})).status).toBe(202);
    expect(send).toHaveBeenLastCalledWith("https://api-v3.voicemonkey.io/announce", expect.objectContaining({
      method: "POST",
      headers: { Authorization: "Bearer test-token", "Content-Type": "application/json" },
      body: JSON.stringify({ device: id, audio: signedUrl }),
    }));
  });

  it("discovers the matching enabled Flow for full-length songs", async () => {
    const name = `Pepper: ${linkedDevice.id}`;
    discover([
      { requestRef: "1234", name, isEnabled: true },
      { requestRef: "0001", name, isEnabled: false },
      { requestRef: "0002", name: "Goodnight", isEnabled: true },
    ]);
    expect(await (await GET(playback(), {})).json()).toEqual({ speakers: [{ id: linkedDevice.id, name: linkedDevice.name }] });
    expect((await POST(playback(linkedDevice.id), {})).status).toBe(202);
    expect(send).toHaveBeenLastCalledWith("https://api-v3.voicemonkey.io/flow", expect.objectContaining({
      body: JSON.stringify({ flow: "1234", device: linkedDevice.id, "var-PEPPER_AUDIO_URL_1234": signedUrl }),
    }));
  });

  it("reports a token problem only to the configured Pepper account", async () => {
    vi.stubEnv("VOICE_MONKEY_API_TOKEN", "");
    expect(await (await GET(playback(), {})).json()).toMatchObject({ speakers: [], setupMessage: expect.stringContaining("API token") });
    requireUser.mockResolvedValue({ uid: "other" });
    expect(await (await GET(playback(), {})).json()).toEqual({ speakers: [] });
    expect(send).not.toHaveBeenCalled();
  });
});
