# Consensus grouping verification

The grouping policy follows civic-talk-hono's principle that weak structure
must not be presented as distinct factions. Pocket Polis retains its PCA and
multi-group selection, with two checks:

- A candidate needs a population-weighted silhouette of at least 0.5 and at
  least two participants in each group. Smoothing only considers these candidates.
- The selected grouping must explain at least two thirds of the variance in
  the original centered vote matrix. Projection alone can turn small, scattered
  differences into apparently perfect factions.

When either check fails, all eligible participants remain in group A. The
report shows its existing cloud, label and population legend for that group,
and explains that one group does not imply unanimous agreement.

## Automated checks

Run `npm run check` for type checking, the complete Vitest suite and the Worker
bundle check. No deployment is needed.

`test/consensus-grouping.test.ts` adds nine cases: continuous clouds with 24
and 120 participants and a previous two-group result; mostly agreeing ballots
with scattered passes at 12 and 120 participants; identical agree, pass and
disagree ballots; one outlier; and three genuinely distinct groups.
The existing math suite also verifies polarized ballots and shared consensus.

Before the fix, all four continuous-cloud / scattered-pass cases failed
because the result had three or five groups instead of one.
After the fix, all 169 tests passed, as did type checking and Worker bundling.

Math cache schema 3 forces existing conversations to recompute even when
no new votes arrive. The existing cache regression now covers both missing
versions and structurally valid schema-2 results. Reverting the production
version makes the schema-2 case return old statistics and fail.

## Local Worker and report

Run `npm run dev -- --local --port 8787 --persist-to <temporary-directory>`.
Create a conversation by posting a title and ten `seedStatements` to
`/api/conversations`. Use twelve distinct UUID participant IDs and submit
all ten votes per participant to `/api/conversations/:id/votes`.

- For participant index `i`, pass on statement `i % 10 + 1` and agree on
  the other nine. A subsequent GET of `/api/conversations/:id/results`
  returned HTTP 200, `k: 1`, one group of size 12 and twelve group-0 points.
- In a second conversation, six participants agree on statements 1–5 and
  disagree on 6–10, and six vote oppositely. Results returned HTTP 200,
  `k: 2`, and group sizes `[6, 6]`.

The actual `/r/:id` report was opened in Chrome. At 1440px and 390px,
in light and dark mode, the first scenario showed the group-A cloud,
`A` / `12` label, twelve participant dots and population legend without
horizontal overflow. The second scenario retained both group labels and
their comparative statements. No AI output is needed to verify the map;
local Workers AI is unavailable.

Captured logs, HTTP responses and browser screenshots are retained in
`~/.omo/evidence/pocket-polis-consensus-20261129/` under the `first-` prefix.
These are local execution evidence, not files required by the application.
