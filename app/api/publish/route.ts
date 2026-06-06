import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getDraft } from "@/lib/drafts/data";
import { publishScheduledPost } from "@/lib/publish";
import { idempotencyKey } from "@/lib/scheduler/idempotency";

export const runtime = "nodejs";
export const maxDuration = 60;

const bodySchema = z.union([
  z.object({ draftId: z.string().min(1) }),
  z.object({ scheduledPostId: z.string().min(1) }),
]);

export async function POST(req: Request) {
  const user = await getCurrentUser();

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // Resolve to a ScheduledPost id to publish.
  let scheduledPostId: string;

  if ("draftId" in body) {
    const draft = await getDraft(user.id, body.draftId);
    if (!draft) {
      return NextResponse.json({ error: "Draft not found." }, { status: 404 });
    }
    const now = new Date();
    const key = idempotencyKey(body.draftId, now);
    try {
      const sp = await prisma.scheduledPost.create({
        data: {
          draftId: body.draftId,
          scheduledAtUtc: now,
          idempotencyKey: key,
          status: "scheduled",
        },
      });
      scheduledPostId = sp.id;
    } catch (e) {
      // Same draft+instant already enqueued — reuse it (idempotent).
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002"
      ) {
        const existing = await prisma.scheduledPost.findUnique({
          where: { idempotencyKey: key },
        });
        if (!existing) throw e;
        scheduledPostId = existing.id;
      } else {
        throw e;
      }
    }
  } else {
    // Publish / retry an existing scheduled row owned by the user.
    const sp = await prisma.scheduledPost.findFirst({
      where: { id: body.scheduledPostId, draft: { recording: { userId: user.id } } },
      select: { id: true, status: true },
    });
    if (!sp) {
      return NextResponse.json(
        { error: "Scheduled post not found." },
        { status: 404 },
      );
    }
    // Manual retry of a failed post: reset so the claim can re-acquire it.
    if (sp.status === "failed") {
      await prisma.scheduledPost.update({
        where: { id: sp.id },
        data: { status: "scheduled", error: null },
      });
    }
    scheduledPostId = sp.id;
  }

  try {
    const outcome = await publishScheduledPost(scheduledPostId);
    return NextResponse.json({ outcome, scheduledPostId });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Publish failed.";
    return NextResponse.json(
      { error: message, scheduledPostId },
      { status: 502 },
    );
  }
}
