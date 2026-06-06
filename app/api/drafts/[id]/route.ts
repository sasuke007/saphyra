import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getDraft, parseDraftContent } from "@/lib/drafts/data";
import { rewriteSchema } from "@/lib/providers/llm/rewrite-schema";
import { computeCharCounts } from "@/lib/tweets/validate";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  contentJson: z.unknown().optional(),
  format: z.enum(["single", "thread", "auto"]).optional(),
  status: z.enum(["draft", "approved", "discarded"]).optional(),
});

export async function GET(_req: Request, { params }: Ctx) {
  const user = await getCurrentUser();
  const { id } = await params;
  const draft = await getDraft(user.id, id);
  if (!draft) {
    return NextResponse.json({ error: "Draft not found." }, { status: 404 });
  }
  return NextResponse.json({
    draft: {
      id: draft.id,
      format: draft.format,
      status: draft.status,
      content: parseDraftContent(draft.contentJson),
      recordingId: draft.recordingId,
      transcript: draft.recording.transcript,
      topic: { id: draft.recording.topic.id, name: draft.recording.topic.name },
    },
  });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const user = await getCurrentUser();
  const { id } = await params;
  const draft = await getDraft(user.id, id);
  if (!draft) {
    return NextResponse.json({ error: "Draft not found." }, { status: 404 });
  }

  let body: z.infer<typeof patchSchema>;
  try {
    body = patchSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const data: Prisma.DraftUpdateInput = {};
  if (body.format) data.format = body.format;
  if (body.status) data.status = body.status;
  if (body.contentJson !== undefined) {
    const parsed = rewriteSchema.parse(body.contentJson);
    parsed.char_counts = computeCharCounts(parsed);
    data.contentJson = parsed as unknown as Prisma.InputJsonValue;
  }

  const updated = await prisma.draft.update({ where: { id }, data });
  return NextResponse.json({
    draft: {
      id: updated.id,
      format: updated.format,
      status: updated.status,
      content: parseDraftContent(updated.contentJson),
    },
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const user = await getCurrentUser();
  const { id } = await params;
  const draft = await getDraft(user.id, id);
  if (!draft) {
    return NextResponse.json({ error: "Draft not found." }, { status: 404 });
  }
  await prisma.draft.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
