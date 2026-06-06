import { verifySignatureAppRouter } from "@upstash/qstash/nextjs";
import { publishScheduledPost } from "@/lib/publish";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * QStash callback: fires at the scheduled time and publishes the post.
 *
 * Wrapped with verifySignatureAppRouter so only QStash (holding the signing
 * keys) can trigger a publish. Idempotent: publishScheduledPost claims the row
 * atomically, so an at-least-once duplicate delivery is a no-op.
 */
/**
 * Construct the signature-verified handler lazily (per request), not at module
 * load — otherwise the build fails when the signing keys aren't set, and we'd
 * read keys before they're available.
 */
export function POST(req: Request): Promise<Response> {
  return verifySignatureAppRouter(handler)(req);
}

async function handler(req: Request): Promise<Response> {
  let scheduledPostId: string | undefined;
  try {
    const body = (await req.json()) as { scheduledPostId?: string };
    scheduledPostId = body?.scheduledPostId;
  } catch {
    return Response.json({ error: "Invalid body." }, { status: 400 });
  }
  if (!scheduledPostId) {
    return Response.json({ error: "Missing scheduledPostId." }, { status: 400 });
  }

  try {
    const outcome = await publishScheduledPost(scheduledPostId);
    return Response.json({ ok: true, status: outcome.status });
  } catch (e) {
    // The row is already marked `failed` with the error; ack so QStash doesn't
    // keep retrying — failures are recovered via manual retry from the queue.
    console.error("[scheduler/run] publish failed", e);
    return Response.json({
      ok: false,
      error: e instanceof Error ? e.message : "Publish failed.",
    });
  }
}
