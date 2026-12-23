import { MIN_GROUP_STATS_SIZE } from "../math/pipeline";
import type { GroupResult, MathResult, RepresentativeStatement, StatementStat } from "../math/types";
import type { EvidenceBuckets } from "../sensemaking";
import K, { type Cell, type Entry, type Rate } from "./evidence.generated.mjs";
import { type BendList, type BendMaybe, itemsOf, listOf, nat } from "./host";

type Rows = Map<number, Map<number, StatementStat>>;
const unit: Rate = { $: "Rate", votes: 1, total: 1 };

// Keep 100 * seenA * seenB inside one Nat. An invalid published cell is
// neither an observation nor a hidden cell that a certified floor can cover.
function cell(s: StatementStat | undefined): Cell {
  if (!s) return { $: "Hidden" };
  const { agrees, disagrees, seen } = s;
  if (![agrees, disagrees, seen].every((n) => Number.isInteger(n) && n >= 0 && n <= 1_000_000)) {
    return { $: "Votes", agrees: 0, disagrees: 0, seen: 0 };
  }
  return { $: "Votes", agrees, disagrees, seen };
}

function column(rows: Rows, groups: readonly { readonly id: number }[], sid: number): BendList<Cell> {
  return listOf(groups.map(({ id }) => cell(rows.get(id)?.get(sid))));
}

function side(rows: Rows, sid: number, g: GroupResult) {
  return K.side(MIN_GROUP_STATS_SIZE, nat(g.size), cell(rows.get(g.id)?.get(sid)),
    [g.representative, g.representativeTied].some((list) => Array.isArray(list) && list.some((r) => r.sid === sid)));
}

/** A group's representative statements, together with those that score the same as the last one shown. */
export function representativesOf(g: GroupResult): RepresentativeStatement[] {
  return [...g.representative, ...(g.representativeTied ?? [])];
}

function reports(g: GroupResult): boolean {
  return K.reports(MIN_GROUP_STATS_SIZE, nat(g.size));
}

export function reportableGroups(mathResult: MathResult): MathResult["groups"] {
  return mathResult.groups.filter(reports);
}

export function pairAgreeRateGap(
  groupStatsMap: Map<number, Map<number, StatementStat>>,
  sid: number,
  aId: number,
  bId: number,
): number | null {
  const rate = (id: number) => K.agreement(cell(groupStatsMap.get(id)?.get(sid)));
  const gap = K.gap(rate(aId), rate(bId));
  return K.observed(gap) ? gap.votes / gap.total : null;
}

export function distinguishesPair(
  groupStatsMap: Map<number, Map<number, StatementStat>>,
  reportableCount: number,
  sid: number,
  a: MathResult["groups"][number],
  b: MathResult["groups"][number],
): boolean {
  return K.distinguishes(nat(reportableCount), side(groupStatsMap, sid, a), side(groupStatsMap, sid, b));
}

export function evidenceRows(groups: readonly GroupResult[]): Rows {
  return new Map(groups.map((g) => {
    const stats = reports(g) ? g.statementStats ?? [] : [];
    return [g.id, new Map(stats.map((s) => [s.sid, s]))];
  }));
}

export function computeEvidenceBuckets(mathResult: MathResult, statementIds: number[]): EvidenceBuckets {
  const statementStatsMap = new Map(mathResult.statementStats.map((s) => [s.sid, s]));
  const groupStatsMap = evidenceRows(mathResult.groups);
  const groups = reportableGroups(mathResult);
  const reportableGroupIds = new Set(groups.map((g) => g.id));
  const consensusAgreeSids = new Set<number>();
  const consensusDisagreeSids = new Set<number>();
  const eligibleConsensusSids = new Set<number>();
  const consensusMinProbMap = new Map<number, number>();
  const eligibleTensionSids = new Set<number>();

  if (K.multiple(mathResult.groups.length)) {
    for (const direction of ["agree", "disagree"] as const) {
      const agree = direction === "agree";
      const pool = agree ? consensusAgreeSids : consensusDisagreeSids;
      const { [direction]: shown, tied } = mathResult.consensus;
      for (const { sid, minGroupProb: p } of [...shown, ...(tied?.[direction] ?? [])]) {
        if (typeof p === "number") consensusMinProbMap.set(sid, p);
        const floor = typeof p === "number" ? nat(p * 100) : 0;
        // Bound the generated non-tail recursion even for imported snapshots.
        const accepts = (batch: readonly GroupResult[]) => K.consensus(column(groupStatsMap, batch, sid), agree, floor);
        let accepted = true;
        for (let i = 0; i < groups.length && accepted; i += 128) accepted = accepts(groups.slice(i, i + 128));
        if (accepted) {
          pool.add(sid);
          eligibleConsensusSids.add(sid);
        }
      }
    }
  }
  const representatives = new Set(groups.flatMap((g) => representativesOf(g).map((r) => r.sid)));
  for (const sid of new Set([...representatives, ...statementIds])) {
    if (K.candidate(representatives.has(sid), K.across(column(groupStatsMap, groups, sid)))) {
      eligibleTensionSids.add(sid);
    }
  }
  return {
    consensusAgreeSids, consensusDisagreeSids, eligibleConsensusSids, consensusMinProbMap,
    eligibleTensionSids, statementStatsMap, groupStatsMap, reportableGroupIds,
  };
}

// SQLite IDs normally fit directly. Encode unusual IDs as order-preserving
// ordinals rather than clamping two distinct IDs onto the same statement.
function identifiers(sids: readonly number[]) {
  if (sids.every((sid) => nat(sid) === sid)) return { encode: (s: number) => s, decode: (s: number) => s };
  const ordered = [...new Set(sids)].sort((a, b) => a - b);
  const index = new Map(ordered.map((sid, i) => [sid, i]));
  return { encode: (s: number) => index.get(s) ?? s, decode: (s: number) => ordered[s] ?? s };
}

export function rankConsensusSids(
  sids: Iterable<number>,
  groupStatsMap: Map<number, Map<number, StatementStat>>,
  groups: { id: number }[],
  consensusMinProbMap?: Map<number, number>,
): number[] {
  const pool = [...sids];
  const { encode, decode } = identifiers(pool);
  const entries = pool.map((sid): Entry => {
    const p = consensusMinProbMap?.get(sid);
    const floor: BendMaybe<Rate> = p === undefined ? { $: "None" }
      : { $: "Some", value: { $: "Rate", votes: nat(Math.min(1, p) * 1e12), total: 1e12 } };
    const cells = groups.map(({ id }): BendMaybe<Cell> => {
      const row = groupStatsMap.get(id);
      return row?.size ? { $: "Some", value: cell(row.get(sid)) } : { $: "None" };
    });
    const score = K.strength(listOf(cells), floor, unit, false);
    return { $: "Item", sid: encode(sid), score };
  });
  // The pipeline sends two short lists with their ties. Keep long pools off
  // the recursive JS stack while using the same comparison.
  if (entries.length > 128) {
    return entries.sort((a, b) => a.sid === b.sid ? 0 : K.first(true, a, b) ? -1 : 1).map((x) => decode(x.sid));
  }
  return itemsOf(K.rank(listOf(entries))).map((entry) => decode(entry.sid));
}

export function pickDeterministicTensionPair(
  groups: MathResult["groups"],
  groupStatsMap: Map<number, Map<number, StatementStat>>,
  eligibleTensionSids: Iterable<number>,
  known: Set<number>,
): { gA: MathResult["groups"][number]; gB: MathResult["groups"][number]; cites: number[] } | null {
  const pool = [...eligibleTensionSids];
  const { encode, decode } = identifiers(pool);
  const publicGroups = groups.filter(reports);
  let best: BendList<Entry> = { $: "Nil" };
  let pair = null;
  for (const [i, gA] of publicGroups.entries()) {
    for (const gB of publicGroups.slice(i + 1)) {
      let next: BendList<Entry> = { $: "Nil" };
      for (const sid of pool) {
        next = K.consider(known.has(sid), publicGroups.length, side(groupStatsMap, sid, gA),
          side(groupStatsMap, sid, gB), encode(sid), next);
      }
      if (K.better(next, best)) {
        best = next;
        pair = { gA, gB, cites: itemsOf(best).map((entry) => decode(entry.sid)) };
      }
    }
  }
  return pair;
}

export function promptOrder(buckets: EvidenceBuckets, groups: readonly GroupResult[]): number[] {
  const reps = new Map<number, number>();
  for (const g of groups) {
    for (const r of representativesOf(g)) reps.set(r.sid, Math.max(reps.get(r.sid) ?? 0, r.repness));
  }
  const scores = [...buckets.eligibleTensionSids].map((sid) => ({
    sid, gap: K.across(column(buckets.groupStatsMap, groups, sid)),
    rep: reps.has(sid), weight: nat((reps.get(sid) ?? 0) * 1e9),
  }));
  return scores.sort((a, b) => K.prompt_first(a.gap, b.gap, a.rep, b.rep, a.weight, b.weight, a.sid < b.sid)
    ? -1 : 1).map((x) => x.sid);
}

export function fabricated(value: number, sources: ReadonlySet<number>): boolean {
  const mention = nat(Math.ceil(value));
  const offsets = [...sources].filter(Number.isFinite).map((g) => nat(Math.ceil(Math.abs(value - g))));
  return K.fabricated(mention, listOf(offsets));
}
