import Base
import ./kernel.bend as K

# The host runs k-means and measures the silhouettes. These laws concern what
# follows from its numbers. How good its groups are is not covered.

# ---- How many groups to try.

# Fewer than four people stay together, wherever they stand.
law a_few_people_stay_together:
  for people: Nat
  for spots: Nat
  for few: {Nat.is_le(4n, people) == False{} : Bool}
  {K.divisible(people, spots) == False{} : Bool}

# So does everybody on one spot.
law one_spot_stays_together:
  for people: Nat
  {K.divisible(people, 1n) == False{} : Bool}

def two_to_five(ks: List<&2, Nat>) -> Bool:
  match ks:
    case Nil{}:
      True{}
    case Con{+k, rest}:
      Nat.is_le(2n, k) && (Nat.is_le(k, 5n) && two_to_five(rest))

law never_more_than_five_groups:
  for +spots: Nat
  for +points: Nat
  {two_to_five(K.attempts(spots, points)) == True{} : Bool}

# ---- Which splits count.

# Below half of the best silhouette a split does not count, however many
# people its groups have.
law a_weak_split_never_counts:
  for one: Nat
  for k: Nat
  for score: Nat
  for dots: List<&2, K.Dot>
  for weak: {K.clear(one, score) == False{} : Bool}
  {K.holds(K.Split{k, score, dots}, one) == False{} : Bool}

def lonely(dots: List<&2, K.Dot>, g: Nat) -> Bool:
  Bool.not(Nat.is_le(2n, K.headcount(dots, g)))

# The number of groups when so many others follow group g.
def followed(others: Nat, g: Nat) -> Nat:
  match others:
    case 0n:
      1n+g
    case 1n+p:
      1n+followed(p, g)

# One group without two people is enough, wherever it stands among the others.
law one_short_group_spoils_the_rest:
  for +others: Nat
  for +g: Nat
  for +dots: List<&2, K.Dot>
  for lone: {lonely(dots, g) == True{} : Bool}
  {K.peopled(followed(others, g), dots) == False{} : Bool}

# A lone person is no group, and an empty group is none either. One of them
# refuses the split, however well it scores.
law a_lone_person_is_no_group:
  for one: Nat
  for score: Nat
  for +dots: List<&2, K.Dot>
  for +g: Nat
  for +others: Nat
  for lone: {lonely(dots, g) == True{} : Bool}
  {K.holds(K.Split{followed(others, g), score, dots}, one) == False{} : Bool}

# Nothing else is asked of a split.
law a_clear_split_counts:
  for one: Nat
  for k: Nat
  for score: Nat
  for dots: List<&2, K.Dot>
  for clear: {K.clear(one, score) == True{} : Bool}
  for full: {K.peopled(k, dots) == True{} : Bool}
  {K.holds(K.Split{k, score, dots}, one) == True{} : Bool}

# ---- Which one is shown.

def refused(splits: List<&2, K.Split>, +one: Nat) -> Bool:
  match splits:
    case Nil{}:
      True{}
    case Con{s, rest}:
      Bool.not(K.holds(s, one)) && refused(rest, one)

# When no split counts, everybody stays in one group, whatever the map showed
# before.
law no_split_means_one_group:
  for +splits: List<&2, K.Split>
  for +one: Nat
  for prior: Maybe<&2, Nat>
  for none: {refused(splits, one) == True{} : Bool}
  {K.settle(splits, one, prior) == K.United{} : K.Verdict}

def counted(splits: List<&2, K.Split>, +one: Nat, +k: Nat) -> Bool:
  match splits:
    case Nil{}:
      False{}
    case Con{+s, rest}:
      (K.holds(s, one) && Nat.is_eq(K.number(K.scored(s)), k)) || counted(rest, one, k)

def listed(xs: List<&2, K.Score>, +k: Nat) -> Bool:
  match xs:
    case Nil{}:
      False{}
    case Con{s, rest}:
      Nat.is_eq(K.number(s), k) || listed(rest, k)

# The splits that go on are the ones that count.
law what_stands_was_counted:
  for +splits: List<&2, K.Split>
  for +one: Nat
  for +k: Nat
  {listed(K.standing(splits, one), k) == counted(splits, one, k) : Bool}

law the_best_is_one_of_them:
  for +rest: List<&2, K.Score>
  for +s: K.Score
  {listed(s <> rest, K.number(K.leader(rest, s))) == True{} : Bool}

def some(m: Maybe<&2, Nat>) -> Bool:
  match m:
    case None{}:
      False{}
    case Some{x}:
      True{}

# The previous number of groups has a score only if it is still among them.
law only_a_listed_number_has_a_score:
  for +xs: List<&2, K.Score>
  for +k: Nat
  {some(K.score_of(xs, k)) == listed(xs, k) : Bool}

law smoothing_picks_one_of_them:
  for +one: Nat
  for +best: K.Score
  for +k: Nat
  for +m: Maybe<&2, Nat>
  for +xs: List<&2, K.Score>
  for first: {listed(xs, K.number(best)) == True{} : Bool}
  for known: {some(m) == listed(xs, k) : Bool}
  {listed(xs, K.smooth(one, best, k, m)) == True{} : Bool}

def within(v: K.Verdict, xs: List<&2, K.Score>) -> Bool:
  match v:
    case K.United{}:
      True{}
    case K.Divided{+k}:
      listed(xs, k)

law the_choice_is_one_of_them:
  for +xs: List<&2, K.Score>
  for +one: Nat
  for +prior: Maybe<&2, Nat>
  {within(K.choose(xs, one, prior), xs) == True{} : Bool}

def shown(v: K.Verdict, splits: List<&2, K.Split>, one: Nat) -> Bool:
  match v:
    case K.United{}:
      True{}
    case K.Divided{k}:
      counted(splits, one, k)

# Only a split that counts is ever shown. History cannot bring back a refused one.
law only_a_split_that_counts_is_shown:
  for +splits: List<&2, K.Split>
  for +one: Nat
  for +prior: Maybe<&2, Nat>
  {shown(K.settle(splits, one, prior), splits, one) == True{} : Bool}

def points(s: K.Score) -> Nat:
  match s:
    case K.Score{k, x}:
      x

def at_most(xs: List<&2, K.Score>, +x: Nat) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case Con{s, rest}:
      Nat.is_le(points(s), x) && at_most(rest, x)

# Without history the best score wins.
law the_best_score_wins:
  for +rest: List<&2, K.Score>
  for +first: K.Score
  {at_most(first <> rest, points(K.leader(rest, first))) == True{} : Bool}

# A gain within the margin keeps the previous number of groups.
law a_small_gain_changes_nothing:
  for one: Nat
  for b: Nat
  for y: Nat
  for k: Nat
  for x: Nat
  for small: {K.steady(one, y, x) == True{} : Bool}
  {K.smooth(one, K.Score{b, y}, k, Some{x}) == k : Nat}

# A gain beyond it does not.
law a_clear_gain_wins:
  for one: Nat
  for b: Nat
  for y: Nat
  for k: Nat
  for x: Nat
  for large: {K.steady(one, y, x) == False{} : Bool}
  {K.smooth(one, K.Score{b, y}, k, Some{x}) == b : Nat}

# ---- Whether the votes bear it out.

# Exactly two thirds suffice.
law exactly_two_thirds_suffice:
  for g: Nat
  for +a: Nat
  for exact: {Nat.mul(3n, g) == Nat.mul(2n, 1n+a) : Nat}
  {K.enough(K.Shares{g, 1n+a}) == True{} : Bool}

# Less does not.
law less_does_not_suffice:
  for g: Nat
  for +a: Nat
  for less: {Nat.is_le(Nat.mul(2n, a), Nat.mul(3n, g)) == False{} : Bool}
  {K.enough(K.Shares{g, a}) == False{} : Bool}

type Head is Data:
  Head{people: Nat, seen: Nat}

def agreed(row: List<&2, Head>) -> List<&2, K.Answers>:
  match row:
    case Nil{}:
      []
    case Con{Head{p, +n}, rest}:
      K.Answers{p, n, 0n, n} <> agreed(rest)

def all_agreed(rows: List<&2, List<&2, Head>>) -> List<&2, List<&2, K.Answers>>:
  match rows:
    case Nil{}:
      []
    case Con{row, rest}:
      agreed(row) <> all_agreed(rest)

def heads(row: List<&2, Head>) -> Nat:
  match row:
    case Nil{}:
      0n
    case Con{Head{p, n}, rest}:
      Nat.add(p, heads(rest))

def voices(row: List<&2, Head>) -> Nat:
  match row:
    case Nil{}:
      0n
    case Con{Head{p, n}, rest}:
      Nat.add(n, voices(rest))

law groups_that_agree_add_up_to_agreement:
  for +row: List<&2, Head>
  {K.everybody(agreed(row)) == K.Answers{heads(row), voices(row), 0n, voices(row)} : K.Answers}

law agreement_has_no_differences:
  for +p: Nat
  for +n: Nat
  for +fine: Nat
  {K.spread(K.Answers{p, n, 0n, n}, fine) == 0n : Nat}

# However much the groups explain, nothing is not enough.
law agreement_never_suffices:
  for +rows: List<&2, List<&2, Head>>
  for +fine: Nat
  for +g: Nat
  {K.enough(K.shares(all_agreed(rows), fine, K.Shares{g, 0n})) == False{} : Bool}

# Where everybody agrees on everything, no division is ever shown.
law unanimous_votes_are_one_group:
  for +rows: List<&2, List<&2, Head>>
  for +fine: Nat
  {K.explained(all_agreed(rows), fine) == False{} : Bool}

# A group that answered like everybody explains nothing.
law a_group_like_everybody_explains_nothing:
  for +t: K.Answers
  {K.lean(t, t) == 0n : Nat}

def flipped(c: K.Answers) -> K.Answers:
  match c:
    case K.Answers{p, a, d, n}:
      K.Answers{p, d, a, n}

def flipped_row(row: List<&2, K.Answers>) -> List<&2, K.Answers>:
  match row:
    case Nil{}:
      []
    case Con{c, rest}:
      flipped(c) <> flipped_row(rest)

def flipped_rows(rows: List<&2, List<&2, K.Answers>>) -> List<&2, List<&2, K.Answers>>:
  match rows:
    case Nil{}:
      []
    case Con{row, rest}:
      flipped_row(row) <> flipped_rows(rest)

# Exchanging the two directions changes no step of the count.
law a_total_turns_round_with_its_groups:
  for +row: List<&2, K.Answers>
  {K.everybody(flipped_row(row)) == flipped(K.everybody(row)) : K.Answers}

law a_group_stands_as_far_apart:
  for c: K.Answers
  for t: K.Answers
  for +fine: Nat
  {K.apart(flipped(c), flipped(t), fine) == K.apart(c, t, fine) : Nat}

law the_groups_stand_as_far_apart:
  for +row: List<&2, K.Answers>
  for +t: K.Answers
  for +fine: Nat
  {K.between(flipped_row(row), flipped(t), fine) == K.between(row, t, fine) : Nat}

law the_differences_stay:
  for t: K.Answers
  for +fine: Nat
  {K.spread(flipped(t), fine) == K.spread(t, fine) : Nat}

law a_statement_counts_the_same:
  for +row: List<&2, K.Answers>
  for +fine: Nat
  for acc: K.Shares
  {K.statement(flipped_row(row), fine, acc) == K.statement(row, fine, acc) : K.Shares}

law the_sums_stay:
  for +rows: List<&2, List<&2, K.Answers>>
  for +fine: Nat
  for +acc: K.Shares
  {K.shares(flipped_rows(rows), fine, acc) == K.shares(rows, fine, acc) : K.Shares}

# Agreeing and disagreeing weigh the same.
law both_directions_weigh_the_same:
  for +rows: List<&2, List<&2, K.Answers>>
  for +fine: Nat
  {K.explained(flipped_rows(rows), fine) == K.explained(rows, fine) : Bool}

# Rounding favours the groups. What they explain is never understated.
law a_share_is_never_too_small:
  for +a: Nat
  for +p: Nat
  {Nat.is_le(a, Nat.mul(K.share(a, 1n+p), 1n+p)) == True{} : Bool}

# All differences together are never overstated.
law the_whole_is_never_too_large:
  for +people: Nat
  for +x: Nat
  for +y: Nat
  for +m: Nat
  for +fine: Nat
  {Nat.is_le(Nat.mul(K.spread(K.Answers{people, x, y, m}, fine), m), Nat.mul(Nat.sub(Nat.mul(Nat.add(x, y), m), K.square(K.distance(x, y))), K.square(fine))) == True{} : Bool}

# Statements can be read in parts. None is left out at a seam.
law statements_can_be_read_in_parts:
  for +xs: List<&2, List<&2, K.Answers>>
  for +ys: List<&2, List<&2, K.Answers>>
  for +fine: Nat
  for +acc: K.Shares
  {K.shares(List.append(&2, List<&2, K.Answers>, xs, ys), fine, acc) == K.shares(ys, fine, K.shares(xs, fine, acc)) : K.Shares}
