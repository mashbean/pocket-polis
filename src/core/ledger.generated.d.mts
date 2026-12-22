import type { BendList } from "./host";

/** What is stored for one ledger. Days are counted from 0000-01-01, amounts in millionths of a neuron. */
export type Row =
  | { readonly $: "Absent" }
  | { readonly $: "Broken" }
  | { readonly $: "Held"; readonly day: number; readonly reserved: number };

export type Grant = { readonly $: "Refused" } | { readonly $: "Granted"; readonly reserved: number };

/** Neurons per million tokens, and whole neurons per call. */
export interface Rate {
  readonly $: "Tier";
  readonly input: number;
  readonly output: number;
  readonly fee: number;
}

export type Price = { readonly $: "Priced"; readonly micro: number } | { readonly $: "Beyond" };

export type Plan =
  | { readonly $: "Unfit" }
  | { readonly $: "Bare" }
  | { readonly $: "Texts"; readonly each: number };

/** Runtime interface of core/ledger/kernel.bend. Every number is a whole number from zero up. */
declare const kernel: {
  readonly spend: (held: number, ceiling: number, ask: number) => Grant;
  readonly left: (ceiling: number, held: number) => number;
  readonly reserve: (row: Row, today: number, ceiling: number, ask: number) => Grant;
  readonly tokens: (parts: BendList<number>, overhead: number) => number;
  readonly cost: (rate: Rate, input: number, output: number) => Price;
  readonly plan: (count: number, bare: number, headers: number, cap: number) => Plan;
};
export default kernel;
