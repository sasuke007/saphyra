export interface TranscribeInput {
  /** Raw audio bytes from the uploaded recording. */
  audio: Buffer;
  /** The recorder's mime type, e.g. "audio/webm;codecs=opus" or "audio/mp4". */
  mimeType: string;
  /** BCP-47 language hint. Defaults to "en". */
  languageHint?: string;
}

export interface TranscribeResult {
  transcript: string;
  durationSec?: number;
  /** Raw provider response, for debugging. */
  raw?: unknown;
}

export interface STTProvider {
  readonly name: string;
  transcribe(input: TranscribeInput): Promise<TranscribeResult>;
}
