import { getCurrentUser } from "@/lib/auth";
import { listTopics } from "@/lib/topics/data";
import { TopicsManager } from "@/components/topics/topics-manager";

export const dynamic = "force-dynamic";

export default async function TopicsPage() {
  const user = await getCurrentUser();
  const topics = await listTopics(user.id);

  const dto = topics.map((t) => ({
    id: t.id,
    name: t.name,
    toneHint: t.toneHint,
    styles: t.styles.map((s) => ({ id: s.id, text: s.text })),
    recordings: t._count.recordings,
  }));

  return <TopicsManager initialTopics={dto} />;
}
