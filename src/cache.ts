const PUBLIC_CONVERSATION_CACHE_SUFFIXES = ["synthesis", "results", "statements-public"] as const;

/**
 * Best-effort invalidation for public responses whose content can become unsafe or stale
 * after statement moderation. Cache API operations are local to the serving data center,
 * matching the existing Worker cache strategy.
 */
export async function invalidateConversationPublicCache(origin: string, conversationId: string): Promise<void> {
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  if (!cache) return;

  try {
    await Promise.all(
      PUBLIC_CONVERSATION_CACHE_SUFFIXES.map((suffix) =>
        cache.delete(new Request(`${origin}/api/conversations/${conversationId}/${suffix}`, { method: "GET" })),
      ),
    );
  } catch {
    // Cache invalidation must not turn a successful Durable Object mutation into an error.
  }
}

export const MAX_TITLE_LENGTH = 120;
export const MAX_DESCRIPTION_LENGTH = 2000;
export const MAX_STATEMENT_LENGTH = 280;

const ISOLATE_RATE_LIMIT_MAX_KEYS = 10_000;

interface RateLimitBucket {
  windowStart: number;
  count: number;
  prevCount: number;
}

const isolateRateLimits = new Map<string, RateLimitBucket>();

/**
 * Bounded approximate sliding-window isolate rate limiter (defense-in-depth).
 * Uses weighted previous+current window counts so boundary bursts cannot double the cap.
 */
export function checkIsolateRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number,
): { allowed: boolean; retryAfterSec: number; count: number } {
  const safeLimit = Math.max(1, Math.floor(limit));
  const safeWindow = Math.max(1_000, Math.floor(windowMs));

  let bucket = isolateRateLimits.get(key);
  if (!bucket) {
    if (isolateRateLimits.size >= ISOLATE_RATE_LIMIT_MAX_KEYS) {
      for (const [k, b] of isolateRateLimits) {
        if (now - b.windowStart >= safeWindow * 2) {
          isolateRateLimits.delete(k);
        }
        if (isolateRateLimits.size < ISOLATE_RATE_LIMIT_MAX_KEYS) break;
      }
      if (isolateRateLimits.size >= ISOLATE_RATE_LIMIT_MAX_KEYS) {
        const oldest = isolateRateLimits.keys().next().value;
        if (oldest !== undefined) isolateRateLimits.delete(oldest);
      }
    }
    bucket = { windowStart: now, count: 0, prevCount: 0 };
    isolateRateLimits.set(key, bucket);
  } else {
    const elapsed = now - bucket.windowStart;
    if (elapsed >= safeWindow * 2) {
      bucket.windowStart = now;
      bucket.prevCount = 0;
      bucket.count = 0;
    } else if (elapsed >= safeWindow) {
      bucket.windowStart += safeWindow;
      bucket.prevCount = bucket.count;
      bucket.count = 0;
    }
  }

  const elapsedInWindow = Math.max(0, Math.min(safeWindow, now - bucket.windowStart));
  const prevWeight = (safeWindow - elapsedInWindow) / safeWindow;
  const effectiveCount = bucket.count + bucket.prevCount * prevWeight;

  if (effectiveCount >= safeLimit) {
    const retryMs = Math.max(1_000, safeWindow - elapsedInWindow);
    return {
      allowed: false,
      retryAfterSec: Math.ceil(retryMs / 1_000),
      count: Math.ceil(effectiveCount),
    };
  }

  bucket.count += 1;
  return {
    allowed: true,
    retryAfterSec: 0,
    count: Math.ceil(effectiveCount + 1),
  };
}

export function resetIsolateRateLimits(): void {
  isolateRateLimits.clear();
}

type StringWithToWellFormed = string & { toWellFormed?: () => string };

function toWellFormedUtf16(text: string): string {
  const fn = (text as StringWithToWellFormed).toWellFormed;
  if (typeof fn === "function") return fn.call(text);
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += text[i]! + text[i + 1]!;
        i++;
      } else {
        out += "\ufffd";
      }
    } else if (c >= 0xdc00 && c <= 0xdfff) {
      out += "\ufffd";
    } else {
      out += text[i]!;
    }
  }
  return out;
}

// One stripped-character set for both paths: C0/C1, U+061C, U+180E, zero-width/bidi/format
// controls, BOM, the tag block and variation selectors supplement.
const SANITIZER_STRIPPED_CHARS =
  /[\u0000-\u001f\u007f-\u009f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu;

export function sanitizeStatementInput(
  text: string,
  options?: { preserveLineBreaks?: boolean },
): string {
  const cleaned = toWellFormedUtf16(text);
  if (options?.preserveLineBreaks) {
    return cleaned
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((part) => part.replace(SANITIZER_STRIPPED_CHARS, "").replace(/\s+/g, " "))
      .join("\n")
      .trim();
  }
  return cleaned
    .replace(/[\r\n\t]+/g, " ")
    .replace(SANITIZER_STRIPPED_CHARS, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Clamp a string to at most `maxLen` UTF-16 code units without splitting a trailing
 * UTF-16 surrogate pair (preventing lone surrogate / U+FFFD corruption).
 */
export function clampUtf16Clean(text: string, maxLen: number): string {
  const s = text.trim();
  if (maxLen <= 0) return "";
  if (s.length <= maxLen) return s;
  let cut = s.slice(0, maxLen);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) {
    cut = cut.slice(0, -1);
  }
  return cut.trim();
}
