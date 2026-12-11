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

interface CandidateStatement {
  col: number;
  sid: number;
  seen: number;
  agrees: number;
  disagrees: number;
  passes: number;
  oppRate: number;
}

interface StanceCandidate {
  sid: number;
  direction: "agree" | "disagree";
  supportCount: number;
  seen: number;
  agrees: number;
  disagrees: number;
  passes: number;
  oppRate: number;
  bits: Uint32Array;
}

function popcount32(x: number): number {
  let v = x >>> 0;
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  v = (v + (v >>> 4)) & 0x0f0f0f0f;
  return Math.imul(v, 0x01010101) >>> 24;
}

function popcountBits(bits: Uint32Array, words: number): number {
  let total = 0;
  for (let w = 0; w < words; w++) {
    total += popcount32(bits[w]!);
  }
  return total;
}

function andPopcount(a: Uint32Array, b: Uint32Array, words: number): number {
  let total = 0;
  for (let w = 0; w < words; w++) {
    const x = a[w]! & b[w]!;
    if (x !== 0) total += popcount32(x);
  }
  return total;
}

function andNotPopcount(a: Uint32Array, covered: Uint32Array, words: number): number {
  let total = 0;
  for (let w = 0; w < words; w++) {
    const x = a[w]! & ~covered[w]!;
    if (x !== 0) total += popcount32(x);
  }
  return total;
}

function initAllOnesBitset(n: number, words: number): Uint32Array {
  const bits = new Uint32Array(words);
  bits.fill(0xffffffff);
  const rem = n & 31;
  if (rem !== 0 && words > 0) {
    bits[words - 1] = 0xffffffff >>> (32 - rem);
  }
  return bits;
}

function removeTopRBits(target: Uint32Array, maskBits: Uint32Array, r: number, words: number): void {
  let remaining = r;
  for (let w = 0; w < words && remaining > 0; w++) {
    let overlap = (target[w]! & maskBits[w]!) >>> 0;
    while (overlap !== 0 && remaining > 0) {
      const lsb = (overlap & -overlap) >>> 0;
      target[w] = (target[w]! ^ lsb) >>> 0;
      overlap = (overlap ^ lsb) >>> 0;
      remaining--;
    }
  }
}

function computeBudgets(n: number, k: number): number[] {
  if (k <= 0) return [];
  const q = Math.floor(n / k);
  const rem = n % k;
  const budgets = new Array<number>(k);
  for (let t = 0; t < k; t++) {
    budgets[t] = t < rem ? q + 1 : q;
  }
  return budgets;
}

function compareStanceMetadata(a: StanceCandidate, b: StanceCandidate): number {
  if (b.oppRate !== a.oppRate) return b.oppRate - a.oppRate;
  if (b.supportCount !== a.supportCount) return b.supportCount - a.supportCount;
  if (a.sid !== b.sid) return a.sid - b.sid;
  return a.direction === b.direction ? 0 : a.direction === "agree" ? -1 : 1;
}

function greedyFeasibleBitset(
  V: Uint32Array,
  budgets: number[],
  startIdx: number,
  selected: Uint8Array,
  proposedIneligible: Uint8Array,
  stances: StanceCandidate[],
  words: number,
  simV: Uint32Array,
  simSelected: Uint8Array,
): boolean {
  if (startIdx >= budgets.length) return true;
  simV.set(V);
  simSelected.set(selected);
  const m = stances.length;

  for (let bIdx = startIdx; bIdx < budgets.length; bIdx++) {
    const rb = budgets[bIdx]!;
    let best = -1;
    let bestCount = -1;
    for (let o = 0; o < m; o++) {
      if (simSelected[o]! || proposedIneligible[o]!) continue;
      const count = andPopcount(stances[o]!.bits, simV, words);
      if (count >= rb && count > bestCount) {
        bestCount = count;
        best = o;
      }
    }
    if (best === -1) return false;
    simSelected[best] = 1;
    removeTopRBits(simV, stances[best]!.bits, rb, words);
  }
  return true;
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
  if (n < MIN_DIVERSE_TENSION_PARTICIPANTS || mCols === 0) return null;

  const targetK = Math.max(1, Math.floor(opts.targetK ?? DEFAULT_DIVERSE_TENSION_K));
  const epsilon = opts.epsilon ?? DEFAULT_DIVERSE_TENSION_EPS;
  const minOppositionRate = opts.minOppositionRate ?? MIN_CONTESTED_OPPOSITION_RATE;
  const maxCandidateStatements = Math.max(
    1,
    Math.floor(opts.maxCandidateStatements ?? MAX_CANDIDATE_STATEMENTS),
  );
  const minSupport = Math.max(1, Math.floor(opts.minSupport ?? MIN_STANCE_SUPPORT));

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

  const minSeen = Math.max(4, Math.min(20, Math.ceil(n * 0.1)));
  const allowedSids = opts.allowedSids;
  const candidateCols: CandidateStatement[] = [];
  for (let j = 0; j < mCols; j++) {
    const sid = sids[j]!;
    if (allowedSids && !allowedSids.has(sid)) continue;
    const s = seen[j]!;
    if (s < minSeen) continue;
    const a = agrees[j]!;
    const d = disagrees[j]!;
    const oppRate = Math.min(a, d) / s;
    if (oppRate < minOppositionRate) continue;
    candidateCols.push({
      col: j,
      sid,
      seen: s,
      agrees: a,
      disagrees: d,
      passes: passes[j]!,
      oppRate,
    });
  }
  if (candidateCols.length === 0) return null;

  candidateCols.sort((a, b) => {
    if (b.oppRate !== a.oppRate) return b.oppRate - a.oppRate;
    if (b.seen !== a.seen) return b.seen - a.seen;
    return a.sid - b.sid;
  });
  const keptCols = candidateCols.slice(0, maxCandidateStatements);

  const words = (n + 31) >>> 5;
  const stances: StanceCandidate[] = [];
  const agreeStanceByCol = new Int32Array(mCols).fill(-1);
  const disagreeStanceByCol = new Int32Array(mCols).fill(-1);

  for (const c of keptCols) {
    if (c.agrees >= minSupport) {
      agreeStanceByCol[c.col] = stances.length;
      stances.push({
        sid: c.sid,
        direction: "agree",
        supportCount: c.agrees,
        seen: c.seen,
        agrees: c.agrees,
        disagrees: c.disagrees,
        passes: c.passes,
        oppRate: c.oppRate,
        bits: new Uint32Array(words),
      });
    }
    if (c.disagrees >= minSupport) {
      disagreeStanceByCol[c.col] = stances.length;
      stances.push({
        sid: c.sid,
        direction: "disagree",
        supportCount: c.disagrees,
        seen: c.seen,
        agrees: c.agrees,
        disagrees: c.disagrees,
        passes: c.passes,
        oppRate: c.oppRate,
        bits: new Uint32Array(words),
      });
    }
  }
  const m = stances.length;
  if (m === 0) return null;

  for (let i = 0; i < n; i++) {
    const wordIdx = i >>> 5;
    const mask = 1 << (i & 31);
    const row = raw[i]!;
    for (let j = 0; j < mCols; j++) {
      const v = row[j];
      if (v === 1) {
        const idx = agreeStanceByCol[j]!;
        if (idx >= 0) stances[idx]!.bits[wordIdx] = (stances[idx]!.bits[wordIdx]! | mask) >>> 0;
      } else if (v === -1) {
        const idx = disagreeStanceByCol[j]!;
        if (idx >= 0) stances[idx]!.bits[wordIdx] = (stances[idx]!.bits[wordIdx]! | mask) >>> 0;
      }
    }
  }

  const distMatrix = new Float64Array(m * m);
  const epsNeighbors: number[][] = Array.from({ length: m }, () => []);
  for (let i = 0; i < m; i++) {
    const si = stances[i]!;
    for (let j = i + 1; j < m; j++) {
      const sj = stances[j]!;
      const inter = andPopcount(si.bits, sj.bits, words);
      const union = si.supportCount + sj.supportCount - inter;
      const dist = union === 0 ? 0 : 1 - inter / union;
      distMatrix[i * m + j] = dist;
      distMatrix[j * m + i] = dist;
      if (dist <= epsilon || si.sid === sj.sid) {
        epsNeighbors[i]!.push(j);
        epsNeighbors[j]!.push(i);
      }
    }
  }

  const effectiveK = Math.min(targetK, m);
  const budgets = computeBudgets(n, effectiveK);

  const V = initAllOnesBitset(n, words);
  const covered = new Uint32Array(words);
  const selected = new Uint8Array(m);
  const ineligible = new Uint8Array(m);
  const proposedIneligible = new Uint8Array(m);
  const simV = new Uint32Array(words);
  const simSelected = new Uint8Array(m);

  const chosenIndices: number[] = [];
  const chosenStances: DiverseTensionStance[] = [];

  for (let t = 0; t < budgets.length; t++) {
    const r = budgets[t]!;

    // Stage 1: 優先挑選尚未落入 ε-鄰居且在 V 中達標者；若全遭排除才退回全體達標者以保留 BJR 保證
    let bestElig = -1;
    let bestEligCount = -1;
    let bestAny = -1;
    let bestAnyCount = -1;

    for (let o = 0; o < m; o++) {
      if (selected[o]!) continue;
      const count = andPopcount(stances[o]!.bits, V, words);
      if (count < r) continue;

      if (bestAny === -1 || isBetterStage1(o, count, bestAny, bestAnyCount, stances, epsNeighbors)) {
        bestAny = o;
        bestAnyCount = count;
      }
      if (
        !ineligible[o]! &&
        (bestElig === -1 || isBetterStage1(o, count, bestElig, bestEligCount, stances, epsNeighbors))
      ) {
        bestElig = o;
        bestEligCount = count;
      }
    }

    let pick = bestElig !== -1 ? bestElig : bestAny;

    if (pick === -1) {
      // Stage 2: 在非 ε-鄰居中最大化新涵蓋人數；若無非鄰居則退回未選集；若零新增則提前結束
      const stage2MinSupport = Math.max(MIN_STANCE_SUPPORT, Math.ceil(MIN_STAGE2_SUPPORT_SHARE * n));
      let bestS2Elig = -1;
      let bestS2EligNew = -1;
      let bestS2Any = -1;
      let bestS2AnyNew = -1;

      for (let o = 0; o < m; o++) {
        if (selected[o]!) continue;
        if (stances[o]!.supportCount < stage2MinSupport) continue;
        const newly = andNotPopcount(stances[o]!.bits, covered, words);
        if (bestS2Any === -1 || isBetterStage2(o, newly, bestS2Any, bestS2AnyNew, stances, epsNeighbors)) {
          bestS2Any = o;
          bestS2AnyNew = newly;
        }
        if (
          !ineligible[o]! &&
          (bestS2Elig === -1 || isBetterStage2(o, newly, bestS2Elig, bestS2EligNew, stances, epsNeighbors))
        ) {
          bestS2Elig = o;
          bestS2EligNew = newly;
        }
      }

      if (bestS2Elig !== -1) {
        if (bestS2EligNew <= 0) break;
        pick = bestS2Elig;
      } else if (bestS2Any !== -1 && bestS2AnyNew > 0) {
        pick = bestS2Any;
      } else {
        break;
      }
    }

    const picked = stances[pick]!;
    const newlyCovered = andNotPopcount(picked.bits, covered, words);

    chosenIndices.push(pick);
    chosenStances.push({
      sid: picked.sid,
      direction: picked.direction,
      supportCount: picked.supportCount,
      supportShare: round4(picked.supportCount / n),
      newlyCovered,
      seen: picked.seen,
      agrees: picked.agrees,
      disagrees: picked.disagrees,
      passes: picked.passes,
    });

    selected[pick] = 1;
    for (let w = 0; w < words; w++) {
      covered[w] = (covered[w]! | picked.bits[w]!) >>> 0;
    }
    removeTopRBits(V, picked.bits, r, words);

    const nbrs = epsNeighbors[pick]!;
    if (nbrs.length > 0 && t + 1 < budgets.length) {
      proposedIneligible.set(ineligible);
      for (let idx = 0; idx < nbrs.length; idx++) {
        proposedIneligible[nbrs[idx]!] = 1;
      }
      if (
        greedyFeasibleBitset(
          V,
          budgets,
          t + 1,
          selected,
          proposedIneligible,
          stances,
          words,
          simV,
          simSelected,
        )
      ) {
        ineligible.set(proposedIneligible);
      }
    }
  }

  if (chosenStances.length === 0) return null;

  const coveredCount = popcountBits(covered, words);
  let minPairwiseDistance: number | null = null;
  if (chosenIndices.length >= 2) {
    let minD = Infinity;
    for (let i = 0; i < chosenIndices.length; i++) {
      const a = chosenIndices[i]!;
      for (let j = i + 1; j < chosenIndices.length; j++) {
        const b = chosenIndices[j]!;
        const d = distMatrix[a * m + b]!;
        if (d < minD) minD = d;
      }
    }
    minPairwiseDistance = Number.isFinite(minD) ? round4(minD) : null;
  }

  return {
    method: "diverse-bjr-bipolar",
    targetK: effectiveK,
    epsilon,
    nParticipants: n,
    minSeen,
    coveredCount,
    coverageRatio: round4(coveredCount / n),
    minPairwiseDistance,
    stances: chosenStances,
  };
}

function isBetterStage1(
  cand: number,
  candCount: number,
  cur: number,
  curCount: number,
  stances: StanceCandidate[],
  epsNeighbors: number[][],
): boolean {
  if (candCount !== curCount) return candCount > curCount;
  const nbrDiff = epsNeighbors[cand]!.length - epsNeighbors[cur]!.length;
  if (nbrDiff !== 0) return nbrDiff < 0;
  return compareStanceMetadata(stances[cand]!, stances[cur]!) < 0;
}

function isBetterStage2(
  cand: number,
  candNew: number,
  cur: number,
  curNew: number,
  stances: StanceCandidate[],
  epsNeighbors: number[][],
): boolean {
  if (candNew !== curNew) return candNew > curNew;
  const metaDiff = compareStanceMetadata(stances[cand]!, stances[cur]!);
  if (metaDiff !== 0) return metaDiff < 0;
  return epsNeighbors[cand]!.length < epsNeighbors[cur]!.length;
}
