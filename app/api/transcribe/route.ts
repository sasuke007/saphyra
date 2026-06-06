import { NextResponse } from "next/server";
import { getSTTProvider } from "@/lib/providers/stt";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 25 * 1024 * 1024; // 25 MB; a 2-min opus clip is ~1–2 MB

/**
 * Transcribe an uploaded audio clip. The client POSTs the recording blob as the
 * raw request body; the blob's mime type becomes the Content-Type.
 */
export async function POST(req: Request) {
  const contentType =
    req.headers.get("content-type") ?? "application/octet-stream";

  const declaredLen = req.headers.get("content-length");
  if (declaredLen && Number(declaredLen) > MAX_BYTES) {
    return NextResponse.json(
      { error: "Audio too large (max 25 MB)." },
      { status: 413 },
    );
  }

  const arrayBuf = await req.arrayBuffer();
  if (arrayBuf.byteLength === 0) {
    return NextResponse.json({ error: "Empty audio." }, { status: 400 });
  }
  if (arrayBuf.byteLength > MAX_BYTES) {
    return NextResponse.json(
      { error: "Audio too large (max 25 MB)." },
      { status: 413 },
    );
  }

  try {
    const stt = getSTTProvider();
    const { transcript, durationSec } = await stt.transcribe({
      audio: Buffer.from(arrayBuf),
      mimeType: contentType,
    });
    return NextResponse.json({ transcript, durationSec });
  } catch (e) {
    console.error("[transcribe] error", e);
    const message =
      e instanceof Error ? e.message : "Transcription failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
