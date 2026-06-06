/**
 * Pick the best MediaRecorder mime type for the current browser.
 *
 * Desktop Chrome/Firefox/Android → webm/opus; iOS Safari → mp4/aac. Deepgram
 * sniffs the container from the bytes, so we just record in whatever the device
 * supports and forward the mime type for reference.
 */
export const RECORDING_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/aac",
  "audio/ogg;codecs=opus",
] as const;

export function pickRecordingMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const type of RECORDING_MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return undefined; // let the browser choose its default
}

export function isRecordingSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined"
  );
}
