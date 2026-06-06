/**
 * Stable idempotency key for a scheduled post. Combining the draft id with the
 * scheduled time means the same draft scheduled for the same instant maps to the
 * same key (the @unique constraint then prevents a duplicate row), while
 * rescheduling produces a fresh key.
 */
export function idempotencyKey(draftId: string, scheduledAtUtc: Date): string {
  return `${draftId}:${scheduledAtUtc.toISOString()}`;
}
