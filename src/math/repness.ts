import { BallotBoxes, type Counted, corroborated, coverageFloor, reaches, reports } from "../core/privacy";
import type { VoteMatrix } from "./matrix";
import type { ConsensusStatement, RepresentativeStatement } from "./types";

// 統計檢定門檻：90% 信賴（z > 1.2816），與官方 polis 相同。
export const Z_90 = 1.2816;

// Coverage floor: a statement seen by too few clustered participants must not be listed as consensus (G01-F1).
export function consensusCoverageFloor(nClustered: number): number {
  return coverageFloor(nClustered);
}

/**
 * 單比例檢定的 z 近似（官方 polismath stats 的 prop-test）：
 * 檢定「投此方向的機率是否顯著大於 0.5」，含 +1/+2 pseudocount。
 */
export function propTest(succ: number, seen: number): number {
  const n = Math.max(seen, 1);
  const p = (succ + 1) / (n + 2);
  return 2 * Math.sqrt(n) * (p - 0.5);
}

/**
 * 雙比例檢定的 z 近似（官方 polismath stats 的 two-prop-test）：
 * 檢定群內與群外投此方向的比例是否顯著不同。
 */
export function twoPropTest(
  succIn: number,
  seenIn: number,
  succOut: number,
  seenOut: number,
): number {
  const p1 = (succIn + 1) / (seenIn + 2);
  const p2 = (succOut + 1) / (seenOut + 2);
  const pHat = (succIn + succOut + 1) / (seenIn + seenOut + 2);
  if (pHat <= 0 || pHat >= 1) return 0;
  const se = Math.sqrt(pHat * (1 - pHat) * (1 / (seenIn + 1) + 1 / (seenOut + 1)));
  return se > 0 ? (p1 - p2) / se : 0;
}

interface DirCounts {
  succ: number;
  seen: number;
}

/** 每群 × 每陳述的票數，依群排列 */
function countByGroup(matrix: VoteMatrix, assignments: number[], k: number): Counted[] {
  const nS = matrix.sids.length;
  const boxes = new BallotBoxes(k * nS);
  matrix.raw.forEach((row, i) => {
    const g = assignments[i]!;
    row.forEach((v, j) => {
      if (v !== null) boxes.cast(g * nS + j, v);
    });
  });
  return boxes.counts();
}

/** 每群 × 每陳述 × 每方向的票數統計 */
function tallyByGroup(
  matrix: VoteMatrix,
  assignments: number[],
  k: number,
): { agree: DirCounts[][]; disagree: DirCounts[][] } {
  const nS = matrix.sids.length;
  const counted = countByGroup(matrix, assignments, k);
  const table = (succ: (c: Counted) => number): DirCounts[][] =>
    Array.from({ length: k }, (_, g) =>
      counted.slice(g * nS, (g + 1) * nS).map((c) => ({ succ: succ(c), seen: c.seen })),
    );
  return { agree: table((c) => c.agrees), disagree: table((c) => c.disagrees) };
}

/** 每陳述一列、每群一格的作答統計，附各群人數 */
export function answersByGroup(matrix: VoteMatrix, assignments: number[], k: number) {
  const people = new Array<number>(k).fill(0);
  for (const g of assignments) people[g]! += 1;
  const nS = matrix.sids.length;
  const counted = countByGroup(matrix, assignments, k);
  return matrix.sids.map((_, j) =>
    people.map((size, g) => {
      const { agrees, disagrees, seen } = counted[g * nS + j]!;
      return { people: size, agrees, disagrees, seen };
    }),
  );
}

const pseudoProb = (c: DirCounts) => (c.succ + 1) / (c.seen + 2);

/**
 * 各群的代表性陳述（官方 polis 的 repness）：
 * 群內機率顯著 > 0.5、且與群外比例顯著不同、且 repness 比 > 1 的陳述，
 * 以 metric = prob × probTest × repness × repnessTest 排序取前 topN。
 * 一個群若沒有任何陳述通過檢定，退而取 metric 最高者，讓每群至少有一句。
 */
export function representativeStatements(
  matrix: VoteMatrix,
  assignments: number[],
  k: number,
  topN = 5,
): RepresentativeStatement[][] {
  const { agree, disagree } = tallyByGroup(matrix, assignments, k);
  const nS = matrix.sids.length;
  const out: RepresentativeStatement[][] = [];

  for (let g = 0; g < k; g++) {
    const candidates: (RepresentativeStatement & { passes: boolean })[] = [];
    for (let j = 0; j < nS; j++) {
      for (const [direction, table] of [
        ["agree", agree],
        ["disagree", disagree],
      ] as const) {
        const inG = table[g]![j]!;
        let succOut = 0;
        let seenOut = 0;
        for (let og = 0; og < k; og++) {
          if (og === g) continue;
          succOut += table[og]![j]!.succ;
          seenOut += table[og]![j]!.seen;
        }
        if (inG.seen === 0) continue;
        const prob = pseudoProb(inG);
        const probZ = propTest(inG.succ, inG.seen);
        const probOut = (succOut + 1) / (seenOut + 2);
        const repness = prob / probOut;
        const repnessZ = k > 1 ? twoPropTest(inG.succ, inG.seen, succOut, seenOut) : 0;
        const passes = k > 1 ? probZ > Z_90 && repnessZ > Z_90 && repness > 1 : probZ > Z_90;
        const metric = prob * Math.max(probZ, 0) * repness * Math.max(repnessZ, k > 1 ? 0 : 1);
        candidates.push({
          sid: matrix.sids[j]!,
          direction,
          prob,
          probTest: probZ,
          repness,
          repnessTest: repnessZ,
          metric,
          nSuccess: inG.succ,
          nSeen: inG.seen,
          passes,
        });
      }
    }
    // 同一陳述兩個方向都入選時只留 metric 較高者
    const bySid = new Map<number, RepresentativeStatement & { passes: boolean }>();
    for (const c of candidates) {
      const prev = bySid.get(c.sid);
      if (!prev || c.metric > prev.metric) bySid.set(c.sid, c);
    }
    const deduped = [...bySid.values()];
    let selected = deduped
      .filter((c) => c.passes)
      .sort((a, b) => b.metric - a.metric)
      .slice(0, topN);
    if (selected.length === 0 && deduped.length > 0) {
      selected = deduped.sort((a, b) => b.metric - a.metric).slice(0, 1);
    }
    out.push(selected.map(({ passes: _passes, ...rest }) => rest));
  }
  return out;
}

/**
 * Group-aware consensus（官方 polis 的 group-informed consensus）：
 * metric 為各群投同方向機率（含 pseudocount）的乘積——必須每一群都
 * 傾向同一邊，分數才會高。另要求全體比例顯著 > 0.5。
 */
export function consensusStatements(
  matrix: VoteMatrix,
  assignments: number[],
  k: number,
  topN = 5,
  minGroupSize = 3,
): { agree: ConsensusStatement[]; disagree: ConsensusStatement[] } {
  const { agree, disagree } = tallyByGroup(matrix, assignments, k);
  const nS = matrix.sids.length;
  const floor = consensusCoverageFloor(assignments.length);
  const groupSizes = new Uint32Array(k);
  for (let i = 0; i < assignments.length; i++) {
    const g = assignments[i]!;
    if (g >= 0 && g < k) groupSizes[g]! += 1;
  }
  const reported = Array.from(groupSizes, (size) => reports(minGroupSize, size));

  const compute = (table: DirCounts[][], direction: "agree" | "disagree") => {
    const list: ConsensusStatement[] = [];
    for (let j = 0; j < nS; j++) {
      let metric = 1;
      let succAll = 0;
      let seenAll = 0;
      let minGroupProb = Infinity;
      const viewers = new Array<number>(k);
      for (let g = 0; g < k; g++) {
        const c = table[g]![j]!;
        const p = pseudoProb(c);
        metric *= p;
        succAll += c.succ;
        seenAll += c.seen;
        viewers[g] = c.seen;
        if (reported[g] && p < minGroupProb) minGroupProb = p;
      }
      if (!reaches(floor, seenAll)) continue;
      const probZ = propTest(succAll, seenAll);
      if (probZ <= Z_90) continue;
      list.push({
        sid: matrix.sids[j]!,
        direction,
        prob: (succAll + 1) / (seenAll + 2),
        probTest: probZ,
        metric,
        minGroupProb:
          corroborated(minGroupSize, groupSizes, viewers) && Number.isFinite(minGroupProb) ? minGroupProb : null,
      });
    }
    return list.sort((a, b) => b.metric - a.metric).slice(0, topN);
  };

  return { agree: compute(agree, "agree"), disagree: compute(disagree, "disagree") };
}