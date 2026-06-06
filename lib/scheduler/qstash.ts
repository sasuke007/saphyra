import { Client } from "@upstash/qstash";
import { env, requireEnv } from "@/lib/env";

function getClient(): Client {
  return new Client({
    token: requireEnv("QSTASH_TOKEN"),
    ...(env.QSTASH_URL ? { baseUrl: env.QSTASH_URL } : {}),
  });
}

/** The QStash callback target that publishes a scheduled post. */
export function publishCallbackUrl(): string {
  const base = requireEnv("APP_URL").replace(/\/$/, "");
  return `${base}/api/scheduler/run`;
}

/**
 * Enqueue a one-off QStash message that fires at `runAt` and POSTs the
 * scheduledPostId to our callback. Returns the QStash message id (stored so we
 * can cancel/reschedule).
 */
export async function enqueuePublish(
  scheduledPostId: string,
  runAt: Date,
): Promise<string> {
  const res = await getClient().publishJSON({
    url: publishCallbackUrl(),
    body: { scheduledPostId },
    notBefore: Math.floor(runAt.getTime() / 1000),
    // We own failure handling + manual retry, so don't let QStash hammer.
    retries: 1,
  });
  const messageId = Array.isArray(res)
    ? res[0]?.messageId
    : (res as { messageId?: string }).messageId;
  if (!messageId) throw new Error("QStash did not return a messageId.");
  return messageId;
}

/** Cancel a pending QStash message. Safe to call if already delivered/gone. */
export async function cancelPublish(messageId: string): Promise<void> {
  try {
    await getClient().messages.cancel(messageId);
  } catch {
    // already delivered or removed — nothing to do
  }
}
