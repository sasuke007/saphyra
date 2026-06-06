import { prisma } from "@/lib/db";

export async function listTopics(userId: string) {
  return prisma.topic.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: {
      styles: true,
      _count: { select: { recordings: true } },
    },
  });
}

export async function getTopic(userId: string, id: string) {
  return prisma.topic.findFirst({
    where: { id, userId },
    include: { styles: true },
  });
}

export type TopicWithStyles = NonNullable<
  Awaited<ReturnType<typeof getTopic>>
>;

/** Shape passed to the rewrite engine / record UI. */
export interface TopicContext {
  id: string;
  name: string;
  toneHint: string | null;
  styleExamples: string[];
}

export function toTopicContext(topic: TopicWithStyles): TopicContext {
  return {
    id: topic.id,
    name: topic.name,
    toneHint: topic.toneHint,
    styleExamples: topic.styles.map((s) => s.text),
  };
}
