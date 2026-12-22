export type Moderation = { readonly $: "Approved" } | { readonly $: "Rejected" } | { readonly $: "Unmoderated" };

/**
 * Runtime interface of core/text/kernel.bend. A number is a Nat: whole, from 0 to 2^48 - 1.
 * A text is made well formed on the way in, so a lone surrogate arrives as U+FFFD.
 */
declare const kernel: {
  readonly quote: (text: string) => string;
  readonly field: (text: string) => string;
  readonly neutral: (shown: string, bare: string, folded: string) => string;
  readonly moderation: (status: string) => Moderation;
  readonly datetime: (ms: number) => string;
  readonly comment_line: (
    at: number,
    id: string,
    author: string,
    agrees: string,
    disagrees: string,
    moderated: string,
    body: string,
  ) => string;
  readonly statement_line: (id: string, seed: boolean, author: number, body: string) => string;
};
export default kernel;
