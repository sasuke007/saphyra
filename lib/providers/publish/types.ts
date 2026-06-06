export interface PublishTweet {
  text: string;
  mediaUrls?: string[];
}

export interface PublishRequest {
  /** Provider account id for the X account to post from. */
  accountId: string;
  mainPost: PublishTweet;
  /** Reply-chained tweets after the main post. */
  thread: PublishTweet[];
  /** If present, appended as the FINAL reply so the link stays out of the hook. */
  linkReply: string | null;
  /** Dedupe key so a retry can't double-post. */
  idempotencyKey: string;
}

export type PublishStatus = "submitted" | "published" | "failed";

export interface PublishResult {
  /** Provider's id for the submission (or root post). */
  providerPostId: string;
  publicUrl?: string;
  status: PublishStatus;
  raw?: unknown;
}

export interface PublishProvider {
  readonly name: string;
  /** Resolve the X account id to post from (cached by the caller). */
  getDefaultAccountId(): Promise<string>;
  publish(req: PublishRequest): Promise<PublishResult>;
}
