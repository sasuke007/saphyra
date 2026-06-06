import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getDraft } from "@/lib/drafts/data";
import { listScheduledPosts } from "@/lib/scheduler/data";
import { idempotencyKey } from "@/lib/scheduler/idempotency";
import { enqueuePublish } from "@/lib/scheduler/qstash";

export const runtime = "nodejs";

const createSchema = z.object({
  draftId: z.string().min(1),
  scheduledAt: z.string().min(1), // ISO 8601 UTC
});

export async function GET() {
  const user = await getCurrentUser();
  const posts = await listScheduledPosts(user.id);
  return NextResponse.json({ posts });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();

  let body: z.infer<typeof createSchema>;
  try {
    body = createSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const draft = await getDraft(user.id, body.draftId);
  if (!draft) {
    return NextResponse.json({ error: "Draft not found." }, { status: 404 });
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

  const key = idempotencyKey(body.draftId, when);

  let scheduledPostId: string;
  try {
    const sp = await prisma.scheduledPost.create({
      data: {
        draftId: body.draftId,
        scheduledAtUtc: when,
        idempotencyKey: key,
        status: "scheduled",
      },
    });
    scheduledPostId = sp.id;
  } catch (e) {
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

  try {
    const messageId = await enqueuePublish(scheduledPostId, when);
    await prisma.$transaction([
      prisma.scheduledPost.update({
        where: { id: scheduledPostId },
        data: { qstashMessageId: messageId },
      }),
      prisma.draft.update({
        where: { id: body.draftId },
        data: { status: "scheduled" },
      }),
    ]);
  } catch (e) {
    // Roll back so we never leave a scheduled row with no QStash message.
    await prisma.scheduledPost
      .delete({ where: { id: scheduledPostId } })
      .catch(() => {});
    const message = e instanceof Error ? e.message : "Couldn't schedule.";
    return NextResponse.json({ error: message }, { status: 502 });
  }

  return NextResponse.json(
    { id: scheduledPostId, scheduledAtUtc: when.toISOString() },
    { status: 201 },
  );
}
