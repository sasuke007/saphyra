/**
 * X-accurate weighted character counting.
 *
 * Mirrors twitter-text's default weighting: most characters count as 1, CJK and
 * emoji as 2, and every URL is wrapped by t.co to a fixed 23 characters
 * regardless of its real length. Iterating the string yields code points (so
 * surrogate pairs / emoji are counted once).
 */
const URL_T_CO_LENGTH = 23;

// Matches http(s) URLs and bare domains the way X auto-links them (approx).
const URL_REGEX =
  /\b(?:https?:\/\/)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z]{2,})+(?:\/[^\s]*)?/gi;

/** twitter-text "light" ranges that weigh 1; everything else weighs 2. */
function isLightCodePoint(cp: number): boolean {
  return (
    (cp >= 0x0000 && cp <= 0x10ff) ||
    (cp >= 0x2000 && cp <= 0x200d) ||
    (cp >= 0x2010 && cp <= 0x201f) ||
    (cp >= 0x2032 && cp <= 0x2037)
  );
}

export function xLength(text: string): number {
  if (!text) return 0;
  let weighted = 0;

  // Replace each URL with empty string while adding its fixed t.co cost.
  const withoutUrls = text.replace(URL_REGEX, (match) => {
    // Only treat as a URL if it actually contains a dot + tld (the regex does).
    weighted += URL_T_CO_LENGTH;
    void match;
    return "";
  });

  for (const ch of withoutUrls) {
    const cp = ch.codePointAt(0)!;
    weighted += isLightCodePoint(cp) ? 1 : 2;
  }

  return weighted;
}

/** True if the text contains at least one URL (used for link-in-reply logic). */
export function containsUrl(text: string): boolean {
  URL_REGEX.lastIndex = 0;
  return URL_REGEX.test(text);
}
