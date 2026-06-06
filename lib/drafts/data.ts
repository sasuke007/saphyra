import { prisma } from "@/lib/db";
import { rewriteSchema, type RewriteOutput } from "@/lib/providers/llm/rewrite-schema";

/** Load a draft owned by the user, with its recording + topic. */
export async function getDraft(userId: string, id: string) {
  return prisma.draft.findFirst({
    where: { id, recording: { userId } },
    include: {
      recording: { include: { topic: true } },
    },
  });
}

/** Parse a Draft.contentJson Json column into a typed, defaulted RewriteOutput. */
export function parseDraftContent(content: unknown): RewriteOutput {
  return rewriteSchema.parse(content);
}
