import Base
import ./kernel.bend as K

# Words the laws use. The Worker never calls these.

def sum(xs: List<&2, Nat>) -> Nat:
  match xs:
    case Nil{}:
      0n
    case Con{x, rest}:
      Nat.add(x, sum(rest))

# Every entry is q or q + 1.
def level(xs: List<&2, Nat>, +q: Nat) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case Con{+x, rest}:
      Bool.and(Bool.and(Nat.is_ge(x, q), Nat.is_le(x, 1n+q)), level(rest, q))

# A listed stance stands on a contested statement and has the support asked for.
def sound(+r: K.Rule, +s: K.Stance) -> Bool:
  match s:
    case K.Stance{c, agree}:
      Bool.and(K.contested(r, c), Nat.is_ge(K.support(s), K.least(r)))

def all_sound(xs: List<&2, K.Stance>, +r: K.Rule) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case Con{s, rest}:
      Bool.and(sound(r, s), all_sound(rest, r))

# The score of whoever was chosen reaches the need. Choosing nobody is allowed.
def filled(need: Nat, got: Maybe<&2, K.Rated>) -> Bool:
  match got:
    case None{}:
      True{}
    case Some{x}:
      Nat.is_ge(K.score(x), need)

def count(ps: List<&2, K.Pick>) -> Nat:
  match ps:
    case Nil{}:
      0n
    case Con{p, rest}:
      1n+count(rest)

def counted(o: K.Outcome) -> Nat:
  match o:
    case K.Outcome{slots, picks, covered, closest}:
      covered

# How often a list names a candidate.
def times(xs: List<&2, Nat>, +i: Nat) -> Nat:
  match xs:
    case Nil{}:
      0n
    case Con{x, rest}:
      Nat.add(K.hit(Nat.is_eq(x, i)), times(rest, i))

def names(ps: List<&2, K.Pick>) -> List<&2, Nat>:
  match ps:
    case Nil{}:
      []
    case Con{p, rest}:
      K.id(K.chosen(p)) <> names(rest)

def all_contested(cs: List<&2, K.Column>, +r: K.Rule) -> Bool:
  match cs:
    case Nil{}:
      True{}
    case Con{c, rest}:
      Bool.and(K.contested(r, c), all_contested(rest, r))

def ready(xs: List<&2, K.Column>, +r: K.Rule) -> Bool:
  all_contested(xs, r)

# ---- Budgets. Each slot speaks for a share of the participants.

# Dealing gives q to every slot and one more to the first few.
law every_slot_is_dealt_a_budget:
  for +k: Nat
  for +extra: Nat
  for +q: Nat
  {List.length(&2, Nat, K.deal(k, extra, q)) == k : Nat}

law every_budget_dealt_is_level:
  for +k: Nat
  for +extra: Nat
  for +q: Nat
  {level(K.deal(k, extra, q), q) == True{} : Bool}

law the_budgets_dealt_add_up:
  for +k: Nat
  for +extra: Nat
  for +q: Nat
  {sum(K.deal(k, extra, q)) == Nat.add(Nat.mul(k, q), Nat.min(k, extra)) : Nat}

law dividing_loses_nobody:
  for +n: Nat
  for +k: Nat
  {Nat.add(Nat.mul(1n+k, Nat.div(n, 1n+k)), Nat.min(1n+k, Nat.mod(n, 1n+k))) == n : Nat}

# With one slot or more, the budgets add up to the number of participants: nobody is
# left without a slot and nobody is counted in two.
law budgets_add_up_to_the_participants:
  for +n: Nat
  for +k: Nat
  {sum(K.budgets(n, 1n+k)) == n : Nat}

# No slot is asked to speak for more than one participant more than another. Every
# budget is the whole part of participants / slots, or that plus one.
law budgets_differ_by_at_most_one:
  for +n: Nat
  for +k: Nat
  {level(K.budgets(n, k), Nat.div(n, k)) == True{} : Bool}

law there_is_one_budget_for_each_slot:
  for +n: Nat
  for +k: Nat
  {List.length(&2, Nat, K.budgets(n, k)) == k : Nat}

# ---- The shortlist. Which stances may be chosen at all.

# The shortlist grows one contested statement at a time.
law an_empty_list_is_ready:
  for +r: K.Rule
  {ready([], r) == True{} : Bool}

law a_contested_statement_keeps_the_list_ready:
  for +ys: List<&2, K.Column>
  for +x: K.Column
  for +r: K.Rule
  for +hx: {K.contested(r, x) == True{} : Bool}
  for +h: {ready(ys, r) == True{} : Bool}
  {ready(K.insert(ys, x), r) == True{} : Bool}

law cutting_the_list_keeps_it_ready:
  for +n: Nat
  for +xs: List<&2, K.Column>
  for +r: K.Rule
  for +h: {ready(xs, r) == True{} : Bool}
  {ready(K.first(n, xs), r) == True{} : Bool}

law reading_the_table_keeps_the_list_ready:
  for +cols: List<&2, K.Column>
  for +r: K.Rule
  for +best: List<&2, K.Column>
  for +h: {ready(best, r) == True{} : Bool}
  {ready(K.scan(cols, r, best), r) == True{} : Bool}

law both_sides_of_a_ready_list_are_sound:
  for +cs: List<&2, K.Column>
  for +r: K.Rule
  for +h: {ready(cs, r) == True{} : Bool}
  {all_sound(K.sides(cs, K.least(r)), r) == True{} : Bool}

# Whatever the counters say, every stance on the shortlist stands on a statement that
# is allowed, was seen by enough participants and has a large enough minority, and the
# stance itself has the support asked for. Being first in the order earns no exemption.
law every_listed_stance_is_contested_and_supported:
  for +r: K.Rule
  for +cols: List<&2, K.Column>
  {all_sound(K.shortlist(r, cols), r) == True{} : Bool}

# With fewer than four participants nothing is listed, however split they are.
law fewer_than_four_participants_list_nothing:
  for +crowd: Nat
  for +share: K.Share
  for +most: Nat
  for +least: Nat
  for +cols: List<&2, K.Column>
  for h: {Nat.is_lt(crowd, 4n) == True{} : Bool}
  {K.shortlist(K.Rule{crowd, share, most, least}, cols) == [] : List<&2, K.Stance>}

# A statement must be seen by at least 4 participants and never needs more than 20,
# in a conversation of any size.
law the_seen_floor_is_at_least_four:
  for +n: Nat
  {Nat.is_ge(K.floor(n), 4n) == True{} : Bool}

law the_seen_floor_is_at_most_twenty:
  for +n: Nat
  {Nat.is_le(K.floor(n), 20n) == True{} : Bool}

# A statement that fewer participants saw than the floor is not contested, even if
# those few are split in half.
law a_statement_too_few_saw_is_not_contested:
  for +crowd: Nat
  for +share: K.Share
  for +most: Nat
  for +least: Nat
  for +col: Nat
  for +sid: Nat
  for +allowed: Bool
  for +agrees: Nat
  for +disagrees: Nat
  for +seen: Nat
  for h: {Nat.is_lt(seen, K.floor(crowd)) == True{} : Bool}
  {K.contested(K.Rule{crowd, share, most, least}, K.Column{col, sid, allowed, agrees, disagrees, seen}) == False{} : Bool}

# A statement the caller does not allow is not contested, whatever its counters.
law a_statement_that_is_not_allowed_is_not_contested:
  for +r: K.Rule
  for +col: Nat
  for +sid: Nat
  for +agrees: Nat
  for +disagrees: Nat
  for +seen: Nat
  {K.contested(r, K.Column{col, sid, False{}, agrees, disagrees, seen}) == False{} : Bool}

# A statement with nobody on one side is not contested under any threshold above
# zero. Passes do not count as a side.
law a_statement_nobody_agrees_with_is_not_contested:
  for +crowd: Nat
  for +top: Nat
  for +bottom: Nat
  for +most: Nat
  for +least: Nat
  for +col: Nat
  for +sid: Nat
  for +allowed: Bool
  for +disagrees: Nat
  for +seen: Nat
  {K.contested(K.Rule{crowd, K.Share{1n+top, bottom}, most, least}, K.Column{col, sid, allowed, 0n, disagrees, 1n+seen}) == False{} : Bool}

law a_statement_nobody_disagrees_with_is_not_contested:
  for +crowd: Nat
  for +top: Nat
  for +bottom: Nat
  for +most: Nat
  for +least: Nat
  for +col: Nat
  for +sid: Nat
  for +allowed: Bool
  for +agrees: Nat
  for +seen: Nat
  {K.contested(K.Rule{crowd, K.Share{1n+top, bottom}, most, least}, K.Column{col, sid, allowed, agrees, 0n, 1n+seen}) == False{} : Bool}

# Two statements are never each listed ahead of the other, and so a statement is not
# ahead of itself. The shortlist therefore depends on the counters and the ids alone:
# equal statements keep the order of the table.
law no_two_statements_are_each_listed_ahead_of_the_other:
  for +x: K.Column
  for +y: K.Column
  {Bool.and(K.ahead(x, y), K.ahead(y, x)) == False{} : Bool}

# Between two statements that are equal in everything else, the lower id comes first.
law the_lower_id_comes_first:
  {[K.ahead(K.Column{1n, 4n, True{}, 5n, 5n, 10n}, K.Column{0n, 9n, True{}, 5n, 5n, 10n}), K.ahead(K.Column{0n, 9n, True{}, 5n, 5n, 10n}, K.Column{1n, 4n, True{}, 5n, 5n, 10n})] == [True{}, False{}] : List<Bool>}

# ---- Overlap. Which stances count as saying the same thing.

# Two stances that share no supporter do not overlap under any threshold above zero.
law stances_without_a_shared_supporter_do_not_overlap:
  for +mine: Nat
  for +yours: Nat
  for +top: Nat
  for +bottom: Nat
  {K.close(0n, 1n+mine, yours, K.Share{1n+top, bottom}) == False{} : Bool}

# Two stances with exactly the same supporters overlap even under the strictest
# threshold, complete overlap. The share is taken of the participants who support
# either stance, counted once, not of both supports added up.
law stances_with_the_same_supporters_overlap:
  for +supporters: Nat
  {K.close(supporters, supporters, supporters, K.Share{1n, 1n}) == True{} : Bool}

# Whether two stances overlap does not depend on which one is named first.
law overlap_does_not_depend_on_the_order:
  for +shared: Nat
  for +mine: Nat
  for +yours: Nat
  for +share: K.Share
  {K.close(shared, mine, yours, share) == K.close(shared, yours, mine, share) : Bool}

# Two stances on one statement always count as overlapping. Agreeing and disagreeing
# with it are the plain case: no participant does both, yet they are one tension.
# Stances on different statements get no such treatment.
law two_stances_on_one_statement_overlap:
  for +mine: K.Cand
  for +yours: K.Cand
  for +share: K.Share
  for h: {Nat.is_eq(K.statement(K.stance(mine)), K.statement(K.stance(yours))) == True{} : Bool}
  {K.overlap(mine, yours, share) == True{} : Bool}

# ---- The whole selection.

# One slot chooses one stance at most.
law never_more_stances_than_budgets:
  for +bs: List<&2, Nat>
  for +st: K.State
  {Nat.is_le(count(K.run(bs, st)), List.length(&2, Nat, bs)) == True{} : Bool}

# Never more stances than the target, and a target of zero is read as one.
law never_more_stances_than_the_target:
  for +n: Nat
  for +target: Nat
  for +share: K.Share
  for +es: List<&2, K.Entry>
  {Nat.is_le(count(K.picks(K.select(n, target, share, es))), K.one(target)) == True{} : Bool}

def picked(got: Maybe<&2, K.Pick>, i: Nat) -> Nat:
  match got:
    case None{}:
      0n
    case Some{p}:
      K.hit(Nat.is_eq(K.id(K.chosen(p)), i))

# A candidate that is taken out, together with the others, is the pool as it was.
law taking_one_out_loses_no_other:
  for +pool: List<&2, K.Cand>
  for +j: Nat
  for +i: Nat
  for +x: K.Cand
  for +others: List<&2, K.Cand>
  for +h: {K.pull(pool, j) == Some{K.Pulled{x, others}} : Maybe<&2, K.Pulled>}
  {Nat.add(K.hit(Nat.is_eq(K.id(x), i)), times(K.ids(others), i)) == times(K.ids(pool), i) : Nat}

law marking_moves_nobody:
  for +pool: List<&2, K.Cand>
  for +ns: List<&2, Nat>
  {K.ids(K.mark(pool, ns)) == K.ids(pool) : List<&2, Nat>}

# Barring takes no stance out of the pool, so a barred stance can still be chosen in a
# later round. Whether it is chosen is not part of this law.
law barring_keeps_every_stance_in_the_pool:
  for +overlapping: List<&2, Nat>
  for +later: List<&2, Nat>
  for +pool: List<&2, K.Cand>
  for +left: List<&2, U32>
  {K.ids(K.bar(overlapping, later, pool, left)) == K.ids(pool) : List<&2, Nat>}

# What a round chooses is gone from the pool, and nothing else is.
law a_round_takes_out_what_it_chooses:
  for +slot: K.Slot
  for +st: K.State
  for +i: Nat
  {Nat.add(picked(K.pick(K.turn(slot, st)), i), times(K.ids(K.pool(K.next(K.turn(slot, st)))), i)) == times(K.ids(K.pool(st)), i) : Nat}

law a_state_holds_the_pool_it_was_given:
  for +people: Nat
  for +pool: List<&2, K.Cand>
  for +left: List<&2, U32>
  for +done: List<&2, U32>
  for +total: Nat
  for +live: Bool
  {K.pool(K.State{people, pool, left, done, total, live}) == pool : List<&2, K.Cand>}

law a_run_chooses_from_the_pool_only:
  for +bs: List<&2, Nat>
  for +st: K.State
  for +i: Nat
  {Nat.is_le(times(names(K.run(bs, st)), i), times(K.ids(K.pool(st)), i)) == True{} : Bool}

# Numbering gives every stance its own number, and wiring keeps the numbers.
law numbers_only_go_up:
  for +es: List<&2, K.Entry>
  for +k: Nat
  for +i: Nat
  for +h: {Nat.is_lt(i, k) == True{} : Bool}
  {times(K.ids(K.number(es, k)), i) == 0n : Nat}

law every_number_is_given_once:
  for +es: List<&2, K.Entry>
  for +k: Nat
  for +i: Nat
  {Nat.is_le(times(K.ids(K.number(es, k)), i), 1n) == True{} : Bool}

law wiring_keeps_the_numbers:
  for +cs: List<&2, K.Cand>
  for +all: List<&2, K.Cand>
  for +share: K.Share
  {K.ids(K.wire(cs, all, share)) == K.ids(cs) : List<&2, Nat>}

# No stance is chosen twice. This holds for the whole selection, across both stages:
# a chosen stance leaves the pool and nothing puts it back.
law no_stance_is_chosen_twice:
  for +n: Nat
  for +target: Nat
  for +share: K.Share
  for +es: List<&2, K.Entry>
  for +i: Nat
  {Nat.is_le(times(names(K.picks(K.select(n, target, share, es))), i), 1n) == True{} : Bool}

# How many participants a round adds.
def added(got: Maybe<&2, K.Pick>) -> Nat:
  match got:
    case None{}:
      0n
    case Some{p}:
      K.gained(p)

law a_round_keeps_the_participants:
  for +slot: K.Slot
  for +st: K.State
  {K.people(K.next(K.turn(slot, st))) == K.people(st) : Nat}

law a_round_counts_what_it_adds:
  for +slot: K.Slot
  for +st: K.State
  {K.total(K.next(K.turn(slot, st))) == Nat.add(K.total(st), added(K.pick(K.turn(slot, st)))) : Nat}

law a_round_adds_only_people_not_counted_yet:
  for +slot: K.Slot
  for +st: K.State
  {Nat.is_le(added(K.pick(K.turn(slot, st))), Nat.sub(K.people(st), K.total(st))) == True{} : Bool}

law a_state_holds_the_counts_it_was_given:
  for +people: Nat
  for +pool: List<&2, K.Cand>
  for +left: List<&2, U32>
  for +done: List<&2, U32>
  for +total: Nat
  for +live: Bool
  {[K.people(K.State{people, pool, left, done, total, live}), K.total(K.State{people, pool, left, done, total, live})] == [people, total] : List<Nat>}

law a_run_covers_only_people_not_counted_yet:
  for +bs: List<&2, Nat>
  for +st: K.State
  {Nat.is_le(K.covered(K.run(bs, st)), Nat.sub(K.people(st), K.total(st))) == True{} : Bool}

# The covered count never exceeds the number of participants, whatever the supporter
# words hold: a stance is counted for at most the participants not counted so far.
# This does not say the count is exact. That rests on the arithmetic of the words,
# which is only compared with the old code.
law the_covered_count_never_exceeds_the_participants:
  for +n: Nat
  for +target: Nat
  for +share: K.Share
  for +es: List<&2, K.Entry>
  {Nat.is_le(counted(K.select(n, target, share, es)), n) == True{} : Bool}

# ---- One round. These are about a single slot or a single comparison, not about the
# whole selection.

# The covered count never goes down when a round adds a stance, and a round that adds
# none leaves it alone.
law a_round_never_lowers_the_covered_count:
  for +slot: K.Slot
  for +st: K.State
  {Nat.is_le(K.total(st), K.total(K.next(K.turn(slot, st)))) == True{} : Bool}

# Three supporters of whom one was counted before are two new ones.
law a_supporter_counted_before_is_not_new:
  {K.fresh([7], [1], 0n) == 2n : Nat}

# A stance with four supporters and a budget of two uses up the first two of them.
law only_the_budget_is_used_up:
  {K.spend([15], [15], 2n, []) == [12] : List<&2, U32>}

# The best candidate found so far always reaches the need.
law the_leader_always_fills_the_need:
  for +xs: List<&2, K.Rated>
  for +how: K.Stage
  for +need: Nat
  for +strict: Bool
  for +best: Maybe<&2, K.Rated>
  for +h: {filled(need, best) == True{} : Bool}
  {filled(need, K.lead(xs, how, need, strict, best)) == True{} : Bool}

# A stance is chosen in stage 1 only when the participants who support it and whom no
# stance was counted for yet are enough to fill the slot's budget. The same holds for
# the rehearsal that decides whether overlapping stances may be barred. The counts are
# taken as given. It says nothing about stage 2, which has no budget to fill.
law a_stage_one_stance_fills_its_budget:
  for +budget: Nat
  for +scored: List<&2, K.Rated>
  {filled(budget, K.stage(K.First{}, budget, scored)) == True{} : Bool}

law a_rehearsed_stance_fills_its_budget:
  for +budget: Nat
  for +scored: List<&2, K.Rated>
  {filled(budget, K.lead(scored, K.Trial{}, budget, True{}, None{})) == True{} : Bool}

# Stage 2 never looks at a stance with fewer than three supporters, in a conversation
# of any size.
law the_stage_two_floor_is_at_least_three:
  for +n: Nat
  {Nat.is_ge(K.fringe(n), 3n) == True{} : Bool}

# From 300 participants on it is one in a hundred, rounded up.
law the_stage_two_floor_is_one_in_a_hundred:
  {[K.fringe(300n), K.fringe(301n), K.fringe(1000n)] == [3n, 4n, 10n] : List<Nat>}

# Stage 2 never chooses a stance that adds nobody new: it stops instead.
law a_stage_two_stance_adds_somebody:
  for +got: Maybe<&2, K.Rated>
  {filled(1n, K.worth(got)) == True{} : Bool}

# Two candidates never each beat the other, in stage 1, in stage 2 or in the
# rehearsal. Every comparison has one answer, and a tie stays with the candidate
# that came first.
law no_two_candidates_each_beat_the_other:
  for +how: K.Stage
  for +x: K.Rated
  for +y: K.Rated
  {Bool.and(K.beats(how, x, y), K.beats(how, y, x)) == False{} : Bool}
