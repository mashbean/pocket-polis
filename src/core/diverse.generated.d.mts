import type { BendList, BendMaybe } from "./host";

/** top / bottom. A bottom of 0 with a top above 0 is a share nothing reaches. */
export interface Share {
  readonly $: "Share";
  readonly top: number;
  readonly bottom: number;
}

export interface Column {
  readonly $: "Column";
  readonly col: number;
  readonly sid: number;
  readonly allowed: boolean;
  readonly agrees: number;
  readonly disagrees: number;
  readonly seen: number;
}

export interface Rule {
  readonly $: "Rule";
  readonly crowd: number;
  readonly share: Share;
  readonly most: number;
  readonly least: number;
}

export interface Stance {
  readonly $: "Stance";
  readonly of: Column;
  readonly agree: boolean;
}

/** A stance with its supporters: 32 participants to a word, participant 0 in the lowest bit of the first word. */
export interface Entry {
  readonly $: "Entry";
  readonly stance: Stance;
  readonly bits: BendList<number>;
}

/** A stance in the pool, with the numbers of the stances it overlaps. */
export interface Cand {
  readonly $: "Cand";
  readonly id: number;
  readonly stance: Stance;
  readonly bits: BendList<number>;
  readonly near: BendList<number>;
  readonly barred: boolean;
}

export interface Pick {
  readonly $: "Pick";
  readonly cand: Cand;
  readonly fresh: number;
}

export interface Outcome {
  readonly $: "Outcome";
  readonly slots: number;
  readonly picks: BendList<Pick>;
  readonly covered: number;
  readonly closest: BendMaybe<{ readonly $: "Gap"; readonly inter: number; readonly union: number }>;
}

/** Runtime interface of core/diverse/kernel.bend. */
declare const kernel: {
  readonly floor: (crowd: number) => number;
  readonly support: (stance: Stance) => number;
  readonly shortlist: (rule: Rule, columns: BendList<Column>) => BendList<Stance>;
  readonly select: (crowd: number, target: number, overlap: Share, entries: BendList<Entry>) => Outcome;
};
export default kernel;
