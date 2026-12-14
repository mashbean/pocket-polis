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
  const clusteredSeenBySid = new Map<number, number>();
  for (const g of groups) {
    for (const cell of g.statementStats ?? []) {
      clusteredSeenBySid.set(cell.sid, (clusteredSeenBySid.get(cell.sid) ?? 0) + cell.seen);
    }
  }
  const diverseAllowedSids = new Set<number>();
  for (const st of statementStats) {
    const residual = st.seen - (clusteredSeenBySid.get(st.sid) ?? 0);
    if (residual === 0 || residual >= MIN_GROUP_STATS_SIZE) {
      diverseAllowedSids.add(st.sid);
    }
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
export const MIN_GROUP_STATS_SIZE = 3;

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
 */
export function privacySafeMathResult(result: MathResult, k = MIN_GROUP_STATS_SIZE): MathResult {
  const totals = new Map(result.statementStats.map((s) => [s.sid, s]));
  const reportable = result.groups.filter((g) => g.size >= k && Array.isArray(g.statementStats));
  const cellOf = (g: GroupResult, sid: number) => g.statementStats?.find((s) => s.sid === sid);

  // 未分群餘數（G01-F3）：全體 seen 減去所有群格 seen 之和（可報告與否皆計）。
  const isResidualSafe = (sid: number): boolean => {
    const total = totals.get(sid);
    if (!total) return false;
    let clusteredSeen = 0;
    for (const g of result.groups) clusteredSeen += cellOf(g, sid)?.seen ?? 0;
    const residual = total.seen - clusteredSeen;
    return residual === 0 || residual >= k;
  };

  // 決定每個陳述是否可公佈群格（整列規則）
  const publishableSids = new Set<number>();
  for (const [sid, total] of totals) {
    if (reportable.length === 0) continue;
    let ok = true;
    let publishedSeen = 0;
    for (const g of reportable) {
      const cell = cellOf(g, sid);
      const seen = cell ? cell.seen : 0;
      if (seen < k) {
        ok = false;
        break;
      }
      publishedSeen += seen;
    }
    if (!ok) continue;
    const residual = total.seen - publishedSeen;
    if (residual !== 0 && residual < k) continue;
    publishableSids.add(sid);
  }

  const rawDiverse = result.diverseTensions ?? null;
  const safeDiverse = ((): DiverseTensionsResult | null => {
    if (
      !rawDiverse ||
      result.nParticipantsClustered < k ||
      rawDiverse.stances.length === 0 ||
      !rawDiverse.stances.every((s) => s.seen >= k && s.supportCount >= k)
    ) {
      return null;
    }
    const kept = rawDiverse.stances.filter((s) => isResidualSafe(s.sid));
    if (kept.length === rawDiverse.stances.length) return rawDiverse;
    if (kept.length === 0) return null;
    const sumNewly = kept.reduce((sum, s) => sum + s.newlyCovered, 0);
    const maxSupport = kept.reduce((m, s) => Math.max(m, s.supportCount), 0);
    const coveredCount = Math.min(rawDiverse.nParticipants, Math.max(sumNewly, maxSupport));
    return {
      ...rawDiverse,
      stances: kept,
      coveredCount,
      coverageRatio: rawDiverse.nParticipants > 0 ? round(coveredCount / rawDiverse.nParticipants) : 0,
      minPairwiseDistance: kept.length >= 2 ? rawDiverse.minPairwiseDistance : null,
    };
  })();

  const sanitizeConsensus = (list: ConsensusStatement[]): ConsensusStatement[] => {
    if (result.nParticipantsClustered < k || reportable.length < 2) {
      return list.map((c) => ({ ...c, minGroupProb: null }));
    }
    if (k !== MIN_GROUP_STATS_SIZE) {
      return list.map((c) => (publishableSids.has(c.sid) ? c : { ...c, minGroupProb: null }));
    }
    return list;
  };

  const hasSuppressedGroup = result.groups.some((g) => g.size < k);

  const recomputeConsensus = (list: ConsensusStatement[]): ConsensusStatement[] => {
    if (!hasSuppressedGroup) return list;
    const out: ConsensusStatement[] = [];
    for (const c of list) {
      if (reportable.length === 0 || !publishableSids.has(c.sid)) continue;
      let succ = 0;
      let seen = 0;
      let metric = 1;
      let ok = true;
      for (const g of reportable) {
        const cell = cellOf(g, c.sid);
        if (!cell) {
          ok = false;
          break;
        }
        const s = c.direction === "agree" ? cell.agrees : cell.disagrees;
        succ += s;
        seen += cell.seen;
        metric *= (s + 1) / (cell.seen + 2);
      }
      if (!ok) continue;
      out.push({ ...c, prob: (succ + 1) / (seen + 2), probTest: propTest(succ, seen), metric });
    }
    out.sort((a, b) => b.metric - a.metric || a.sid - b.sid);
    return out;
  };

  const totalsBasedConsensus = (list: ConsensusStatement[]): ConsensusStatement[] =>
    list.map((c) => {
      if (isResidualSafe(c.sid)) return c;
      const total = totals.get(c.sid);
      if (!total) return c;
      const succ = c.direction === "agree" ? total.agrees : total.disagrees;
      return { ...c, prob: (succ + 1) / (total.seen + 2), probTest: propTest(succ, total.seen) };
    });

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
    pcaModel: result.nParticipantsClustered >= k ? result.pcaModel : undefined,
    diverseTensions: safeDiverse,
    bridging: safeBridging,
    consensus: {
      agree: totalsBasedConsensus(recomputeConsensus(sanitizeConsensus(result.consensus.agree))),
      disagree: totalsBasedConsensus(recomputeConsensus(sanitizeConsensus(result.consensus.disagree))),
    },
    groups: result.groups.map((g) => {
      if (g.size < k) {
        const { statementStats: _omit, ...rest } = g;
        return { ...rest, representative: [], statsRedacted: true };
      }
      return {
        ...g,
        representative: g.representative.filter((r) => r.nSeen >= k && publishableSids.has(r.sid)),
        statementStats: (g.statementStats ?? []).filter((s) => publishableSids.has(s.sid)),
      };
    }),
  };
}

/** @deprecated 舊名；請用 privacySafeMathResult */
export const redactSmallGroupStats = privacySafeMathResult;

function tallyStatements(votes: VoteRow[], statementIds: number[]): StatementStat[] {
  const stats = new Map<number, StatementStat>(
    statementIds.map((sid) => [sid, { sid, agrees: 0, disagrees: 0, passes: 0, seen: 0 }]),
  );
  for (const v of votes) {
    const s = stats.get(v.sid);
    if (!s) continue;
    s.seen++;
    if (v.value === 1) s.agrees++;
    else if (v.value === -1) s.disagrees++;
    else s.passes++;
  }
  return [...stats.values()];
}

function tallyGroupStatements(
  votes: VoteRow[],
  statementIds: number[],
  pidToGroup: Map<string, number>,
  k: number,
): StatementStat[][] {
  const stats: StatementStat[][] = Array.from({ length: k }, () =>
    statementIds.map((sid) => ({ sid, agrees: 0, disagrees: 0, passes: 0, seen: 0 })),
  );
  const maps = stats.map((list) => new Map<number, StatementStat>(list.map((s) => [s.sid, s])));
  for (const v of votes) {
    const g = pidToGroup.get(v.pid);
    if (g === undefined || g < 0 || g >= k) continue;
    const target = maps[g]!.get(v.sid);
    if (!target) continue;
    target.seen++;
    if (v.value === 1) target.agrees++;
    else if (v.value === -1) target.disagrees++;
    else target.passes++;
  }
  return stats;
}

function round(x: number): number {
  return Math.round(x * 10000) / 10000;
}
