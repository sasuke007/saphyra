import Link from "next/link";
import { RecordExperience } from "@/components/record/record-experience";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { listTopics } from "@/lib/topics/data";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function RecordPage() {
  const user = await getCurrentUser();
  const topics = await listTopics(user.id);

  if (topics.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 py-20 text-center">
        <h1 className="text-xl font-semibold">No topics yet</h1>
        <p className="text-muted-foreground max-w-sm text-sm">
          Topics give the AI context about your tone and subject. Create one to
          start recording.
        </p>
        <Button render={<Link href="/topics">Create a topic</Link>} />
      </div>
    );
  }

  const options = topics.map((t) => ({
    id: t.id,
    name: t.name,
    toneHint: t.toneHint,
    styleExamples: t.styles.map((s) => s.text),
  }));

  return <RecordExperience topics={options} premium={env.X_PREMIUM} />;
}
