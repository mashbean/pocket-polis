import Base
import ./kernel.bend as K

# A group under the publication minimum cannot be reported.
law small_is_private:
  for k: Nat
  for n: Nat
  for below: {Nat.is_lt(n, k) == True{} : Bool}
  {K.reports(k, n) == False{} : Bool}

# Reaching the minimum is sufficient, including equality.
law large_is_public:
  for k: Nat
  for n: Nat
  for reached: {Nat.is_lt(n, k) == False{} : Bool}
  {K.reports(k, n) == True{} : Bool}

# A small group cannot supply a contrast, even as the sole representative.
law small_cannot_divide:
  for k: Nat
  for n: Nat
  for c: K.Cell
  for rep: Bool
  for b: K.Side
  for groups: Nat
  for below: {Nat.is_lt(n, k) == True{} : Bool}
  {K.distinguishes(groups, K.side(k, n, c, rep), b) == False{} : Bool}

# Even an old snapshot cannot name a small group in either slot.
law neither_slot_names_a_small_group:
  for k: Nat
  for n: Nat
  for other: Bool
  for below: {Nat.is_lt(n, k) == True{} : Bool}
  {Bool.or(K.names(K.reports(k, n), other), K.names(other, K.reports(k, n))) == False{} : Bool}

# An unidentified named theme is dropped; an ordinary title survives.
law names_need_a_public_label:
  for named: Bool
  {K.theme(named, False{}) == Bool.not(named) : Bool}

# Rotation cannot restore a suppressed nonrepresentative stance.
law suppression_survives_rotation:
  for stale: Bool
  {K.stance(False{}, stale, True{}, False{}) == False{} : Bool}

# Rotation cannot restore a tension citation missing an observation.
law suppression_beats_old_evidence:
  for stale: Bool
  for divided: Bool
  {K.retain(True{}, stale, False{}, divided) == False{} : Bool}

# New group labels need not reproduce the old gap when both cells remain public.
law rotation_keeps_visible_citations:
  {K.retain(True{}, True{}, True{}, False{}) == True{} : Bool}

# Below three fifths after smoothing vetoes agreement, regardless of the floor.
law weak_group_vetoes:
  for a: Nat
  for d: Nat
  for n: Nat
  for rest: List<K.Cell>
  for floor: Nat
  for weak: {Nat.is_ge(Nat.mul(5n, 1n+a), Nat.mul(3n, 2n+n)) == False{} : Bool}
  {K.consensus(K.Votes{a, d, n} <> rest, True{}, floor) == False{} : Bool}

# Exchanging agree and disagree leaves the decision unchanged for that vote.
law both_directions_have_the_same_bar:
  for a: Nat
  for d: Nat
  for n: Nat
  for floor: Nat
  {K.supports(K.Votes{a, d, n}, True{}, floor) == K.supports(K.Votes{d, a, n}, False{}, floor) : Bool}

# No earlier group can cancel a later veto, including an earlier hidden cell.
law veto_survives_prepend:
  for c: K.Cell
  for rest: List<K.Cell>
  for agree: Bool
  for floor: Nat
  for veto: {K.consensus(rest, agree, floor) == False{} : Bool}
  {K.consensus(c <> rest, agree, floor) == False{} : Bool}

# Without an independent floor a hidden cell is not evidence in either direction.
law hidden_is_not_support:
  for rest: List<K.Cell>
  for agree: Bool
  {K.consensus(K.Hidden{} <> rest, agree, 0n) == False{} : Bool}

# A certified 60 percent floor covers only the missing cell.
law certified_floor_covers_hidden:
  for rest: List<K.Cell>
  for agree: Bool
  {K.consensus(K.Hidden{} <> rest, agree, 60n) == K.consensus(rest, agree, 60n) : Bool}

# Two successes out of three give exactly three fifths after smoothing.
law sixty_counts:
  {K.consensus([K.Votes{2n, 1n, 3n}], True{}, 0n) == True{} : Bool}

# A withheld row cannot demote every statement in the ranking.
law empty_rows_do_not_rank:
  for rest: List<Maybe<K.Cell>>
  for floor: Maybe<K.Rate>
  for weakest: K.Rate
  for missing: Bool
  {K.strength(None{} <> rest, floor, weakest, missing) == K.strength(rest, floor, weakest, missing) : K.Rate}

# No observed contrast and no representative means no tension candidate.
law hidden_rows_give_no_contrast:
  {K.candidate(False{}, K.across([K.Hidden{}, K.Hidden{}])) == False{} : Bool}

# A public representative may enter the pool without authorizing any pair.
law nomination_is_not_a_contrast:
  {Bool.and(K.candidate(True{}, K.Rate{0n, 0n}), Bool.not(K.divides(K.Rate{0n, 0n}, 2n, True{}))) == True{} : Bool}

# A pair's evidence cannot depend on which group is named first.
law tension_is_symmetric:
  for n: Nat
  for a: K.Side
  for b: K.Side
  {K.distinguishes(n, a, b) == K.distinguishes(n, b, a) : Bool}

# Without observations even two groups and a representative are insufficient.
law unseen_never_divides:
  for a: Nat
  for n: Nat
  for rep: Bool
  {K.divides(K.Rate{a, 0n}, n, rep) == False{} : Bool}

# Below 35 points only a representative of one of exactly two groups suffices.
law narrow_needs_two_and_rep:
  for a: Nat
  for n: Nat
  for groups: Nat
  for rep: Bool
  for narrow: {Nat.is_ge(Nat.mul(100n, a), Nat.mul(35n, 1n+n)) == False{} : Bool}
  {K.divides(K.Rate{a, 1n+n}, groups, rep) == Bool.and(Nat.is_eq(groups, 2n), rep) : Bool}

# A 35-point or wider observed gap stands on its own for any group count.
law wide_needs_no_rep:
  for a: Nat
  for n: Nat
  for groups: Nat
  for rep: Bool
  for clear: {Nat.is_ge(Nat.mul(100n, a), Nat.mul(35n, 1n+n)) == True{} : Bool}
  {K.divides(K.Rate{a, 1n+n}, groups, rep) == True{} : Bool}

# The boundary belongs to the tension pool even without nomination.
law thirty_five_counts:
  {K.candidate(False{}, K.Rate{7n, 20n}) == True{} : Bool}

# The fallback cannot add a statement outside the conversation.
law unknown_is_not_cited:
  for n: Nat
  for a: K.Side
  for b: K.Side
  for sid: Nat
  for best: List<&2, K.Entry>
  {K.consider(False{}, n, a, b, sid, best) == best : List<&2, K.Entry>}

law taking_twice_is_taking_once:
  for +xs: List<&2, K.Entry>
  for +n: Nat
  {List.take(&2, K.Entry, List.take(&2, K.Entry, xs, n), n) == List.take(&2, K.Entry, xs, n) : List<&2, K.Entry>}

# A pair never cites more than four statements, however many divide it.
law a_pair_cites_at_most_four:
  for +known: Bool
  for +groups: Nat
  for +a: K.Side
  for +b: K.Side
  for +sid: Nat
  for +best: List<&2, K.Entry>
  for +fits: {List.take(&2, K.Entry, best, 4n) == best : List<&2, K.Entry>}
  {List.take(&2, K.Entry, K.consider(known, groups, a, b, sid, best), 4n) == K.consider(known, groups, a, b, sid, best) : List<&2, K.Entry>}

# Inserting a score adds precisely the statement supplied, even in a tie.
law insertion_conserves:
  for xs: List<&2, K.Entry>
  for +x: K.Entry
  for +smooth: Bool
  for +who: Maybe<&2, Nat>
  {K.count(K.insert(xs, x, smooth), who) == K.count(x <> xs, who) : Nat}

# Every SID has its original multiplicity; the total length is also unchanged.
law ranking_is_a_permutation:
  for xs: List<&2, K.Entry>
  for +who: Maybe<&2, Nat>
  {K.count(K.rank(xs), who) == K.count(xs, who) : Nat}

# More citations beat one strong citation, independent of the rates.
law evidence_count_comes_first:
  for x: K.Entry
  for y: K.Entry
  for z: K.Entry
  {K.better([x, y], [z]) == True{} : Bool}

# A mention is never grounded by an empty source set.
law no_sources_no_percentage:
  for value: Nat
  {K.fabricated(value, []) == True{} : Bool}

# Two points of rounding are allowed, three are not.
law rounding_boundary:
  {Bool.or(K.fabricated(100n, [2n]), Bool.not(K.fabricated(100n, [3n]))) == False{} : Bool}

# Even an exact source match cannot justify over one hundred percent.
law impossible_percentage:
  for offsets: List<Nat>
  {K.fabricated(101n, offsets) == True{} : Bool}

# An empty or oversized citation list cannot be salvaged by truncation.
law citation_bounds:
  for n: Nat
  {Bool.or(K.valid_count(0n, 0n, True{}), K.valid_count(5n, n, False{})) == False{} : Bool}

# Three clustered participants cannot trigger synthesis, however many votes.
law insufficient_people:
  for groups: Nat
  for statements: Nat
  {K.sufficient(3n, groups, statements) == False{} : Bool}
