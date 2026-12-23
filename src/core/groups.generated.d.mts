import type { BendList, BendMaybe } from "./host";

/** A point on the map: one person or a cluster of them. */
export interface Dot {
  readonly $: "Dot";
  readonly group: number;
  readonly people: number;
}

export interface Split {
  readonly $: "Split";
  readonly k: number;
  readonly score: number;
  readonly dots: BendList<Dot>;
}

export interface Score {
  readonly $: "Score";
  readonly k: number;
  readonly score: number;
}

export type Verdict = { readonly $: "United" } | { readonly $: "Divided"; readonly k: number };

/** How a group answered one statement. */
export interface Answers {
  readonly $: "Answers";
  readonly people: number;
  readonly agrees: number;
  readonly disagrees: number;
  readonly seen: number;
}

/** Runtime interface of core/groups/kernel.bend. Every number is a whole number from zero up. */
declare const kernel: {
  readonly divisible: (people: number, spots: number) => boolean;
  readonly attempts: (spots: number, points: number) => BendList<number>;
  readonly margin: () => number;
  readonly select: (first: Score, rest: BendList<Score>, one: number, prior: BendMaybe<number>) => number;
  readonly settle: (splits: BendList<Split>, one: number, prior: BendMaybe<number>) => Verdict;
  readonly explained: (rows: BendList<BendList<Answers>>, fine: number) => boolean;
};
export default kernel;
