# Verified core

Seven parts of the Worker are written in [Bend](https://github.com/bendlang/bend) and proved there. The Worker runs the JavaScript that Bend emits. TypeScript keeps the rest: SQL, HTTP, AI calls, prompts, and the measuring behind the map. It reads the facts, asks a kernel, and carries out the answer.

| Kernel | Decides | Laws |
|---|---|---:|
| `random` | the hash of a seed, the seeded generator | 4 |
| `text` | CSV quoting, spreadsheet formulas, published times, the calendar | 45 |
| `groups` | whether the map has groups, and how many | 34 |
| `privacy` | which counts may be published, vote tallies, consensus evidence, who makes a short list | 54 |
| `evidence` | what the written report may cite, name and rank | 33 |
| `diverse` | the lines of tension (DiverseBJR) | 54 |
| `ledger` | neuron prices, the daily ceiling, prompt sizes | 26 |

## Files

```
core/<name>/kernel.bend              the functions the Worker calls, and only those
core/<name>/LAWS.bend                what holds for every input; start reading here
core/<name>/PROOF.bend               the proofs
core/core.lock.json                  hashes of all of the above and of the emitted code
src/core/<name>.generated.mjs        emitted by Bend, never edited
src/core/<name>.generated.d.mts      types of the functions the Worker calls, written by hand
src/core/<name>.ts                   turns numbers, lists and answers into the kernel's form, where that takes more than a line
src/core/host.ts                     the conversions that all of them share
```

## Changing a kernel

```bash
npm run core:build     # prove every kernel, emit the JavaScript, write the lock
npm run core:check     # prove again and compare with the committed files
npm test               # a contract test refuses a stale module or a wrong declaration
```

Both need Bend 2.0.41 on the `PATH`. Everybody else needs nothing new: `npm run check` and a deployment use only the committed files.

The same kernels can be proved a second time in [Rattle](https://github.com/anthropics/rattle), from a translation by [bend2rattle](https://github.com/audreyt/bend2rattle):

```bash
export BEND2RATTLE_ROOT=/path/to/bend2rattle      # baa6f3f or later
node scripts/core.mjs roundtrip /tmp/crates       # one Rattle crate per kernel, laws included
```

The roundtrip turns every crate back into Bend, where a proof shows for every input that its functions and laws mean the same as the kernel's. That concerns the specifications in the crate. Rattle then proves that the Rust code meets them, and proves the laws again. It finds the proofs by itself and uses no axioms. Rattle runs on x86-64 Linux only.

## What the laws do not cover

- **Bend's JavaScript.** The laws hold for the kernel. That the emitted code does the same is tested against the TypeScript it replaced, not proved.
- **The adapters.** Reading a row, rounding a fraction and picking the right statement happen in TypeScript.
- **The measuring.** PCA, k-means, silhouettes and the bridging scores stay in TypeScript. `groups` decides from their numbers, so a poor k-means still gives poor groups.
- **The last digits of two thirds.** `groups` checks in whole numbers whether the groups explain two thirds of all differences. It rounds in their favour: a share of exactly two thirds always counts, and one that misses by no more than the rounding may count too.

## Traps

- A `match` in the emitted code has no error branch. A constructor that the kernel does not know falls through to the last case, so a half-done rename changes an answer without a crash. The contract test on the declarations exists for this.
- Pass text that people wrote as an argument of its own, never inside a constructor. A lone surrogate inside a record cuts the text short.
- A function that only a law mentions belongs in `LAWS.bend`. The Worker ships the kernel.
- Rattle sees the laws, not the lemmas in `PROOF.bend`. A law that needs an induction over a helper needs that step as a law of its own.
- Bend cannot compare very large constants, and the roundtrip stops at one. Pass such a number in from the adapter.
- A compiled `Nat` stops at 2^48 - 1. `nat()` in `src/core/host.ts` keeps numbers inside.
