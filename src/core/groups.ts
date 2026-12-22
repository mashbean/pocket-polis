import kernel, { type Answers, type Score } from "./groups.generated.mjs";
import { type BendList, type BendMaybe, itemsOf, listOf, nat } from "./host";

/** The best silhouette, in the steps the kernel counts in. A power of two keeps every comparison exact. */
const ONE = 2 ** 42;

/** How much better a new number of groups has to score, as a share of the best silhouette. */
export const MARGIN = 1 / kernel.margin();

function score(k: number, sil: number): Score {
  return { $: "Score", k, score: nat(Math.floor(sil * ONE)) };
}

function history(previousK: number | null): BendMaybe<number> {
  return previousK !== null && Number.isSafeInteger(previousK) && previousK >= 0
    ? { $: "Some", value: nat(previousK) }
    : { $: "None" };
}

/** Whether these people can be divided at all. */
export function divisible(people: number, spots: number): boolean {
  return kernel.divisible(people, spots);
}

/** The numbers of groups worth trying. */
export function attempts(spots: number, points: number): number[] {
  return itemsOf(kernel.attempts(spots, points));
}

/** The best number of groups among these scores, or the previous one if it is about as good. */
export function select(scores: readonly { k: number; sil: number }[], previousK: number | null): number {
  const [first, ...rest] = scores.map(({ k, sil }) => score(k, sil));
  return kernel.select(first!, listOf(rest), ONE, history(previousK));
}

export interface Candidate {
  readonly k: number;
  readonly sil: number;
  /** The group of each point. */
  readonly groups: readonly number[];
}

/** The number of groups to show, or null for one group of everybody. `people` counts who each point stands for. */
export function settle(
  candidates: readonly Candidate[],
  people: readonly number[],
  previousK: number | null,
): number | null {
  const splits = candidates.map(({ k, sil, groups }) => ({
    $: "Split" as const,
    k,
    score: score(k, sil).score,
    dots: listOf(groups.map((group, i) => ({ $: "Dot" as const, group, people: people[i]! }))),
  }));
  const verdict = kernel.settle(listOf(splits), ONE, history(previousK));
  return verdict.$ === "Divided" ? verdict.k : null;
}

/** One row per statement, one entry per group. Whether the groups explain two thirds of all differences. */
export function explained(rows: readonly (readonly Omit<Answers, "$">[])[]): boolean {
  const people = (rows[0] ?? []).reduce((sum, cell) => sum + cell.people, 0);
  // The square of a balance and three times the sum of all differences have to stay below 2^48.
  const bits = (n: number) => Math.ceil(Math.log2(Math.max(1, n)));
  const fine = 2 ** Math.max(0, Math.min(22 - bits(people), Math.floor((46 - bits(people * rows.length)) / 2)));
  const list: BendList<BendList<Answers>> = listOf(
    rows.map((row) => listOf(row.map((cell): Answers => ({ $: "Answers", ...cell })))),
  );
  return kernel.explained(list, fine);
}
