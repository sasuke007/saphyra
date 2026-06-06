import { xLength } from "./chars";

export const TWEET_LIMIT = 280;
/** X Premium long-form ceiling (spec §4). Only usable on Premium accounts. */
export const PREMIUM_LIMIT = 25_000;

export function limitFor(premium: boolean): number {
  return premium ? PREMIUM_LIMIT : TWEET_LIMIT;
}

export function isOverLimit(text: string, premium: boolean): boolean {
  return xLength(text) > limitFor(premium);
}

export interface RewriteLike {
  main_post: string;
  thread: string[];
  link_reply: string | null;
}

/**
 * Return labels of every tweet in a rewrite that exceeds the limit.
 * Labels: "main_post", "thread[i]", "link_reply".
 */
export function overLimitTweets(out: RewriteLike, premium: boolean): string[] {
  const limit = limitFor(premium);
  const offenders: string[] = [];
  if (xLength(out.main_post) > limit) offenders.push("main_post");
  out.thread.forEach((t, i) => {
    if (xLength(t) > limit) offenders.push(`thread[${i}]`);
  });
  if (out.link_reply && xLength(out.link_reply) > limit) {
    offenders.push("link_reply");
  }
  return offenders;
}

/** Recompute char counts from the (possibly edited) tweet text. */
export function computeCharCounts(out: RewriteLike): {
  main_post: number;
  thread: number[];
} {
  return {
    main_post: xLength(out.main_post),
    thread: out.thread.map((t) => xLength(t)),
  };
}
