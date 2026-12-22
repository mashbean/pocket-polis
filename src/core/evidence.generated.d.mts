import type { BendList, BendMaybe } from "./host";

export type Cell =
  | { readonly $: "Hidden" }
  | { readonly $: "Votes"; readonly agrees: number; readonly disagrees: number; readonly seen: number };
export type Rate = { readonly $: "Rate"; readonly votes: number; readonly total: number };
export type Side = { readonly $: "Side"; readonly rate: Rate; readonly rep: boolean };
export type Entry = { readonly $: "Item"; readonly sid: number; readonly score: Rate };
type Entries = BendList<Entry>;
type Cells = BendList<Cell>;
type Digits = BendList<number>;
type Total = { readonly $: "Total"; readonly num: Digits; readonly den: Digits };
type Limits = {
  readonly $: "Limits";
  readonly points: number;
  readonly tensions: number;
  readonly fallback: number;
  readonly examples: number;
};
type Topics = { readonly $: "Topics"; readonly low: number; readonly high: number };

declare const kernel: {
  readonly reports: (k: number, size: number) => boolean;
  readonly names: (a: boolean, b: boolean) => boolean;
  readonly theme: (named: boolean, isPublic: boolean) => boolean;
  readonly rotated: (current: boolean, revision: boolean, same: boolean) => boolean;
  readonly stance: (rep: boolean, stale: boolean, known: boolean, listed: boolean) => boolean;
  readonly agreement: (cell: Cell) => Rate;
  readonly observed: (rate: Rate) => boolean;
  readonly gap: (a: Rate, b: Rate) => Rate;
  readonly points: () => 35;
  readonly side: (k: number, size: number, cell: Cell, rep: boolean) => Side;
  readonly distinguishes: (groups: number, a: Side, b: Side) => boolean;
  readonly retain: (known: boolean, stale: boolean, both: boolean, divided: boolean) => boolean;
  readonly multiple: (groups: number) => boolean;
  readonly consensus: (cells: Cells, agree: boolean, floor: number) => boolean;
  readonly across: (cells: Cells) => Rate;
  readonly candidate: (rep: boolean, rate: Rate) => boolean;
  readonly strength: (cells: BendList<BendMaybe<Cell>>, floor: BendMaybe<Rate>, weakest: Rate, absent: boolean) => Rate;
  readonly citations: () => number;
  readonly total: (xs: Entries) => Total;
  readonly count: (xs: Entries, who: BendMaybe<number>) => number;
  readonly better: (next: Entries, best: Entries) => boolean;
  readonly first: (smooth: boolean, x: Entry, y: Entry) => boolean;
  readonly rank: (xs: Entries) => Entries;
  readonly consider: (known: boolean, groups: number, a: Side, b: Side, sid: number, best: Entries) => Entries;
  readonly prompt_first: (left: Rate, right: Rate, ar: boolean, br: boolean, x: number, y: number, tie: boolean) => boolean;
  readonly fabricated: (value: number, offsets: BendList<number>) => boolean;
  readonly participants: () => number;
  readonly sufficient: (people: number, groups: number, statements: number) => boolean;
  readonly chinese: (counted: number) => boolean;
  readonly topics: (n: number) => Topics;
  readonly limits: () => Limits;
  readonly valid_count: (raw: number, valid: number, overview: boolean) => boolean;
  readonly inline_sid: (source: boolean, allowed: boolean) => boolean;
};
export default kernel;
