import { prisma } from "@/lib/db";

export interface ScheduledPostDTO {
  id: string;
  draftId: string;
  status: string;
  scheduledAtUtc: string;
  topicName: string;
  preview: string;
  tweetCount: number;
  providerPostId: string | null;
  error: string | null;
  createdAt: string;
}

function preview(contentJson: unknown): { text: string; count: number } {
  const c = contentJson as {
    main_post?: string;
    thread?: string[];
    link_reply?: string | null;
  };
  const count =
    1 + (c.thread?.length ?? 0) + (c.link_reply ? 1 : 0);
  return { text: c.main_post ?? "", count };
}

export async function listScheduledPosts(
  userId: string,
): Promise<ScheduledPostDTO[]> {
  const rows = await prisma.scheduledPost.findMany({
    where: { draft: { recording: { userId } } },
    orderBy: [{ scheduledAtUtc: "desc" }],
    include: {
      draft: { include: { recording: { include: { topic: true } } } },
    },
  });

  return rows.map((r) => {
    const p = preview(r.draft.contentJson);
    return {
      id: r.id,
      draftId: r.draftId,
      status: r.status,
      scheduledAtUtc: r.scheduledAtUtc.toISOString(),
      topicName: r.draft.recording.topic.name,
      preview: p.text,
      tweetCount: p.count,
      providerPostId: r.providerPostId,
      error: r.error,
      createdAt: r.createdAt.toISOString(),
    };
  });
}
