export const ALEXA_DIRECT_AUDIO_LIMIT_MS = 240_000;

export interface AlexaSpeaker {
  id: string;
  name: string;
  maxDurationMs?: number;
}
