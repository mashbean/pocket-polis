import Base
import ./LAWS.bend as L
import ./kernel.bend as K

def L.small_is_private(k, n, below):
  Equal.cong(Bool, Bool, Bool.not, Nat.is_lt(n, k), True{}, below)

def L.large_is_public(k, n, reached):
  Equal.cong(Bool, Bool, Bool.not, Nat.is_lt(n, k), False{}, reached)

law no_rate:
  for rep: Bool
  for b: K.Side
  for groups: Nat
  {K.distinguishes(groups, K.Side{K.Rate{0n, 0n}, rep}, b) == False{} : Bool}
def no_rate(rep, b, groups):
  match b:
    case K.Side{K.Rate{v, t}, r}:
      {==}

def L.small_cannot_divide(k, n, c, rep, b, groups, below):
  %Equal.sym(Bool, K.reports(k, n), False{}, L.small_is_private(k, n, below)) : {K.distinguishes(groups, K.Side{K.agreement(Bool.pick(K.Cell, _, c, K.Hidden{})), rep}, b) == False{} : Bool}
  no_rate(rep, b, groups)

law no_slot:
  for other: Bool
  {Bool.or(K.names(False{}, other), K.names(other, False{})) == False{} : Bool}
def no_slot(other):
  match other:
    case False{}:
      {==}
    case True{}:
      {==}

def L.neither_slot_names_a_small_group(k, n, other, below):
  %Equal.sym(Bool, K.reports(k, n), False{}, L.small_is_private(k, n, below)) : {Bool.or(K.names(_, other), K.names(other, _)) == False{} : Bool}
  no_slot(other)

def L.names_need_a_public_label(named):
  match named:
    case False{}:
      {==}
    case True{}:
      {==}

def L.suppression_survives_rotation(stale):
  match stale:
    case False{}:
      {==}
    case True{}:
      {==}

def L.suppression_beats_old_evidence(stale, divided):
  {==}

def L.rotation_keeps_visible_citations():
  {==}

def L.weak_group_vetoes(a, d, n, rest, floor, weak):
  %Equal.sym(Bool, K.enough(a, n), False{}, weak) : {Bool.and(_, K.consensus(rest, True{}, floor)) == False{} : Bool}
  {==}

def L.both_directions_have_the_same_bar(a, d, n, floor):
  {==}

law and_false:
  for b: Bool
  {Bool.and(b, False{}) == False{} : Bool}
def and_false(b):
  match b:
    case False{}:
      {==}
    case True{}:
      {==}

def L.veto_survives_prepend(c, rest, agree, floor, veto):
  %Equal.sym(Bool, K.consensus(rest, agree, floor), False{}, veto) : {Bool.and(K.supports(c, agree, floor), _) == False{} : Bool}
  and_false(K.supports(c, agree, floor))

def L.hidden_is_not_support(rest, agree):
  {==}

def L.certified_floor_covers_hidden(rest, agree):
  {==}

def L.sixty_counts():
  {==}

def L.empty_rows_do_not_rank(rest, floor, weakest, missing):
  {==}

def L.hidden_rows_give_no_contrast():
  {==}

def L.nomination_is_not_a_contrast():
  {==}

law add_zero:
  for a: Nat
  {Nat.add(a, 0n) == a : Nat}
def add_zero(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
      %add_zero(p) : {1n+Nat.add(p, 0n) == 1n+_ : Nat}
      {==}

law add_succ:
  for a: Nat
  for b: Nat
  {Nat.add(a, 1n+b) == 1n+Nat.add(a, b) : Nat}
def add_succ(a, b):
  match a:
    case 0n:
      {==}
    case 1n+p:
      %add_succ(p, b) : {1n+Nat.add(p, 1n+b) == 1n+_ : Nat}
      {==}

law add_swap:
  for +a: Nat
  for +b: Nat
  for +c: Nat
  {Nat.add(a, Nat.add(b, c)) == Nat.add(b, Nat.add(a, c)) : Nat}
def add_swap(a, b, c):
  match a:
    case 0n:
      {==}
    case 1n+p:
      %Equal.sym(Nat, Nat.add(p, Nat.add(b, c)), Nat.add(b, Nat.add(p, c)), add_swap(p, b, c)) : {1n+_ == Nat.add(b, 1n+Nat.add(p, c)) : Nat}
      Equal.sym(Nat, Nat.add(b, 1n+Nat.add(p, c)), 1n+Nat.add(b, Nat.add(p, c)), add_succ(b, Nat.add(p, c)))

law add_comm:
  for +a: Nat
  for +b: Nat
  {Nat.add(a, b) == Nat.add(b, a) : Nat}
def add_comm(a, b):
  %add_zero(a) : {Nat.add(a, b) == Nat.add(b, _) : Nat}
  %add_zero(b) : {Nat.add(a, _) == Nat.add(b, Nat.add(a, 0n)) : Nat}
  add_swap(a, b, 0n)

law mul_zero:
  for a: Nat
  {Nat.mul(a, 0n) == 0n : Nat}
def mul_zero(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
      mul_zero(p)

law mul_succ:
  for +a: Nat
  for +b: Nat
  {Nat.mul(a, 1n+b) == Nat.add(a, Nat.mul(a, b)) : Nat}
def mul_succ(a, b):
  match a:
    case 0n:
      {==}
    case 1n+p:
      %Equal.sym(Nat, Nat.mul(p, 1n+b), Nat.add(p, Nat.mul(p, b)), mul_succ(p, b)) : {1n+Nat.add(b, _) == 1n+Nat.add(p, Nat.add(b, Nat.mul(p, b))) : Nat}
      Equal.cong(Nat, Nat, x => 1n+x, Nat.add(b, Nat.add(p, Nat.mul(p, b))), Nat.add(p, Nat.add(b, Nat.mul(p, b))), add_swap(b, p, Nat.mul(p, b)))

law mul_comm:
  for +a: Nat
  for +b: Nat
  {Nat.mul(a, b) == Nat.mul(b, a) : Nat}
def mul_comm(a, b):
  match a:
    case 0n:
      Equal.sym(Nat, Nat.mul(b, 0n), 0n, mul_zero(b))
    case 1n+p:
      %Equal.sym(Nat, Nat.mul(b, 1n+p), Nat.add(b, Nat.mul(b, p)), mul_succ(b, p)) : {Nat.add(b, Nat.mul(p, b)) == _ : Nat}
      %mul_comm(p, b) : {Nat.add(b, Nat.mul(p, b)) == Nat.add(b, _) : Nat}
      {==}

law either_rep:
  for a: Bool
  for b: Bool
  {Bool.or(a, b) == Bool.or(b, a) : Bool}
def either_rep(a, b):
  match a b:
    case False{} False{}:
      {==}
    case False{} True{}:
      {==}
    case True{} False{}:
      {==}
    case True{} True{}:
      {==}

law gap_symmetric:
  for x: K.Rate
  for y: K.Rate
  {K.gap(x, y) == K.gap(y, x) : K.Rate}
def gap_symmetric(x, y):
  match x y:
    case K.Rate{+a, +m} K.Rate{+b, +n}:
      %mul_comm(m, n) : {K.gap(K.Rate{a, m}, K.Rate{b, n}) == K.Rate{K.distance(Nat.mul(b, m), Nat.mul(a, n)), _} : K.Rate}
      %add_comm(Nat.sub(Nat.mul(a, n), Nat.mul(b, m)), Nat.sub(Nat.mul(b, m), Nat.mul(a, n))) : {K.gap(K.Rate{a, m}, K.Rate{b, n}) == K.Rate{_, Nat.mul(m, n)} : K.Rate}
      {==}

def L.tension_is_symmetric(n, a, b):
  match a b:
    case K.Side{+x, +p} K.Side{+y, +q}:
      %gap_symmetric(x, y) : {K.divides(K.gap(x, y), n, p || q) == K.divides(_, n, q || p) : Bool}
      %either_rep(p, q) : {K.divides(K.gap(x, y), n, p || q) == K.divides(K.gap(x, y), n, _) : Bool}
      {==}

def L.unseen_never_divides(a, n, rep):
  {==}

def L.narrow_needs_two_and_rep(a, n, groups, rep, narrow):
  %Equal.sym(Bool, K.wide(K.Rate{a, 1n+n}), False{}, narrow) : {Bool.or(_, Bool.and(Nat.is_eq(groups, 2n), rep)) == Bool.and(Nat.is_eq(groups, 2n), rep) : Bool}
  {==}

def L.wide_needs_no_rep(a, n, groups, rep, clear):
  %Equal.sym(Bool, K.wide(K.Rate{a, 1n+n}), True{}, clear) : {Bool.or(_, Bool.and(Nat.is_eq(groups, 2n), rep)) == True{} : Bool}
  {==}

def L.thirty_five_counts():
  {==}

def L.unknown_is_not_cited(n, a, b, sid, best):
  match a b:
    case K.Side{x, p} K.Side{y, q}:
      {==}

law swap_entries:
  for wins: Bool
  for x: K.Entry
  for y: K.Entry
  for rest: List<&2, K.Entry>
  for +who: Maybe<&2, Nat>
  {K.count(Bool.pick(K.Entry, wins, x, y) <> Bool.pick(K.Entry, wins, y, x) <> rest, who) == K.count(x <> y <> rest, who) : Nat}
def swap_entries(wins, x, y, rest, who):
  match wins:
    case True{}:
      {==}
    case False{}:
      add_swap(Bool.pick(Nat, K.matches(who, y), 1n, 0n), Bool.pick(Nat, K.matches(who, x), 1n, 0n), K.count(rest, who))

def L.insertion_conserves(xs, x, smooth, who):
  match xs:
    case Nil{}:
      {==}
    case Con{+y, +rest}:
      +wins = K.first(smooth, x, y)
      +loser = Bool.pick(K.Entry, wins, y, x)
      %Equal.sym(Nat, K.count(K.insert(rest, loser, smooth), who), K.count(loser <> rest, who), L.insertion_conserves(rest, loser, smooth, who)) : {Nat.add(Bool.pick(Nat, K.matches(who, Bool.pick(K.Entry, wins, x, y)), 1n, 0n), _) == K.count(x <> y <> rest, who) : Nat}
      swap_entries(wins, x, y, rest, who)

def L.ranking_is_a_permutation(xs, who):
  match xs:
    case Nil{}:
      {==}
    case Con{+x, +rest}:
      %L.ranking_is_a_permutation(rest, who) : {K.count(K.insert(K.rank(rest), x, True{}), who) == Nat.add(Bool.pick(Nat, K.matches(who, x), 1n, 0n), _) : Nat}
      L.insertion_conserves(K.rank(rest), x, True{}, who)

def L.evidence_count_comes_first(x, y, z):
  match x y z:
    case K.Item{i, a} K.Item{j, b} K.Item{k, c}:
      {==}

def L.no_sources_no_percentage(value):
  either_rep(Nat.is_gt(value, 100n), True{})

def L.rounding_boundary():
  {==}

def L.impossible_percentage(offsets):
  {==}

def L.citation_bounds(n):
  {==}

def L.insufficient_people(groups, statements):
  {==}

def L.taking_twice_is_taking_once(xs, n):
  match xs n:
    case Nil{} _:
      {==}
    case Con{_, _} 0n:
      {==}
    case Con{h, t} 1n+p:
      %L.taking_twice_is_taking_once(t, p) : {h <> List.take(&2, K.Entry, List.take(&2, K.Entry, t, p), p) == h <> _ : List<&2, K.Entry>}
      {==}

law four:
  for +taken: Bool
  for +xs: List<&2, K.Entry>
  for +best: List<&2, K.Entry>
  for +fits: {List.take(&2, K.Entry, best, 4n) == best : List<&2, K.Entry>}
  {List.take(&2, K.Entry, Bool.pick(List<&2, K.Entry>, taken, List.take(&2, K.Entry, xs, 4n), best), 4n) == Bool.pick(List<&2, K.Entry>, taken, List.take(&2, K.Entry, xs, 4n), best) : List<&2, K.Entry>}
def four(taken, xs, best, fits):
  match taken:
    case True{}:
      L.taking_twice_is_taking_once(xs, 4n)
    case False{}:
      fits

def L.a_pair_cites_at_most_four(known, groups, a, b, sid, best, fits):
  match a b:
    case K.Side{x, p} K.Side{y, q}:
      four(known && K.divides(K.gap(x, y), groups, p || q), K.insert(best, K.Item{sid, K.gap(x, y)}, False{}), best, fits)
