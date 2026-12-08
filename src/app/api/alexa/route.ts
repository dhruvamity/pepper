import { z } from "zod";
import { ALEXA_DIRECT_AUDIO_LIMIT_MS } from "@/lib/alexa";
import { alexaConfigFor, listAlexaTargets, playOnAlexa, speakerId } from "@/lib/server/alexa";
import { requireUser } from "@/lib/server/auth";
import { repo } from "@/lib/server/db";
import { HttpError, json, readJson, route } from "@/lib/server/http";

const playback = z.object({
  speakerId,
  trackId: z.string().regex(/^t[0-9a-f]{15}$/),
});

export const GET = route(async (req) => {
  const { uid } = await requireUser(req);
  const alexa = alexaConfigFor(uid);
  if (!alexa) return json({ speakers: [] });
  if (!alexa.token) return json({ speakers: [], setupMessage: "Set Pepper's server-side Voice Monkey API token to connect your speakers." });
  try {
    const targets = await listAlexaTargets(alexa.token, alexa.rawSpeakers);
    return json({ speakers: targets.map(({ id, name, flow }) => ({ id, name, maxDurationMs: flow ? undefined : ALEXA_DIRECT_AUDIO_LIMIT_MS })),
      ...(!targets.length && { setupMessage: "Add an Echo as a Speaker in Voice Monkey." }),
    });
  } catch (error) {
    if (!(error instanceof HttpError)) throw error;
    return json({ speakers: [], setupMessage: error.message });
  }
});

export const POST = route(async (req) => {
  const { uid } = await requireUser(req);
  const alexa = alexaConfigFor(uid);
  if (!alexa) throw new HttpError(403, "Alexa playback is unavailable for this account");
  if (!alexa.token) throw new HttpError(503, "Set Pepper's server-side Voice Monkey API token first");
  const { speakerId, trackId } = playback.parse(await readJson(req));
  const speaker = (await listAlexaTargets(alexa.token, alexa.rawSpeakers)).find(({ id }) => id === speakerId);
  if (!speaker) throw new HttpError(404, "Alexa speaker not found");

  const track = await (await repo()).getTrack(trackId);
  if (!track) throw new HttpError(404, "Track not found");
  await playOnAlexa(alexa.token, speaker, track);
  return json({ accepted: true }, { status: 202 });
});
