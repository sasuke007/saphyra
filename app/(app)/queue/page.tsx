import { getCurrentUser } from "@/lib/auth";
import { listScheduledPosts } from "@/lib/scheduler/data";
import { QueueView } from "@/components/queue/queue-view";

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const user = await getCurrentUser();
  const posts = await listScheduledPosts(user.id);
  return <QueueView initialPosts={posts} />;
}
