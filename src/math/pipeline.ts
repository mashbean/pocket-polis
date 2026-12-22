import { BallotBoxes, type Counted, Publication, USUAL_K } from "../core/privacy";
import { bridgingRank } from "./bridging";
import { diverseBjrTensions } from "./diverse-bjr";
import { buildMatrix, inclusionThreshold } from "./matrix";
import { chooseGroups } from "./kmeans";
import { powerPCA, projectParticipants } from "./pca";
import { consensusStatements, propTest, representativeStatements } from "./repness";
import { hashSeed, mulberry32 } from "./rng";
import type {
  ConsensusStatement,
  DiverseTensionsResult,
  GroupResult,
  MathResult,
  OpinionPoint,
  PcaModel,
  PipelineOutput,
  StatementStat,
  VoteRow,
} from "./types";

const GROUP_LABELS = ["A", "B", "C", "D", "E"];

export interface PipelineInput {
  conversationId: string;
  /** 只包含已核准陳述上的投票 */
  votes: VoteRow[];
  /** 已核准陳述的 id */
  statementIds: number[];
  computedAt: number;
  /** 前一次結果的群數（k-smoothing：差距在 buffer 內時保留） */
  previousK?: number | null;
}

export function computeMath(input: PipelineInput): PipelineOutput {
  const { votes, statementIds } = input;
  const rng = mulberry32(hashSeed(`${input.conversationId}:${votes.length}:${statementIds.length}`));

  const statementStats = tallyStatements(votes, statementIds);
  const allPids = new Set(votes.map((v) => v.pid));

  const threshold = inclusionThreshold(statementIds.length);
  const matrix = buildMatrix(votes, statementIds, threshold);

  const base: MathResult = {
    computedAt: input.computedAt,
    nParticipantsTotal: allPids.size,
    nParticipantsClustered: matrix.pids.length,
    nVotes: votes.length,
    nStatements: statementIds.length,
    inclusionThreshold: threshold,
    k: 0,
    silhouette: null,
    points: [],
    groups: [],
    consensus: { agree: [], disagree: [] },
    statementStats,
    bridging: null,
    diverseTensions: null,
  };

  if (matrix.pids.length === 0 || statementIds.length === 0) {
    return { publicResult: base, pidPoints: {} };
  }

  const comps = powerPCA(matrix.centered, statementIds.length, rng);
  const projected = projectParticipants(matrix, comps);
  let grouping = chooseGroups(projected, rng, input.previousK ?? null);

  // 投影可能放大微小差異；參照 civic-talk 的變異解釋門檻，在完整投票空間
  // 檢查分群，而非把投影上看似分離的點直接當成不同陣營。
  if (grouping.k > 1) {
    const sums = Array.from({ length: grouping.k }, () => new Float64Array(statementIds.length));
    const sizes = new Array<number>(grouping.k).fill(0);
    matrix.centered.forEach((row, i) => {
      const group = grouping.assignments[i]!;
      sizes[group]!++;
      row.forEach((value, j) => { sums[group]![j]! += value; });
    });
    let total = 0;
    let within = 0;
    matrix.centered.forEach((row, i) => {
      const group = grouping.assignments[i]!;
      row.forEach((value, j) => {
        total += value * value;
        within += (value - sums[group]![j]! / sizes[group]!) ** 2;
      });
    });
    if (total <= 1e-10 || within > total / 3) {
      grouping = {
        k: 1,
        assignments: projected.map(() => 0),
        centers: [{
          x: projected.reduce((sum, p) => sum + p.x, 0) / projected.length,
          y: projected.reduce((sum, p) => sum + p.y, 0) / projected.length,
        }],
        silhouette: null,
      };
    }
  }

  // 依群大小重新編號（最大的是 A），視覺與敘事穩定
  const sizes = new Array<number>(grouping.k).fill(0);
  for (const a of grouping.assignments) sizes[a]!++;
  const order = [...sizes.keys()].sort((a, b) => sizes[b]! - sizes[a]!);
  const renumber = new Map(order.map((oldId, newId) => [oldId, newId]));

  const assignments = grouping.assignments.map((a) => renumber.get(a)!);
  const points: OpinionPoint[] = projected.map((p, i) => ({
    x: round(p.x),
    y: round(p.y),
    group: assignments[i]!,
  }));

  const pidToGroup = new Map<string, number>();
  matrix.pids.forEach((pid, i) => {
    pidToGroup.set(pid, assignments[i]!);
  });
  const groupStats = tallyGroupStatements(votes, statementIds, pidToGroup, grouping.k);

  const reps = representativeStatements(matrix, assignments, grouping.k);
  const groups: GroupResult[] = [];
  const groupCenters: [number, number][] = [];
  for (let g = 0; g < grouping.k; g++) {
    const members = points.filter((p) => p.group === g);
    const cx = round(members.reduce((s, p) => s + p.x, 0) / Math.max(members.length, 1));
    const cy = round(members.reduce((s, p) => s + p.y, 0) / Math.max(members.length, 1));
    const center: [number, number] = [cx, cy];
    groupCenters.push(center);
    groups.push({
      id: g,
      label: GROUP_LABELS[g] ?? `${g + 1}`,
      size: members.length,
      center,
      representative: reps[g] ?? [],
      statementStats: groupStats[g] ?? [],
    });
  }

  const pcaModel: PcaModel = {
    sids: statementIds.slice(),
    colMeans: Array.from(matrix.colMeans, round),
    comp1: Array.from(comps[0], round),
    comp2: Array.from(comps[1], round),
    groupCenters,
  };

  const consensus = consensusStatements(matrix, assignments, grouping.k, 5, MIN_GROUP_STATS_SIZE);
  const bridging = bridgingRank(matrix, mulberry32(hashSeed(`${input.conversationId}:bridging:${votes.length}`)));
  // Pre-filter G01-F3 residual-safe statements (residual === 0 or >= k) before DiverseBJR
  // so post-filtering in privacySafeMathResult does not drop early stances and shrink coveredCount.
  const rules = new Publication(MIN_GROUP_STATS_SIZE, groups, new Map(statementStats.map((s) => [s.sid, s])));
  const diverseAllowedSids = new Set<number>();
  for (const st of statementStats) {
    if (rules.settled(st.sid)) diverseAllowedSids.add(st.sid);
  }
  const diverseTensions = diverseBjrTensions(matrix, { allowedSids: diverseAllowedSids });

  const pidPoints: Record<string, OpinionPoint> = {};
  matrix.pids.forEach((pid, i) => {
    pidPoints[pid] = points[i]!;
  });

  return {
    publicResult: {
      ...base,
      k: grouping.k,
      silhouette: grouping.silhouette === null ? null : round(grouping.silhouette),
      points,
      groups,
      consensus,
      bridging,
      diverseTensions,
      pcaModel,
    },
    pidPoints,
  };
}

/**
 * 公開每群逐陳述票數的最小群體人數（k-匿名下限）。
 * k-means 可能產出 1～2 人的群；其 agree/disagree/pass 逐陳述統計等同於揭露個人投票，
 * 即使關閉開放資料匯出也會外洩。低於此人數的群，statementStats 不進公開 /results、
 * 不進 AI 提示的群體對比、也不得作為張力證據。
 */
export const MIN_GROUP_STATS_SIZE = USUAL_K;

/**
 * 隱私安全版 MathResult（k = MIN_GROUP_STATS_SIZE）。公開 /results 與 AI／確定性綜整一律只看這個版本；
 * 完整版只存在 DO 的 mathCache 內。三層規則：
 *
 * 1. 群體下限：size < k 的群只保留 id / label / size / center（statementStats 與 representative 移除，
 *    標記 statsRedacted）。representativeStatements() 對每群至少退而取一句，單人群的代表性方向就是那個人的投票。
 * 2. 逐格下限：即使群 >= k，某陳述在該群的 seen 仍可能是 1～2，直接公佈 {agrees, disagrees, passes, seen}
 *    等於公佈那一兩個人的選擇。任一格 seen < k 即整列（該陳述所有群的格子）抑制。
 * 3. 互補差分：全體 statementStats 減去已公佈群格，餘數 = 未分群者 + 被抑制格。整列抑制讓被抑制格
 *    不會單獨成為餘數；再要求餘數的 seen 為 0 或 >= k，否則同樣整列抑制。於是每個可公佈或可推導的
 *    池子都 >= k。
 * 代表性陳述亦套用逐格下限（nSeen < k 者移除），因其自帶 nSuccess / nSeen。
 * 4. 差分通道（X03-F3 / G01-F3）：bridging 與 consensus 原只彙總已分群者。
 *    - 若有群被抑制（size < k），consensus 改以可報告群重算（無可報告群格時該條目移除）。
 *    - bridging 的 counts 一律改用已公開的全體 totals（保留 score / polarity）。
 *    - 任一陳述的未分群餘數為 1..k-1 時，consensus 條目改以全體 totals 重算 prob / probTest（保留 metric）。
 * 每一條規則的判定都在 core/privacy 核心（定律見 core/privacy/LAWS.bend）；這裡只負責查表、浮點分數與組裝。
 */
export function privacySafeMathResult(result: MathResult, k = MIN_GROUP_STATS_SIZE): MathResult {
  const totals = new Map(result.statementStats.map((s) => [s.sid, s]));
  const rules = new Publication(k, result.groups, totals);
  const people = result.nParticipantsClustered;

  const rawDiverse = result.diverseTensions ?? null;
  const safeDiverse = ((): DiverseTensionsResult | null => {
    if (!rawDiverse) return null;
    const verdict = rules.tensions(people, rawDiverse.nParticipants, rawDiverse.stances);
    if (verdict.$ === "Withheld") return null;
    if (verdict.$ === "Whole") return rawDiverse;
    // 未分群餘數不安全的立場逐則移除（G01-F3），其餘立場與順序不變。聚合欄位依保留立場重算；
    // minPairwiseDistance 無法由已公開欄位重算故保留原值，僅剩一則時歸 null。
    return {
      ...rawDiverse,
      stances: rawDiverse.stances.filter((s) => rules.settled(s.sid)),
      coveredCount: verdict.covered,
      coverageRatio: rawDiverse.nParticipants > 0 ? round(verdict.covered / rawDiverse.nParticipants) : 0,
      minPairwiseDistance: verdict.apart ? rawDiverse.minPairwiseDistance : null,
    };
  })();

  const sanitizeConsensus = (list: ConsensusStatement[]): ConsensusStatement[] =>
    list.map((c) => (rules.keepsFloor(people, c.sid) ? c : { ...c, minGroupProb: null }));

  // consensus 改以可報告群重算：prob / metric / probTest 皆只來自已公佈的可報告格，
  // 差分只能得到 1（或可報告群自身的資訊）；沒有可公佈格的條目移除，不清空整批。
  const recomputeConsensus = (list: ConsensusStatement[]): ConsensusStatement[] => {
    if (!rules.suppressed) return list;
    const out: ConsensusStatement[] = [];
    for (const c of list) {
      if (!rules.survives(c.sid)) continue;
      let succ = 0;
      let metric = 1;
      for (const cell of rules.reportedCells(c.sid)) {
        const s = c.direction === "agree" ? cell.agrees : cell.disagrees;
        succ += s;
        metric *= (s + 1) / (cell.seen + 2);
      }
      const seen = rules.shownViewers(c.sid);
      out.push({ ...c, prob: (succ + 1) / (seen + 2), probTest: propTest(succ, seen), metric });
    }
    out.sort((a, b) => b.metric - a.metric || a.sid - b.sid);
    return out;
  };

  // 未分群餘數不安全時（G01-F3）：consensus 條目、metric 與 minGroupProb 依既有設計保留，
  // 但只彙總已分群者的 prob / probTest 改以已公開的全體 totals 計算，使 prob 反推只能得到
  // 全體票數。須在可報告群重算之後套用（先重算 metric，再以 totals 取代 prob / probTest）；
  // 餘數安全（0 或 >= k）的條目不動。
  const totalsBasedConsensus = (list: ConsensusStatement[]): ConsensusStatement[] =>
    list.map((c) => {
      const total = rules.publicTotal(c.sid);
      if (!total) return c;
      const succ = c.direction === "agree" ? total.agrees : total.disagrees;
      return { ...c, prob: (succ + 1) / (total.seen + 2), probTest: propTest(succ, total.seen) };
    });

  // bridging 一律保留 score / polarity，counts 改用已公開的全體 totals（不論是否有群被抑制）:
  // 全體減 bridging 恆為 0，不再是僅入圖彙總的精確差分；無全體統計的陳述直接移除。
  const safeBridging = (() => {
    if (!result.bridging) return result.bridging;
    const statements = [];
    for (const s of result.bridging.statements) {
      const total = totals.get(s.sid);
      if (!total) continue;
      statements.push({ ...s, seen: total.seen, agrees: total.agrees, disagrees: total.disagrees });
    }
    return { ...result.bridging, statements };
  })();

  return {
    ...result,
    bridging: safeBridging,
    pcaModel: rules.reaches(people) ? result.pcaModel : undefined,
    consensus: {
      agree: totalsBasedConsensus(recomputeConsensus(sanitizeConsensus(result.consensus.agree))),
      disagree: totalsBasedConsensus(recomputeConsensus(sanitizeConsensus(result.consensus.disagree))),
    },
    diverseTensions: safeDiverse,
    groups: result.groups.map((g) => {
      if (!rules.reaches(g.size)) {
        const { statementStats: _omit, ...rest } = g;
        return { ...rest, representative: [], statsRedacted: true };
      }
      return {
        ...g,
        representative: g.representative.filter((r) => rules.reaches(r.nSeen) && rules.publishable(r.sid)),
        statementStats: (g.statementStats ?? []).filter((s) => rules.publishable(s.sid)),
      };
    }),
  };
}

/** @deprecated 舊名；請用 privacySafeMathResult */
export const redactSmallGroupStats = privacySafeMathResult;

/** 每一格的票數：box 回傳格子編號，不計入的票回傳 undefined */
function tally(votes: VoteRow[], boxes: number, box: (v: VoteRow) => number | undefined): Counted[] {
  const counter = new BallotBoxes(boxes);
  for (const v of votes) {
    const at = box(v);
    if (at !== undefined) counter.cast(at, v.value);
  }
  return counter.counts();
}

function tallyStatements(votes: VoteRow[], statementIds: number[]): StatementStat[] {
  const sids = [...new Set(statementIds)];
  const boxOf = new Map(sids.map((sid, box) => [sid, box]));
  return tally(votes, sids.length, (v) => boxOf.get(v.sid)).map((counted, box) => ({ sid: sids[box]!, ...counted }));
}

function tallyGroupStatements(
  votes: VoteRow[],
  statementIds: number[],
  pidToGroup: Map<string, number>,
  k: number,
): StatementStat[][] {
  const width = statementIds.length;
  const boxOf = new Map(statementIds.map((sid, box) => [sid, box]));
  const counted = tally(votes, k * width, (v) => {
    const g = pidToGroup.get(v.pid);
    const box = boxOf.get(v.sid);
    return g === undefined || g < 0 || g >= k || box === undefined ? undefined : g * width + box;
  });
  return Array.from({ length: k }, (_, g) =>
    statementIds.map((sid, box) => ({ sid, ...counted[g * width + box]! })),
  );
}

function round(x: number): number {
  return Math.round(x * 10000) / 10000;
}