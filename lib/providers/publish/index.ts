import { env, requireEnv } from "@/lib/env";
import { BlotatoPublishProvider } from "./blotato";
import type { PublishProvider } from "./types";

export type {
  PublishProvider,
  PublishRequest,
  PublishResult,
  PublishTweet,
  PublishStatus,
} from "./types";

/** Resolve the configured publish provider. Throws if required keys are missing. */
export function getPublishProvider(): PublishProvider {
  switch (env.PUBLISH_PROVIDER) {
    case "blotato":
      return new BlotatoPublishProvider(
        requireEnv("BLOTATO_API_KEY"),
        env.BLOTATO_TWITTER_ACCOUNT_ID || undefined,
      );
    default:
      throw new Error(`Unknown PUBLISH_PROVIDER: ${env.PUBLISH_PROVIDER}`);
  }
}
