import type { DiverseTensionStance, StatementStat } from "../math/types";
import { type BendList, type BendMaybe, itemsOf, listOf, nat } from "./host";
import kernel, { type Ballot, type Cell, type Tally, type Tensions } from "./privacy.generated.mjs";

/** The smallest number of people a published figure may stand for, unless a caller names another. */
export const USUAL_K = kernel.minimum();

// Stored results are JSON, so a count may be anything. Below 2^32 no sum of counts leaves the kernel's numbers.
const MAX_COUNT = 2 ** 32 - 1;

function count(value: number): number {
  return nat(value, MAX_COUNT);
}

// Counts are whole, so "at least 2.5" means "at least 3". No count reaches a k that is not a number.
function threshold(k: number): number {
  return Number.isNaN(k) ? MAX_COUNT + 1 : Math.max(0, Math.min(MAX_COUNT + 1, Math.ceil(k)));
}

const AGREE: Ballot = { $: "Agree" };
const DISAGREE: Ballot = { $: "Disagree" };
const PASS: Ballot = { $: "Pass" };
const NO_BALLOTS: BendList<Ballot> = { $: "Nil" };
const NO_VOTES: Tally = { $: "Votes", agrees: 0, disagrees: 0, passes: 0 };
const BATCH = 4096;

export interface Counted {
  agrees: number;
  disagrees: number;
  passes: number;
  seen: number;
}

/** Counts votes into numbered boxes. The kernel counts a batch at a time, so no list grows with the number of votes. */
export class BallotBoxes {
  private readonly counted: Tally[];
  private readonly waiting: BendList<Ballot>[];
  private pending = 0;

  constructor(boxes: number) {
    this.counted = new Array<Tally>(boxes).fill(NO_VOTES);
    this.waiting = new Array<BendList<Ballot>>(boxes).fill(NO_BALLOTS);
  }

  /** 1 agrees, -1 disagrees, anything else passes. */
  cast(box: number, value: number): void {
    const ballot = value === 1 ? AGREE : value === -1 ? DISAGREE : PASS;
    this.waiting[box] = { $: "Con", head: ballot, tail: this.waiting[box]! };
    if (++this.pending === BATCH) this.flush();
  }

  counts(): Counted[] {
    this.flush();
    return this.counted.map((tally) => ({
      agrees: tally.agrees,
      disagrees: tally.disagrees,
      passes: tally.passes,
      seen: kernel.seen(tally),
    }));
  }

  private flush(): void {
    for (let box = 0; box < this.waiting.length; box++) {
      const batch = this.waiting[box]!;
      if (batch.$ === "Nil") continue;
      this.counted[box] = kernel.count(batch, this.counted[box]!);
      this.waiting[box] = NO_BALLOTS;
    }
    this.pending = 0;
  }
}

/** How many clustered people must have seen a statement before it can be consensus. */
export function coverageFloor(people: number): number {
  return kernel.coverage_floor(count(Math.ceil(people)));
}

/** Whether n stands for at least k people. */
export function reaches(k: number, n: number): boolean {
  return kernel.reaches(threshold(k), count(n));
}

function some(total: number | undefined): BendMaybe<number> {
  return total === undefined ? { $: "None" } : { $: "Some", value: count(total) };
}

function cell(size: number, listed: boolean, seen: number): Cell {
  return { $: "Cell", size: count(size), listed, seen: count(seen) };
}

/** Whether a group of this size is reported at all. */
export function reports(k: number, size: number): boolean {
  return kernel.reports(threshold(k), cell(size, true, 0));
}

/** Whether at least two reported groups each saw a statement k times. */
export function corroborated(k: number, sizes: ArrayLike<number>, viewers: readonly number[]): boolean {
  return kernel.corroborated(threshold(k), listOf(viewers.map((seen, g) => cell(sizes[g]!, true, seen))));
}

/**
 * Cuts a list that is sorted by score, best first, after `limit` entries. `tied` holds those behind the cut
 * whose score equals the last one shown, so that the order of the input never decides unseen who is left out.
 */
export function shortList<T extends { readonly metric: number }>(
  ranked: readonly T[],
  limit: number,
): { shown: T[]; tied: T[] } {
  // The same shares multiplied in another order differ in the last bits.
  const places = [0];
  for (let i = 1; i < ranked.length; i++) {
    const above = ranked[i - 1]!.metric;
    places.push(places[i - 1]! + (above - ranked[i]!.metric <= 1e-12 * above ? 0 : 1));
  }
  const first = listOf(places.slice(0, limit));
  let end = Math.min(limit, ranked.length);
  while (end < ranked.length && kernel.admitted(first, places[end]!, limit)) end++;
  return { shown: ranked.slice(0, limit), tied: ranked.slice(limit, end) };
}

interface GroupCounts {
  readonly size: number;
  readonly statementStats?: readonly StatementStat[];
}

/** What may be published about the statements of one result, under one k. */
export class Publication {
  /** Whether some group is too small to be reported. */
  readonly suppressed: boolean;
  private readonly k: number;
  private readonly sizes: number[];
  private readonly cells: (ReadonlyMap<number, StatementStat> | null)[];
  private readonly reported: boolean[];
  private readonly reporting: number;
  private readonly verdicts = new Map<number, boolean>();
  private readonly remainders = new Map<number, boolean>();

  constructor(
    k: number,
    groups: readonly GroupCounts[],
    private readonly totals: ReadonlyMap<number, StatementStat>,
  ) {
    this.k = threshold(k);
    this.sizes = groups.map((g) => g.size);
    this.cells = groups.map((g) => {
      if (!Array.isArray(g.statementStats)) return null;
      const first = new Map<number, StatementStat>();
      for (const stat of g.statementStats) if (!first.has(stat.sid)) first.set(stat.sid, stat);
      return first;
    });
    const groupsOnly = this.row(() => 0);
    this.suppressed = kernel.suppresses(this.k, groupsOnly);
    this.reporting = kernel.reporting(this.k, groupsOnly);
    this.reported = itemsOf(groupsOnly).map((c) => kernel.reports(this.k, c));
  }

  reaches(n: number): boolean {
    return kernel.reaches(this.k, count(n));
  }

  /** Whether the groups' cells of a statement are published. */
  publishable(sid: number): boolean {
    let verdict = this.verdicts.get(sid);
    if (verdict === undefined) {
      const total = this.totals.get(sid);
      verdict = total !== undefined && kernel.publishable(this.k, count(total.seen), this.cellsOf(sid));
      this.verdicts.set(sid, verdict);
    }
    return verdict;
  }

  /** Whether counts over the clustered people only may stand beside a statement's public total. */
  settled(sid: number): boolean {
    let verdict = this.remainders.get(sid);
    if (verdict === undefined) {
      verdict = kernel.settled(this.k, this.totalOf(sid), kernel.clustered(this.cellsOf(sid)));
      this.remainders.set(sid, verdict);
    }
    return verdict;
  }

  /** The public total that a consensus entry quotes when its own counts would isolate the people outside every group. */
  publicTotal(sid: number): StatementStat | null {
    const source = kernel.source(this.k, this.totalOf(sid), kernel.clustered(this.cellsOf(sid)));
    return source.$ === "Totals" ? this.totals.get(sid)! : null;
  }

  /** Whether a consensus entry outlives the suppression of a group. */
  survives(sid: number): boolean {
    return kernel.survives(this.suppressed, this.publishable(sid));
  }

  /** Whether a consensus entry keeps its smallest group-level share. */
  keepsFloor(people: number, sid: number): boolean {
    return kernel.keeps_floor(this.k, count(people), this.reporting, this.publishable(sid));
  }

  /** The cells of a statement in the groups that report. */
  reportedCells(sid: number): StatementStat[] {
    const out: StatementStat[] = [];
    for (let g = 0; g < this.cells.length; g++) {
      const stat = this.reported[g] ? this.cells[g]?.get(sid) : undefined;
      if (stat) out.push(stat);
    }
    return out;
  }

  /** Everybody the published cells of a statement stand for. */
  shownViewers(sid: number): number {
    return kernel.sum(kernel.shown(this.k, this.cellsOf(sid)));
  }

  tensions(people: number, participants: number, stances: readonly DiverseTensionStance[]): Tensions {
    return kernel.tensions(
      this.k,
      count(people),
      count(participants),
      listOf(
        stances.map((s) => ({
          $: "Stance" as const,
          seen: count(s.seen),
          support: count(s.supportCount),
          newly: count(s.newlyCovered),
          total: this.totalOf(s.sid),
          part: kernel.clustered(this.cellsOf(s.sid)),
        })),
      ),
    );
  }

  private totalOf(sid: number): BendMaybe<number> {
    return some(this.totals.get(sid)?.seen);
  }

  private cellsOf(sid: number): BendList<Cell> {
    return this.row((stats) => stats.get(sid)?.seen ?? 0);
  }

  private row(seenIn: (stats: ReadonlyMap<number, StatementStat>) => number): BendList<Cell> {
    return listOf(
      this.cells.map((stats, g) => cell(this.sizes[g]!, stats !== null, stats === null ? 0 : seenIn(stats))),
    );
  }
}
