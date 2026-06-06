import type {
  PublishProvider,
  PublishRequest,
  PublishResult,
} from "./types";

const BASE = "https://backend.blotato.com/v2";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Blotato publishing wrapper.
 *
 * Contract (https://help.blotato.com/api):
 *  - POST /v2/posts with header `blotato-api-key`.
 *  - Thread tweets go in content.additionalPosts[] (auto reply-chained).
 *  - The link-carrying reply is the LAST additionalPosts entry.
 *  - Publishing is async: returns { postSubmissionId }; poll
 *    GET /v2/posts/{id} → { status: "in-progress"|"published"|"failed", publicUrl }.
 *  - Accounts: GET /v2/users/me/accounts?platform=twitter → { items: [{ id, ... }] }.
 */
export class BlotatoPublishProvider implements PublishProvider {
  readonly name = "blotato";

  constructor(
    private apiKey: string,
    private pinnedAccountId?: string,
  ) {}

  private headers(extra?: Record<string, string>) {
    return {
      "blotato-api-key": this.apiKey,
      "content-type": "application/json",
      ...extra,
    };
  }

  async getDefaultAccountId(): Promise<string> {
    if (this.pinnedAccountId) return this.pinnedAccountId;
    const res = await fetch(`${BASE}/users/me/accounts?platform=twitter`, {
      headers: this.headers(),
    });
    if (!res.ok) {
      throw new Error(
        `Blotato accounts lookup failed (${res.status}): ${await res.text()}`,
      );
    }
    const data = (await res.json()) as {
      items?: { id: string; platform?: string }[];
    };
    const account = data.items?.find((a) => a.platform === "twitter") ??
      data.items?.[0];
    if (!account?.id) {
      throw new Error("No connected Twitter/X account found in Blotato.");
    }
    return account.id;
  }

  async publish(req: PublishRequest): Promise<PublishResult> {
    const additionalPosts = [
      ...req.thread.map((t) => ({
        text: t.text,
        mediaUrls: t.mediaUrls ?? [],
      })),
      ...(req.linkReply
        ? [{ text: req.linkReply, mediaUrls: [] as string[] }]
        : []),
    ];

    const body = {
      post: {
        accountId: req.accountId,
        target: { targetType: "twitter" },
        content: {
          text: req.mainPost.text,
          platform: "twitter",
          mediaUrls: req.mainPost.mediaUrls ?? [],
          ...(additionalPosts.length ? { additionalPosts } : {}),
        },
      },
    };

    const res = await fetch(`${BASE}/posts`, {
      method: "POST",
      // idempotency-key is best-effort; our DB guard is the real protection.
      headers: this.headers({ "idempotency-key": req.idempotencyKey }),
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(
        `Blotato publish failed (${res.status}): ${await res.text()}`,
      );
    }

    const data = (await res.json()) as { postSubmissionId?: string };
    const submissionId = data.postSubmissionId;
    if (!submissionId) {
      throw new Error("Blotato did not return a postSubmissionId.");
    }

    // Poll briefly for a terminal status so "post now" can confirm success.
    const terminal = await this.pollStatus(submissionId);
    if (terminal.status === "failed") {
      throw new Error(
        `Blotato reported the post failed${terminal.error ? `: ${terminal.error}` : "."}`,
      );
    }
    return {
      providerPostId: submissionId,
      publicUrl: terminal.publicUrl,
      status: terminal.status === "published" ? "published" : "submitted",
      raw: data,
    };
  }

  private async pollStatus(id: string): Promise<{
    status: "published" | "failed" | "in-progress";
    publicUrl?: string;
    error?: string;
  }> {
    for (let i = 0; i < 5; i++) {
      try {
        const res = await fetch(`${BASE}/posts/${id}`, {
          headers: this.headers(),
        });
        if (res.ok) {
          const d = (await res.json()) as {
            status?: string;
            publicUrl?: string;
            error?: string;
          };
          if (d.status === "published" || d.status === "failed") {
            return {
              status: d.status,
              publicUrl: d.publicUrl,
              error: d.error,
            };
          }
        }
      } catch {
        // transient; keep polling
      }
      await delay(1200 * (i + 1));
    }
    return { status: "in-progress" };
  }
}
