import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getDraft, parseDraftContent } from "@/lib/drafts/data";
import { ReviewEditor } from "@/components/review/review-editor";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function ReviewPage({
  params,
}: {
  params: Promise<{ draftId: string }>;
}) {
  const { draftId } = await params;
  const user = await getCurrentUser();
  const draft = await getDraft(user.id, draftId);
  if (!draft) notFound();

  const content = parseDraftContent(draft.contentJson);

  return (
    <ReviewEditor
      draftId={draft.id}
      recordingId={draft.recordingId}
      topic={{
        id: draft.recording.topic.id,
        name: draft.recording.topic.name,
      }}
      transcript={draft.recording.transcript}
      initialContent={content}
      initialFormat={draft.format}
      premium={env.X_PREMIUM}
      backHref="/queue"
    />
  );
}
