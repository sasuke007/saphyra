import { DeepgramClient } from "@deepgram/sdk";
import type { STTProvider, TranscribeInput, TranscribeResult } from "./types";

/**
 * Deepgram prerecorded transcription (SDK v5).
 *
 * v5 surface: `client.listen.v1.media.transcribeFile(uploadable, options)`.
 * It throws `DeepgramError` on failure (no `{ result, error }` tuple).
 * Deepgram sniffs the audio container from the bytes, so webm/opus (desktop,
 * Android) and mp4/aac (iOS Safari) both work without transcoding.
 */
export class DeepgramSTTProvider implements STTProvider {
  readonly name = "deepgram";
  private client: DeepgramClient;

  constructor(
    apiKey: string,
    private model = "nova-3",
  ) {
    this.client = new DeepgramClient({ apiKey });
  }

  async transcribe({
    audio,
    languageHint = "en",
  }: TranscribeInput): Promise<TranscribeResult> {
    const response = await this.client.listen.v1.media.transcribeFile(audio, {
      model: this.model,
      smart_format: true,
      punctuate: true,
      language: languageHint,
    });

    // Synchronous prerecorded calls return ListenV1Response (with `results`);
    // only async/callback requests return the accepted shape.
    if (!("results" in response)) {
      throw new Error(
        "Deepgram returned an asynchronous response; expected a synchronous transcript.",
      );
    }

    const transcript =
      response.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim() ??
      "";
    const durationSec = (
      response.metadata as { duration?: number } | undefined
    )?.duration;

    return { transcript, durationSec, raw: response };
  }
}
