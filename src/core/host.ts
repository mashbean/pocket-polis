/** Values in the shape that Bend's JavaScript output takes and returns. */
export type BendList<T> =
  | { readonly $: "Nil" }
  | { readonly $: "Con"; readonly head: T; readonly tail: BendList<T> };

export type BendMaybe<T> = { readonly $: "None" } | { readonly $: "Some"; readonly value: T };

/** The UTF-16 code units of a text. A Bend String holds code points, which would hash differently. */
export function codeUnits(text: string): BendList<number> {
  let list: BendList<number> = { $: "Nil" };
  for (let i = text.length - 1; i >= 0; i--) {
    list = { $: "Con", head: text.charCodeAt(i), tail: list };
  }
  return list;
}

/** The largest number that a compiled Bend Nat holds. */
export const MAX_NAT = 2 ** 48 - 1;

/** A whole number for a kernel: rounded down, kept from 0 to max, and 0 for what is not a number. */
export function nat(value: number, max = MAX_NAT): number {
  return Math.max(0, Math.min(max, Math.floor(value))) || 0;
}

export function listOf<T>(items: ArrayLike<T>): BendList<T> {
  let list: BendList<T> = { $: "Nil" };
  for (let i = items.length - 1; i >= 0; i--) {
    list = { $: "Con", head: items[i]!, tail: list };
  }
  return list;
}

export function itemsOf<T>(list: BendList<T>): T[] {
  const items: T[] = [];
  for (let at = list; at.$ === "Con"; at = at.tail) items.push(at.head);
  return items;
}
