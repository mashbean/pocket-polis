import kernel, { type Column, type Entry, type Share } from "../core/diverse.generated.mjs";
import { itemsOf, listOf } from "../core/host";
import type { VoteMatrix } from "./matrix";
import type { DiverseTensionStance, DiverseTensionsResult } from "./types";

/**
 * DiverseBJR 雙極多元張力光譜（Diversity-aware Balanced Justified Representation）。
 *
 * 參考 Hafid / Berriche / Cointet (2025/2026, arXiv:2602.15439) 雙階段貪婪流程：
 * - 先從非共識分歧池篩選有實質正反張力的陳述，將 agree / disagree 分別編碼為候選立場；
 * - Stage 1 依配額 r_j = floor(n/k) (+1) 挑選高支持立場，優先排除 ε-鄰居（Jaccard 距離 <= ε），
 *   並以貪婪可行性模擬器確認其餘配額仍可滿足時才鎖定鄰居，保留 BJR 保證；
 * - Stage 2 在非 ε-鄰居中最大化尚未被已選立場涵蓋的參與者數（若零新增則提前結束）。
 *
 * Every decision above is made by core/diverse/kernel.bend, which has the laws. This file
 * counts the votes, packs the supporters of each stance into words, and rounds what is shown.
 */
export const MIN_DIVERSE_TENSION_PARTICIPANTS = 4;
export const DEFAULT_DIVERSE_TENSION_K = 5;
export const DEFAULT_DIVERSE_TENSION_EPS = 0.55;
export const MIN_CONTESTED_OPPOSITION_RATE = 0.15;
export const MAX_CANDIDATE_STATEMENTS = 32;
export const MIN_STANCE_SUPPORT = 3;
// Stage-2 fallback floor relative to n so a tiny fringe cannot manufacture public tensions (G01-F2).
export const MIN_STAGE2_SUPPORT_SHARE = 0.01;

export interface DiverseBjrOptions {
  targetK?: number;
  epsilon?: number;
  minOppositionRate?: number;
  maxCandidateStatements?: number;
  minSupport?: number;
  /** 僅允許從指定 sid 白名單挑選候選（例如預先排除未分群餘數不安全陳述） */
  allowedSids?: ReadonlySet<number>;
}

/** The kernel multiplies two counts, or a count and a denominator of twice that size, below 2^48. */
const LARGEST_COUNT = 2 ** 23;
const LARGEST_OPTION = 2 ** 32;

/** Math.max(1, Math.floor(value)) as a whole number, or null where that is NaN. */
function wholeOption(value: number): number | null {
  const whole = Math.floor(value);
  return Number.isNaN(whole) ? null : Math.min(Math.max(1, whole), LARGEST_OPTION);
}

/**
 * The smallest fraction that `holds` accepts among those with a denominator up to `limit`.
 * `holds` is the floating-point test of the threshold and must not turn false as the fraction
 * grows. Any count / total with total <= limit then passes the floating-point test exactly when
 * it is at least this fraction, which the kernel decides in whole numbers.
 */
function leastShare(holds: (top: number, bottom: number) => boolean, limit: number): Share {
  if (holds(0, 1)) return { $: "Share", top: 0, bottom: 1 };
  if (!holds(1, 1)) return { $: "Share", top: 1, bottom: 0 };
  let lowTop = 0;
  let lowBottom = 1;
  let top = 1;
  let bottom = 1;
  while (lowBottom + bottom <= limit) {
    const midTop = lowTop + top;
    const midBottom = lowBottom + bottom;
    if (holds(midTop, midBottom)) {
      top = midTop;
      bottom = midBottom;
    } else {
      lowTop = midTop;
      lowBottom = midBottom;
    }
  }
  return { $: "Share", top, bottom };
}

function round4(x: number): number {
  return Math.round(x * 10000) / 10000;
}

/**
 * 從入圖參與者的投票矩陣中選出最多 targetK 則跨立場、彼此低重疊的代表分歧立場。
 */
export function diverseBjrTensions(
  matrix: VoteMatrix,
  opts: DiverseBjrOptions = {},
): DiverseTensionsResult | null {
  const n = matrix.pids.length;
  const mCols = matrix.sids.length;
  if (mCols === 0) return null;

  const target = wholeOption(opts.targetK ?? DEFAULT_DIVERSE_TENSION_K);
  const most = wholeOption(opts.maxCandidateStatements ?? MAX_CANDIDATE_STATEMENTS);
  const least = wholeOption(opts.minSupport ?? MIN_STANCE_SUPPORT);
  if (target === null || most === null || least === null) return null;
  const epsilon = opts.epsilon ?? DEFAULT_DIVERSE_TENSION_EPS;
  const minOppositionRate = opts.minOppositionRate ?? MIN_CONTESTED_OPPOSITION_RATE;

  const seen = new Uint32Array(mCols);
  const agrees = new Uint32Array(mCols);
  const disagrees = new Uint32Array(mCols);
  const passes = new Uint32Array(mCols);
  const { raw, sids } = matrix;

  for (let i = 0; i < n; i++) {
    const row = raw[i]!;
    for (let j = 0; j < mCols; j++) {
      const v = row[j];
      if (v === null || v === undefined) continue;
      seen[j]! += 1;
      if (v === 1) agrees[j]! += 1;
      else if (v === -1) disagrees[j]! += 1;
      else if (v === 0) passes[j]! += 1;
    }
  }

  let largestSeen = 1;
  const columns: Column[] = [];
  const allowedSids = opts.allowedSids;
  for (let j = 0; j < mCols; j++) {
    const sid = sids[j]!;
    if (!Number.isSafeInteger(sid) || sid < 0) return null;
    if (seen[j]! > largestSeen) largestSeen = seen[j]!;
    columns.push({
      $: "Column",
      col: j,
      sid,
      allowed: !allowedSids || allowedSids.has(sid),
      agrees: agrees[j]!,
      disagrees: disagrees[j]!,
      seen: seen[j]!,
    });
  }
  if (n > LARGEST_COUNT || largestSeen > LARGEST_COUNT) return null;

  const stances = itemsOf(
    kernel.shortlist(
      {
        $: "Rule",
        crowd: n,
        share: leastShare((top, bottom) => !(top / bottom < minOppositionRate), largestSeen),
        most,
        least,
      },
      listOf(columns),
    ),
  );
  if (stances.length === 0) return null;

  const words = (n + 31) >>> 5;
  const agreeBits = new Array<Uint32Array | undefined>(mCols);
  const disagreeBits = new Array<Uint32Array | undefined>(mCols);
  const packed = stances.map((stance) => {
    const bits = new Uint32Array(words);
    (stance.agree ? agreeBits : disagreeBits)[stance.of.col] = bits;
    return bits;
  });
  for (let i = 0; i < n; i++) {
    const wordIdx = i >>> 5;
    const mask = 1 << (i & 31);
    const row = raw[i]!;
    for (let j = 0; j < mCols; j++) {
      const v = row[j];
      const bits = v === 1 ? agreeBits[j] : v === -1 ? disagreeBits[j] : undefined;
      if (bits) bits[wordIdx] = (bits[wordIdx]! | mask) >>> 0;
    }
  }
  const entries = stances.map(
    (stance, o): Entry => ({ $: "Entry", stance, bits: listOf(packed[o]!) }),
  );

  const outcome = kernel.select(
    n,
    target,
    leastShare((top, bottom) => 1 - top / bottom <= epsilon, 2 * largestSeen),
    listOf(entries),
  );
  const chosenStances = itemsOf(outcome.picks).map((pick): DiverseTensionStance => {
    const stance = pick.cand.stance;
    const supportCount = kernel.support(stance);
    return {
      sid: stance.of.sid,
      direction: stance.agree ? "agree" : "disagree",
      supportCount,
      supportShare: round4(supportCount / n),
      newlyCovered: pick.fresh,
      seen: stance.of.seen,
      agrees: stance.of.agrees,
      disagrees: stance.of.disagrees,
      passes: passes[stance.of.col]!,
    };
  });
  if (chosenStances.length === 0) return null;

  const closest = outcome.closest;
  return {
    method: "diverse-bjr-bipolar",
    targetK: outcome.slots,
    epsilon,
    nParticipants: n,
    minSeen: kernel.floor(n),
    coveredCount: outcome.covered,
    coverageRatio: round4(outcome.covered / n),
    minPairwiseDistance:
      closest.$ === "None" ? null : round4(1 - closest.value.inter / closest.value.union),
    stances: chosenStances,
  };
}