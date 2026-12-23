import type { BendList } from "./host";

/** Runtime interface of core/random/kernel.bend. */
declare const kernel: {
  readonly hash: (units: BendList<number>) => number;
  readonly step: (state: number) => { readonly $: "Drawn"; readonly state: number; readonly value: number };
};
export default kernel;
