import type { BendList, BendMaybe } from "./host";

export type Ballot = { readonly $: "Agree" } | { readonly $: "Disagree" } | { readonly $: "Pass" };

export interface Tally {
  readonly $: "Votes";
  readonly agrees: number;
  readonly disagrees: number;
  readonly passes: number;
}

/** One group's part in one statement. */
export interface Cell {
  readonly $: "Cell";
  readonly size: number;
  readonly listed: boolean;
  readonly seen: number;
}

/** A tension stance: counts over the clustered people, the statement's public total, and all clustered viewers. */
export interface Stance {
  readonly $: "Stance";
  readonly seen: number;
  readonly support: number;
  readonly newly: number;
  readonly total: BendMaybe<number>;
  readonly part: number;
}

export type Tensions =
  | { readonly $: "Withheld" }
  | { readonly $: "Whole" }
  | { readonly $: "Trimmed"; readonly covered: number; readonly apart: boolean };

export type Source = { readonly $: "Clustered" } | { readonly $: "Totals" };

/** Runtime interface of core/privacy/kernel.bend. Numbers are whole, from 0 to 2^48-1. */
declare const kernel: {
  readonly count: (ballots: BendList<Ballot>, counted: Tally) => Tally;
  readonly seen: (tally: Tally) => number;
  readonly passes: (seen: number, agrees: number, disagrees: number) => number;
  readonly coverage_floor: (people: number) => number;
  readonly minimum: () => 3;
  readonly reaches: (k: number, n: number) => boolean;
  readonly reports: (k: number, cell: Cell) => boolean;
  readonly shown: (k: number, cells: BendList<Cell>) => BendList<number>;
  readonly sum: (ns: BendList<number>) => number;
  readonly publishable: (k: number, total: number, cells: BendList<Cell>) => boolean;
  readonly clustered: (cells: BendList<Cell>) => number;
  readonly settled: (k: number, total: BendMaybe<number>, part: number) => boolean;
  readonly suppresses: (k: number, cells: BendList<Cell>) => boolean;
  readonly survives: (suppressed: boolean, published: boolean) => boolean;
  readonly source: (k: number, total: BendMaybe<number>, part: number) => Source;
  readonly keeps_floor: (k: number, people: number, reporting: number, published: boolean) => boolean;
  readonly reporting: (k: number, cells: BendList<Cell>) => number;
  readonly corroborated: (k: number, cells: BendList<Cell>) => boolean;
  readonly tensions: (k: number, people: number, participants: number, stances: BendList<Stance>) => Tensions;
  readonly admitted: (places: BendList<number>, mine: number, room: number) => boolean;
};
export default kernel;
