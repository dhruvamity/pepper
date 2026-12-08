import { z } from "zod";
import { ALEXA_DIRECT_AUDIO_LIMIT_MS } from "@/lib/alexa";
import type { Track } from "@/lib/types";
import { config } from "./env";
import { HttpError } from "./http";
import { provider } from "./storage";

const flowReference = z.string().regex(/^\d{4}$/);
export const speakerId = z.string().min(1).max(128).regex(/^[a-z0-9-]+$/i);
const speakerName = z.string().trim().min(1).max(80);
const speakersSchema = z.array(z.object({
  name: speakerName,
  flow: flowReference,
})).min(1).refine((speakers) => new Set(speakers.map((speaker) => speaker.flow)).size === speakers.length);

type PlaybackTarget = { id: string; name: string; flow?: string; device?: string };

export function alexaConfigFor(uid: string) {
  // Demo identities are chosen by the visitor and can't authorize control of a real Echo.
  if (config.auth !== "firebase" || config.storage.kind !== "s3" || uid !== process.env.ALEXA_PEPPER_USER_ID?.trim()) return null;
  return { token: process.env.VOICE_MONKEY_API_TOKEN?.trim(), rawSpeakers: process.env.ALEXA_SPEAKERS?.trim() };
}

const providerResponse = z.object({
  success: z.boolean().optional(),
  error: z.string().optional(),
  data: z.unknown().optional(),
  variableUpdates: z.array(z.object({ name: z.string(), error: z.string().optional() })).optional(),
});
const devicesSchema = z.array(z.object({ id: speakerId, name: speakerName, capability: z.string() }));
const flowsSchema = z.array(z.object({ requestRef: flowReference, name: z.string(), isEnabled: z.boolean() }));

async function voiceMonkey(token: string, endpoint: "devices" | "flows" | "announce" | "flow", body?: Record<string, string>) {
  let response: Response;
  try {
    response = await fetch(`https://api-v3.voicemonkey.io/${endpoint}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) },
      body: body && JSON.stringify(body),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new HttpError(502, body ? "Pepper couldn't reach Voice Monkey. Check your Echo before retrying." : "Pepper couldn't reach Voice Monkey to load your speakers.");
  }

  const parsed = providerResponse.safeParse(await response.json().catch(() => null));
  const result = parsed.data;
  if (response.ok && result?.success) return result;
  if (result?.error === "MONTHLY_QUOTA_EXCEEDED") throw new HttpError(429, "Voice Monkey's monthly playback limit has been reached");
  if (response.status === 429) throw new HttpError(429, "Voice Monkey is receiving too many requests. Try again shortly.");
  if (response.status === 401) throw new HttpError(503, "Check Pepper's Voice Monkey API token");
  if (result?.error === "FLOW_NOT_FOUND" || result?.error === "FLOW_DISABLED") throw new HttpError(503, "Enable this speaker's playback Flow in Voice Monkey");
  if (result?.error === "DEVICE_NOT_FOUND" || result?.error === "ALEXA_TRIGGER_FAILED") throw new HttpError(502, "Check this speaker's pairing in Voice Monkey and the Alexa app");
  throw new HttpError(502, body ? "Voice Monkey couldn't send the song. Check the Activity Log." : "Voice Monkey couldn't list your Alexa speakers and Flows.");
}

export async function listAlexaTargets(token: string, rawSpeakers?: string): Promise<PlaybackTarget[]> {
  if (rawSpeakers) {
    let parsed: unknown;
    try { parsed = JSON.parse(rawSpeakers); } catch { /* validation below */ }
    const speakers = speakersSchema.safeParse(parsed);
    if (!speakers.success) throw new HttpError(503, "Check Pepper's ALEXA_SPEAKERS configuration");
    return speakers.data.map(({ name, flow }) => ({ id: flow, name, flow }));
  }

  const [deviceResult, flowResult] = await Promise.all([voiceMonkey(token, "devices"), voiceMonkey(token, "flows")]);
  const devices = devicesSchema.safeParse(deviceResult.data);
  const flows = flowsSchema.safeParse(flowResult.data);
  if (!devices.success || !flows.success) throw new HttpError(502, "Voice Monkey returned an invalid device or Flow list");
  return devices.data.filter(({ capability }) => capability === "speakers").map(({ id, name }) => {
    const matches = flows.data.filter((flow) => flow.isEnabled && flow.name === `Pepper: ${id}`);
    return { id, name, device: id, flow: matches.length === 1 ? matches[0].requestRef : undefined };
  });
}

export async function playOnAlexa(token: string, speaker: PlaybackTarget, track: Track) {
  if (!speaker.flow && track.durationMs > ALEXA_DIRECT_AUDIO_LIMIT_MS) {
    throw new HttpError(422, "Songs longer than 4 minutes need a Voice Monkey Long audio Flow for this speaker");
  }
  const storage = provider(track.audio.provider);
  if (storage?.kind !== "s3") throw new HttpError(503, "Alexa needs this song to be stored in R2 or Backblaze B2");
  const { contentType, key } = track.audio;
  if (contentType !== "audio/mpeg" && contentType !== "audio/mp4") {
    throw new HttpError(422, "Alexa playback requires an MP3 or M4A song");
  }

  const url = await storage.presignGet(key, {
    expiresIn: Math.max(15 * 60, Math.ceil(track.durationMs / 1000) + 5 * 60),
    contentType,
  });
  if (!url.startsWith("https://")) throw new HttpError(503, "Alexa needs an HTTPS audio URL");

  if (!speaker.flow && speaker.device) {
    await voiceMonkey(token, "announce", { device: speaker.device, audio: url });
    return;
  }

  if (!speaker.flow) throw new HttpError(503, "This Alexa speaker has no playback target");
  // Voice Monkey variables are account-wide. Give each speaker's Flow its own variable.
  const variable = `PEPPER_AUDIO_URL_${speaker.flow}`;
  const result = await voiceMonkey(token, "flow", {
    flow: speaker.flow,
    ...(speaker.device && { device: speaker.device }),
    [`var-${variable}`]: url,
  });
  const update = result.variableUpdates?.find((item) => item.name === variable);
  if (!update || update.error) throw new HttpError(502, "Voice Monkey couldn't set the audio URL. Check the Flow's Activity Log.");
}
