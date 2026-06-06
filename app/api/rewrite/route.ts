import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { env } from "@/lib/env";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getTopic } from "@/lib/topics/data";
import { runRewrite } from "@/lib/rewrite";
import { containsUrl } from "@/lib/tweets/chars";

export const runtime = "nodejs";
export const maxDuration = 60;

const bodySchema = z.object({
  transcript: z.string().min(1, "Transcript is required."),
  topicId: z.string().optional(),
  topicName: z.string().optional(),
  toneHint: z.string().nullable().optional(),
  styleExamples: z.array(z.string()).max(5).optional(),
  format: z.enum(["single", "thread", "auto"]).default("auto"),
  linkPresent: z.boolean().optional(),
  steeringNote: z.string().nullable().optional(),
  // Persistence continuity across regenerate.
  recordingId: z.string().optional(),
  draftId: z.string().optional(),
});

export async function POST(req: Request) {
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  const premium = env.X_PREMIUM;
  const linkPresent = body.linkPresent ?? containsUrl(body.transcript);

  // Resolve topic context: prefer authoritative DB topic, fall back to body.
  let topicName = body.topicName ?? "General";
  let toneHint = body.toneHint ?? null;
  let styleExamples = body.styleExamples ?? [];
  let userId: string | null = null;
  let topicId = body.topicId ?? null;

  try {
    const user = await getCurrentUser();
    userId = user.id;
    if (topicId) {
      const topic = await getTopic(user.id, topicId);
      if (topic) {
        topicName = topic.name;
        toneHint = topic.toneHint;
        styleExamples = topic.styles.map((s) => s.text);
      } else {
        topicId = null;
      }
    }
  } catch (e) {
    console.warn("[rewrite] DB unavailable; continuing without persistence", e);
  }

  let result;
  try {
    result = await runRewrite({
      transcript: body.transcript,
      topicName,
      toneHint,
      styleExamples,
      format: body.format,
      linkPresent,
      premium,
      steeringNote: body.steeringNote ?? null,
    });
  } catch (e) {
    console.error("[rewrite] error", e);
    const message = e instanceof Error ? e.message : "Rewrite failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  // Best-effort persistence (needs a user + a known topic).
  let recordingId = body.recordingId ?? null;
  let draftId = body.draftId ?? null;
  if (userId && topicId) {
    try {
      if (recordingId) {
        await prisma.recording.updateMany({
          where: { id: recordingId, userId },
          data: { transcript: body.transcript, topicId },
        });
      } else {
        const rec = await prisma.recording.create({
          data: { userId, topicId, transcript: body.transcript },
        });
        recordingId = rec.id;
      }

      const contentJson = result.draft as unknown as Prisma.InputJsonValue;
      if (draftId) {
        const owned = await prisma.draft.findFirst({
          where: { id: draftId, recording: { userId } },
          select: { id: true },
        });
        if (owned) {
          await prisma.draft.update({
            where: { id: draftId },
            data: { contentJson, format: body.format },
          });
        } else {
          draftId = null;
        }
      }
      if (!draftId && recordingId) {
        const d = await prisma.draft.create({
          data: { recordingId, format: body.format, contentJson },
        });
        draftId = d.id;
      }
    } catch (e) {
      console.warn("[rewrite] persistence failed", e);
    }
  }

  return NextResponse.json({
    draft: result.draft,
    overLimit: result.overLimit,
    linkPresent,
    recordingId,
    draftId,
  });
}
