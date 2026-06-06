import { prisma } from "@/lib/db";
import { getPublishProvider } from "@/lib/providers/publish";
import { parseDraftContent } from "@/lib/drafts/data";
import type { ScheduleStatus } from "@prisma/client";

export interface PublishOutcome {
  status: ScheduleStatus;
  providerPostId?: string;
  publicUrl?: string;
  error?: string;
}

/**
 * Publish a ScheduledPost row exactly once.
 *
 * Concurrency / never-double-post:
 *  - Atomic claim flips status `scheduled → publishing` (conditional UPDATE).
 *    Only one caller wins, so duplicate QStash deliveries are no-ops.
 *  - A row already `posted` returns its result idempotently.
 *  - The provider also receives the idempotency key as a second layer.
 *
 * Reads `draft.contentJson` at publish time, so edits saved before the scheduled
 * instant are what actually get posted.
 */
export async function publishScheduledPost(
  scheduledPostId: string,
): Promise<PublishOutcome> {
  const claim = await prisma.scheduledPost.updateMany({
    where: { id: scheduledPostId, status: "scheduled" },
    data: { status: "publishing" },
  });

  const row = await prisma.scheduledPost.findUnique({
    where: { id: scheduledPostId },
    include: { draft: true },
  });
  if (!row) throw new Error("Scheduled post not found.");

  if (claim.count === 0) {
    // Someone else already claimed/handled it.
    if (row.status === "posted") {
      return {
        status: "posted",
        providerPostId: row.providerPostId ?? undefined,
      };
    }
    return {
      status: row.status,
      providerPostId: row.providerPostId ?? undefined,
      error: row.error ?? undefined,
    };
  }

  try {
    const content = parseDraftContent(row.draft.contentJson);
    const provider = getPublishProvider();
    const accountId = await provider.getDefaultAccountId();

    const result = await provider.publish({
      accountId,
      mainPost: { text: content.main_post },
      thread: content.thread.map((t) => ({ text: t })),
      linkReply: content.link_reply,
      idempotencyKey: row.idempotencyKey,
    });

    await prisma.$transaction([
      prisma.scheduledPost.update({
        where: { id: scheduledPostId },
        data: {
          status: "posted",
          providerPostId: result.providerPostId,
          error: null,
        },
      }),
      prisma.draft.update({
        where: { id: row.draftId },
        data: { status: "published" },
      }),
    ]);

    return {
      status: "posted",
      providerPostId: result.providerPostId,
      publicUrl: result.publicUrl,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Publish failed.";
    await prisma.scheduledPost.update({
      where: { id: scheduledPostId },
      data: { status: "failed", error: message, attempts: { increment: 1 } },
    });
    throw e;
  }
}
