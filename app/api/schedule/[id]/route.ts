import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { idempotencyKey } from "@/lib/scheduler/idempotency";
import { cancelPublish, enqueuePublish } from "@/lib/scheduler/qstash";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({ scheduledAt: z.string().min(1) });

async function loadOwned(userId: string, id: string) {
  return prisma.scheduledPost.findFirst({
    where: { id, draft: { recording: { userId } } },
  });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const user = await getCurrentUser();
  const { id } = await params;
  const sp = await loadOwned(user.id, id);
  if (!sp) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  if (sp.status !== "scheduled") {
    return NextResponse.json(
      { error: "Only a scheduled post can be rescheduled." },
      { status: 409 },
    );
  }

  let body: z.infer<typeof patchSchema>;
  try {
    body = patchSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const when = new Date(body.scheduledAt);
  if (Number.isNaN(when.getTime())) {
    return NextResponse.json({ error: "Invalid date." }, { status: 400 });
  }
  if (when.getTime() < Date.now() + 10_000) {
    return NextResponse.json(
      { error: "Pick a time at least a few seconds in the future." },
      { status: 400 },
    );
  }

  const newKey = idempotencyKey(sp.draftId, when);

  // Enqueue the new message first; only then swap and cancel the old one, so a
  // failure can't leave the post un-scheduled.
  let newMessageId: string;
  try {
    newMessageId = await enqueuePublish(sp.id, when);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Couldn't reschedule.";
    return NextResponse.json({ error: message }, { status: 502 });
  }

  try {
    await prisma.scheduledPost.update({
      where: { id: sp.id },
      data: {
        scheduledAtUtc: when,
        idempotencyKey: newKey,
        qstashMessageId: newMessageId,
      },
    });
  } catch (e) {
    await cancelPublish(newMessageId);
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "This draft is already scheduled for that time." },
        { status: 409 },
      );
    }
    throw e;
  }

  if (sp.qstashMessageId) await cancelPublish(sp.qstashMessageId);

  return NextResponse.json({ id: sp.id, scheduledAtUtc: when.toISOString() });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const user = await getCurrentUser();
  const { id } = await params;
  const sp = await loadOwned(user.id, id);
  if (!sp) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  // Scheduled → cancel (keep as history). Terminal states → hard delete.
  if (sp.status === "scheduled") {
    if (sp.qstashMessageId) await cancelPublish(sp.qstashMessageId);
    await prisma.$transaction([
      prisma.scheduledPost.update({
        where: { id: sp.id },
        data: { status: "canceled" },
      }),
      prisma.draft.update({
        where: { id: sp.draftId },
        data: { status: "draft" },
      }),
    ]);
    return NextResponse.json({ ok: true, status: "canceled" });
  }

  if (sp.status === "publishing") {
    return NextResponse.json(
      { error: "This post is publishing right now. Try again in a moment." },
      { status: 409 },
    );
  }

  await prisma.scheduledPost.delete({ where: { id: sp.id } });
  return NextResponse.json({ ok: true, deleted: true });
}
