/**
 * Hard free-tier neuron contract for @cf/google/gemma-4-26b-a4b-it.
 *
 * Official Workers AI pricing (2026-08-28):
 *   9091 neurons / M input tokens
 *   27273 neurons / M output tokens
 *   10_000 free neurons / day (resets 00:00 UTC)
 *
 * Input tokens are NOT counted with JS string.length. The hard upper bound is
 * UTF-8 bytes of the messages plus a conservative chat-template overhead:
 * each tokenizer token consumes ≥ 1 content byte; special-token wrappers are
 * covered by CHAT_TEMPLATE_OVERHEAD_TOKENS. This is an upper bound, not an
 * exact token count.
 *
 * Queues are a separate meter (operations), not neurons.
 */

import { listOf } from "./core/host";
import { MICROS_PER_NEURON, microsDown, microsUp } from "./core/ledger";
import ledger from "./core/ledger.generated.mjs";

export const NEURONS_PER_M_INPUT = 9091;
export const NEURONS_PER_M_OUTPUT = 27273;
export const FREE_NEURONS_PER_DAY = 10_000;
/** Per-generation and deployment-wide UTC-day ceiling (1,000 headroom below 10k free). */
export const GENERATION_NEURON_CEILING = 9_000;
/** Per-conversation rolling window: at most one AI-backed generateSensemaking. */
export const AI_ATTEMPT_WINDOW_MS = 24 * 60 * 60 * 1000;
export const SYNTHESIS_AI_CLAIM_KEY = "synthesis_ai_claim";
/** Conservative special-token / chat-template overhead (not content bytes). */
export const CHAT_TEMPLATE_OVERHEAD_TOKENS = 256;

/** Smallest output ceilings that can represent the validated JSON schemas. */
export const DISCOVER_MAX_OUTPUT_TOKENS = 2048;
/** 50-record JSON {sid, primaryTopicId, secondaryTopicId}. 1024 is not proven against Gemma. */
export const CATEGORIZE_MAX_OUTPUT_TOKENS = 1536;
export const SYNTHESIS_MAX_OUTPUT_TOKENS = 4096;

/**
 * Combined UTF-8 byte caps for system+user prompts (content only).
 * Sized so worst-case 800 statements × 16 categorize batches + synthesis
 * cannot exceed GENERATION_NEURON_CEILING even with full output tokens.
 */
export const DISCOVERY_PROMPT_MAX_BYTES = 240_000;
export const CATEGORIZE_BATCH_PROMPT_MAX_BYTES = 32_000;
export const SYNTHESIS_PROMPT_MAX_BYTES = 48_000;

export const MAX_CONSENSUS_PROMPT_STATEMENTS = 24;
export const MAX_TENSION_PROMPT_STATEMENTS = 24;
export const CATEGORIZE_BATCH_SIZE = 50;
export const CATEGORIZE_CONCURRENCY = 3;

/** Cloudflare Queues: 1 operation per 64 KB chunk written, read, or deleted. */
export const QUEUE_CHUNK_BYTES = 64_000;
export const QUEUE_MAX_RETRIES = 1;
/**
 * One source revision, message < 64 KB, no DLQ:
 * 1 write + (1 + max_retries) reads + 1 delete = 4 operations.
 * Success path is 3. This is Queue ops, not neurons.
 */
export const QUEUE_OPS_UPPER_BOUND_ONE_REVISION = 1 + (1 + QUEUE_MAX_RETRIES) + 1;

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

export function utf8ByteLength(text: string): number {
  return utf8Encoder.encode(text).length;
}

/** Truncate to max UTF-8 bytes on a code-unit boundary. Never uses string.length as a byte budget. */
export function truncateUtf8(text: string, maxBytes: number): string {
  if (maxBytes <= 0) return "";
  const bytes = utf8Encoder.encode(text);
  if (bytes.length <= maxBytes) return text;
  let end = maxBytes;
  while (end > 0 && (bytes[end]! & 0b1100_0000) === 0b1000_0000) {
    end--;
  }
  return utf8Decoder.decode(bytes.slice(0, end));
}

/**
 * Include every statement ID. Truncate each statement's text so the joined
 * payload is ≤ maxBytes. IDs are never dropped. Throws if even the ID-only
 * payload cannot fit — callers must not send an over-budget prompt.
 */
export function formatStatementsUtf8(
  statements: { sid: number; text: string }[],
  maxBytes: number,
): string {
  const idOnly = statements.map((s) => `[#${s.sid}]`).join("\n");
  const idOnlyBytes = utf8ByteLength(idOnly);
  const headers = statements.map((s) => `[#${s.sid}] `);
  // A cap that is not a size (NaN, a negative number) allows nothing.
  const cap = maxBytes > 0 ? Math.min(Math.floor(maxBytes), Number.MAX_SAFE_INTEGER) : 0;
  const plan = ledger.plan(statements.length, idOnlyBytes, utf8ByteLength(headers.join("\n")), cap);
  switch (plan.$) {
    case "Unfit":
      throw new Error(
        `formatStatementsUtf8: ${statements.length} statement IDs require ${idOnlyBytes} bytes which exceeds cap ${maxBytes}`,
      );
    case "Bare":
      return idOnly;
    case "Texts":
      return statements.map((s, i) => headers[i]! + truncateUtf8(s.text, plan.each)).join("\n");
  }
}

function tokenUpperBound(partBytes: readonly number[]): number {
  return ledger.tokens(listOf(partBytes), CHAT_TEMPLATE_OVERHEAD_TOKENS);
}

export function inputTokenUpperBound(systemPrompt: string, userPrompt: string): number {
  return tokenUpperBound([utf8ByteLength(systemPrompt), utf8ByteLength(userPrompt)]);
}

/** A token count as the kernel takes it: whole, rounded up. Null for what is not a count at all. */
function tokenCount(tokens: number): number | null {
  if (!Number.isFinite(tokens) || tokens < 0) return null;
  return Math.min(Math.ceil(tokens), Number.MAX_SAFE_INTEGER);
}

/**
 * Neurons for one call, priced by the kernel in millionths. NaN when a count is
 * missing and Infinity past what the kernel counts: every ledger refuses both.
 */
export function neuronsForCall(inputTokenUpper: number, maxOutputTokens: number): number {
  const input = tokenCount(inputTokenUpper);
  const output = tokenCount(maxOutputTokens);
  if (input === null || output === null) return Number.NaN;
  const price = ledger.cost({ $: "Tier", input: NEURONS_PER_M_INPUT, output: NEURONS_PER_M_OUTPUT, fee: 0 }, input, output);
  return price.$ === "Priced" ? price.micro / MICROS_PER_NEURON : Number.POSITIVE_INFINITY;
}

export function neuronsForPrompts(
  systemPrompt: string,
  userPrompt: string,
  maxOutputTokens: number,
): number {
  return neuronsForCall(inputTokenUpperBound(systemPrompt, userPrompt), maxOutputTokens);
}

/** Worst-case hold for the final synthesis phase (max prompt bytes + max output tokens). */
export function synthesisPhaseHoldNeurons(): number {
  return neuronsForCall(tokenUpperBound([SYNTHESIS_PROMPT_MAX_BYTES]), SYNTHESIS_MAX_OUTPUT_TOKENS);
}

export class NeuronLedger {
  readonly ceiling: number;
  reserved = 0;

  constructor(ceiling = GENERATION_NEURON_CEILING) {
    this.ceiling = ceiling;
  }

  remaining(): number {
    const ceiling = microsDown(this.ceiling);
    const held = microsUp(this.reserved);
    if (ceiling === null || held === null) return 0;
    return ledger.left(ceiling, held) / MICROS_PER_NEURON;
  }

  /** Synchronous reservation. Concurrent batches must call this before every ai.run. */
  tryReserve(neurons: number): boolean {
    const ask = microsUp(neurons);
    const ceiling = microsDown(this.ceiling);
    const held = microsUp(this.reserved);
    if (ask === null || ceiling === null || held === null) return false;
    const grant = ledger.spend(held, ceiling, ask);
    if (grant.$ === "Refused") return false;
    this.reserved = grant.reserved / MICROS_PER_NEURON;
    return true;
  }
}