/**
 * Seed topics from the spec (§3). Used directly in Phase 0 (no DB) and to seed
 * the database in Phase 1. Topics give the rewrite engine tone + subject context.
 */
export interface TopicSeed {
  name: string;
  toneHint: string;
  styleExamples?: string[];
}

export const DEFAULT_TOPICS: TopicSeed[] = [
  { name: "Coding", toneHint: "Technical insights, lessons, bugs, patterns." },
  { name: "My current setup", toneHint: "Tools, hardware, workflow." },
  {
    name: "Projects I'm working on",
    toneHint: "Build-in-public updates, often with a link.",
  },
  { name: "My philosophies of life", toneHint: "Reflective, opinionated." },
  { name: "Daily achievements", toneHint: "Short wins, progress." },
];
