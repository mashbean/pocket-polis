import Base
import ./LAWS.bend as L
import ./kernel.bend as K

# ---- Sums, products and order.

def Off(b: Bool) -> Type:
  match b:
    case True{}:
      Empty
    case False{}:
      Unit

def clash(e: {False{} == True{} : Bool}) -> Empty:
  %e : Off(_)
  Unit{}

law or_true:
  for +x: Bool
  {Bool.or(x, True{}) == True{} : Bool}

def or_true(x):
  match x:
    case True{}:
      {==}
    case False{}:
      {==}

law and_false:
  for +x: Bool
  {Bool.and(x, False{}) == False{} : Bool}

def and_false(x):
  match x:
    case True{}:
      {==}
    case False{}:
      {==}

law add_succ:
  for +a: Nat
  for +b: Nat
  {Nat.add(a, 1n+b) == 1n+Nat.add(a, b) : Nat}

def add_succ(a, b):
  match a:
    case 0n:
      {==}
    case 1n+p:
      %add_succ(p, b) : {1n+Nat.add(p, 1n+b) == 1n+_ : Nat}
      {==}

law add_assoc:
  for +a: Nat
  for +b: Nat
  for +c: Nat
  {Nat.add(Nat.add(a, b), c) == Nat.add(a, Nat.add(b, c)) : Nat}

def add_assoc(a, b, c):
  match a:
    case 0n:
      {==}
    case 1n+p:
      %add_assoc(p, b, c) : {1n+Nat.add(Nat.add(p, b), c) == 1n+_ : Nat}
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
      %Equal.sym(Nat, Nat.add(b, 1n+Nat.add(p, c)), 1n+Nat.add(b, Nat.add(p, c)), add_succ(b, Nat.add(p, c))) : {1n+Nat.add(p, Nat.add(b, c)) == _ : Nat}
      %add_swap(p, b, c) : {1n+Nat.add(p, Nat.add(b, c)) == 1n+_ : Nat}
      {==}

law mul_add:
  for +a: Nat
  for +d: Nat
  for +i: Nat
  {Nat.mul(Nat.add(a, d), i) == Nat.add(Nat.mul(a, i), Nat.mul(d, i)) : Nat}

def mul_add(a, d, i):
  match a:
    case 0n:
      {==}
    case 1n+p:
      %Equal.sym(Nat, Nat.add(Nat.add(i, Nat.mul(p, i)), Nat.mul(d, i)), Nat.add(i, Nat.add(Nat.mul(p, i), Nat.mul(d, i))), add_assoc(i, Nat.mul(p, i), Nat.mul(d, i))) : {Nat.add(i, Nat.mul(Nat.add(p, d), i)) == _ : Nat}
      %mul_add(p, d, i) : {Nat.add(i, Nat.mul(Nat.add(p, d), i)) == Nat.add(i, _) : Nat}
      {==}

law le_refl:
  for +a: Nat
  {Nat.is_le(a, a) == True{} : Bool}

def le_refl(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
      le_refl(p)

law zero_le:
  for +a: Nat
  {Nat.is_le(0n, a) == True{} : Bool}

def zero_le(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
      {==}

law le_add:
  for +a: Nat
  for +b: Nat
  {Nat.is_le(a, Nat.add(a, b)) == True{} : Bool}

def le_add(a, b):
  match a:
    case 0n:
      zero_le(b)
    case 1n+p:
      le_add(p, b)

law le_succ:
  for +a: Nat
  for +b: Nat
  for e: {Nat.is_le(a, b) == True{} : Bool}
  {Nat.is_le(a, 1n+b) == True{} : Bool}

def le_succ(a, b, e):
  match a b:
    case 0n b:
      {==}
    case 1n+ap 0n:
      Empty.absurd({Nat.is_le(1n+ap, 1n) == True{} : Bool}, clash(e))
    case 1n+ap 1n+bp:
      le_succ(ap, bp, e)

law le_add_r:
  for +d: Nat
  for +a: Nat
  {Nat.is_le(a, Nat.add(d, a)) == True{} : Bool}

def le_add_r(d, a):
  match d:
    case 0n:
      le_refl(a)
    case 1n+p:
      le_succ(a, Nat.add(p, a), le_add_r(p, a))

law le_trans:
  for +a: Nat
  for +b: Nat
  for +c: Nat
  for e1: {Nat.is_le(a, b) == True{} : Bool}
  for e2: {Nat.is_le(b, c) == True{} : Bool}
  {Nat.is_le(a, c) == True{} : Bool}

def le_trans(a, b, c, e1, e2):
  match a b c:
    case 0n b 0n:
      {==}
    case 0n b 1n+cp:
      {==}
    case 1n+ap 0n c:
      Empty.absurd({Nat.is_le(1n+ap, c) == True{} : Bool}, clash(e1))
    case 1n+ap 1n+bp 0n:
      Empty.absurd({Nat.is_le(1n+ap, 0n) == True{} : Bool}, clash(e2))
    case 1n+ap 1n+bp 1n+cp:
      le_trans(ap, bp, cp, e1, e2)

law le_add_left:
  for +k: Nat
  for +x: Nat
  for +y: Nat
  for e: {Nat.is_le(x, y) == True{} : Bool}
  {Nat.is_le(Nat.add(k, x), Nat.add(k, y)) == True{} : Bool}

def le_add_left(k, x, y, e):
  match k:
    case 0n:
      e
    case 1n+p:
      le_add_left(p, x, y, e)

law add_zero:
  for +a: Nat
  {Nat.add(a, 0n) == a : Nat}

def add_zero(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
      %add_zero(p) : {1n+Nat.add(p, 0n) == 1n+_ : Nat}
      {==}

law dividing_never_grows:
  for +n: Nat
  for +m: Nat
  for +d: Nat
  for +r: Nat
  {Nat.is_le(Nat.mul(Nat.div.go(Nat.divmod.go(n, m, d, r)), 1n+Nat.add(r, m)), Nat.add(n, Nat.add(r, Nat.mul(d, 1n+Nat.add(r, m))))) == True{} : Bool}

def dividing_never_grows(n, m, d, r):
  match n m:
    case 0n m:
      le_add_r(r, Nat.mul(d, 1n+Nat.add(r, m)))
    case 1n+np 0n:
      %Equal.sym(Nat, Nat.add(r, 0n), r, add_zero(r)) : {Nat.is_le(Nat.mul(Nat.div.go(Nat.divmod.go(np, r, 1n+d, 0n)), 1n+_), 1n+Nat.add(np, Nat.add(r, Nat.mul(d, 1n+_)))) == True{} : Bool}
      %add_succ(np, Nat.add(r, Nat.mul(d, 1n+r))) : {Nat.is_le(Nat.mul(Nat.div.go(Nat.divmod.go(np, r, 1n+d, 0n)), 1n+r), _) == True{} : Bool}
      dividing_never_grows(np, r, 1n+d, 0n)
    case 1n+np 1n+mp:
      %Equal.sym(Nat, Nat.add(r, 1n+mp), 1n+Nat.add(r, mp), add_succ(r, mp)) : {Nat.is_le(Nat.mul(Nat.div.go(Nat.divmod.go(np, mp, d, 1n+r)), 1n+_), 1n+Nat.add(np, Nat.add(r, Nat.mul(d, 1n+_)))) == True{} : Bool}
      %add_succ(np, Nat.add(r, Nat.mul(d, 2n+Nat.add(r, mp)))) : {Nat.is_le(Nat.mul(Nat.div.go(Nat.divmod.go(np, mp, d, 1n+r)), 2n+Nat.add(r, mp)), _) == True{} : Bool}
      dividing_never_grows(np, mp, d, 1n+r)

law shares_fit:
  for +count: Nat
  for +room: Nat
  {Nat.is_le(Nat.mul(Nat.div(room, count), count), room) == True{} : Bool}

def shares_fit(count, room):
  match count:
    case 0n:
      zero_le(room)
    case 1n+p:
      %add_zero(room) : {Nat.is_le(Nat.mul(Nat.div.go(Nat.divmod.go(room, p, 0n, 0n)), 1n+p), _) == True{} : Bool}
      dividing_never_grows(room, p, 0n, 0n)

law add_comm:
  for +a: Nat
  for +b: Nat
  {Nat.add(a, b) == Nat.add(b, a) : Nat}
def add_comm(a, b):
  match a:
    case 0n:
      Equal.sym(Nat, Nat.add(b, 0n), b, add_zero(b))
    case 1n+p:
      %Equal.sym(Nat, Nat.add(b, 1n+p), 1n+Nat.add(b, p), add_succ(b, p)) : {1n+Nat.add(p, b) == _ : Nat}
      %add_comm(p, b) : {1n+Nat.add(p, b) == 1n+_ : Nat}
      {==}

law mul_zero:
  for +a: Nat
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
      %add_swap(b, p, Nat.mul(p, b)) : {1n+Nat.add(b, Nat.add(p, Nat.mul(p, b))) == 1n+_ : Nat}
      {==}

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

law sub_self:
  for +a: Nat
  {Nat.sub(a, a) == 0n : Nat}
def sub_self(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
      sub_self(p)

law both:
  for +a: Bool
  for +b: Bool
  for ha: {a == True{} : Bool}
  for hb: {b == True{} : Bool}
  {Bool.and(a, b) == True{} : Bool}
def both(a, b, ha, hb):
  %Equal.sym(Bool, a, True{}, ha) : {Bool.and(_, b) == True{} : Bool}
  hb

law or_mid:
  for a: Bool
  for b: Bool
  for c: Bool
  for e: {Bool.or(a, c) == True{} : Bool}
  {Bool.or(a, Bool.or(b, c)) == True{} : Bool}
def or_mid(a, b, c, e):
  match a b:
    case True{} _:
      {==}
    case False{} True{}:
      {==}
    case False{} False{}:
      e

law eq_refl:
  for +a: Nat
  {Nat.is_eq(a, a) == True{} : Bool}
def eq_refl(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
      eq_refl(p)

law lt_true:
  for +y: Nat
  for +x: Nat
  for e: {Nat.is_lt(y, x) == True{} : Bool}
  {Nat.is_le(y, x) == True{} : Bool}
def lt_true(y, x, e):
  match y x:
    case 0n 0n:
      {==}
    case 0n 1n+q:
      {==}
    case 1n+p 0n:
      e
    case 1n+p 1n+q:
      lt_true(p, q, e)

law lt_false:
  for +y: Nat
  for +x: Nat
  for e: {Nat.is_lt(y, x) == False{} : Bool}
  {Nat.is_le(x, y) == True{} : Bool}
def lt_false(y, x, e):
  match y x:
    case 0n 0n:
      {==}
    case 0n 1n+q:
      Equal.sym(Bool, True{}, False{}, e)
    case 1n+p 0n:
      {==}
    case 1n+p 1n+q:
      lt_false(p, q, e)

# ---- How many groups to try.

def L.a_few_people_stay_together(people, spots, few):
  %Equal.sym(Bool, Nat.is_le(4n, people), False{}, few) : {Bool.and(_, Nat.is_le(2n, spots)) == False{} : Bool}
  {==}

def L.one_spot_stays_together(people):
  and_false(Nat.is_le(4n, people))

law tried:
  for x: Nat
  {L.two_to_five(K.upward(Nat.sub(Nat.min(5n, x), 1n), 2n)) == True{} : Bool}
def tried(x):
  match x:
    case 0n:
      {==}
    case 1n:
      {==}
    case 2n:
      {==}
    case 3n:
      {==}
    case 4n:
      {==}
    case 5n+q:
      {==}

def L.never_more_than_five_groups(spots, points):
  tried(Nat.min(spots, Nat.sub(points, 1n)))

# ---- Which splits count.

def L.a_weak_split_never_counts(one, k, score, dots, weak):
  %Equal.sym(Bool, K.clear(one, score), False{}, weak) : {Bool.and(_, K.peopled(k, dots)) == False{} : Bool}
  {==}

law not_true:
  for x: Bool
  for e: {Bool.not(x) == True{} : Bool}
  {x == False{} : Bool}
def not_true(x, e):
  match x:
    case True{}:
      Empty.absurd({True{} == False{} : Bool}, clash(e))
    case False{}:
      {==}

def L.one_short_group_spoils_the_rest(others, g, dots, lone):
  match others:
    case 0n:
      %Equal.sym(Bool, Nat.is_le(2n, K.headcount(dots, g)), False{}, not_true(Nat.is_le(2n, K.headcount(dots, g)), lone)) : {Bool.and(_, K.peopled(g, dots)) == False{} : Bool}
      {==}
    case 1n+q:
      %Equal.sym(Bool, K.peopled(L.followed(q, g), dots), False{}, L.one_short_group_spoils_the_rest(q, g, dots, lone)) : {Bool.and(Nat.is_le(2n, K.headcount(dots, L.followed(q, g))), _) == False{} : Bool}
      and_false(Nat.is_le(2n, K.headcount(dots, L.followed(q, g))))

def L.a_lone_person_is_no_group(one, score, dots, g, others, lone):
  %Equal.sym(Bool, K.peopled(L.followed(others, g), dots), False{}, L.one_short_group_spoils_the_rest(others, g, dots, lone)) : {Bool.and(K.clear(one, score), _) == False{} : Bool}
  and_false(K.clear(one, score))

def L.a_clear_split_counts(one, k, score, dots, clear, full):
  %Equal.sym(Bool, K.clear(one, score), True{}, clear) : {Bool.and(_, K.peopled(k, dots)) == True{} : Bool}
  full

# ---- Nothing counts.

law first_refused:
  for h: Bool
  for r: Bool
  for e: {Bool.and(Bool.not(h), r) == True{} : Bool}
  {h == False{} : Bool}
def first_refused(h, r, e):
  match h:
    case True{}:
      Empty.absurd({True{} == False{} : Bool}, clash(e))
    case False{}:
      {==}

law others_refused:
  for h: Bool
  for r: Bool
  for e: {Bool.and(Bool.not(h), r) == True{} : Bool}
  {r == True{} : Bool}
def others_refused(h, r, e):
  match h:
    case True{}:
      Empty.absurd({r == True{} : Bool}, clash(e))
    case False{}:
      e

law nothing_stands:
  for +splits: List<&2, K.Split>
  for +one: Nat
  for +none: {L.refused(splits, one) == True{} : Bool}
  {K.standing(splits, one) == [] : List<&2, K.Score>}
def nothing_stands(splits, one, none):
  match splits:
    case Nil{}:
      {==}
    case Con{+s, +rest}:
      %Equal.sym(Bool, K.holds(s, one), False{}, first_refused(K.holds(s, one), L.refused(rest, one), none)) : {K.keep(_, K.scored(s), K.standing(rest, one)) == [] : List<&2, K.Score>}
      nothing_stands(rest, one, others_refused(K.holds(s, one), L.refused(rest, one), none))

def L.no_split_means_one_group(splits, one, prior, none):
  %Equal.sym(List<&2, K.Score>, K.standing(splits, one), [], nothing_stands(splits, one, none)) : {K.choose(_, one, prior) == K.United{} : K.Verdict}
  {==}

# ---- What is shown counts.

law keep_listed:
  for h: Bool
  for +s: K.Score
  for +tail: List<&2, K.Score>
  for +k: Nat
  {L.listed(K.keep(h, s, tail), k) == Bool.or(Bool.and(h, Nat.is_eq(K.number(s), k)), L.listed(tail, k)) : Bool}
def keep_listed(h, s, tail, k):
  match h:
    case True{}:
      {==}
    case False{}:
      {==}

def L.what_stands_was_counted(splits, one, k):
  match splits:
    case Nil{}:
      {==}
    case Con{+s, +rest}:
      %Equal.sym(Bool, L.listed(K.keep(K.holds(s, one), K.scored(s), K.standing(rest, one)), k), Bool.or(Bool.and(K.holds(s, one), Nat.is_eq(K.number(K.scored(s)), k)), L.listed(K.standing(rest, one), k)), keep_listed(K.holds(s, one), K.scored(s), K.standing(rest, one), k)) : {_ == Bool.or(Bool.and(K.holds(s, one), Nat.is_eq(K.number(K.scored(s)), k)), L.counted(rest, one, k)) : Bool}
      %L.what_stands_was_counted(rest, one, k) : {Bool.or(Bool.and(K.holds(s, one), Nat.is_eq(K.number(K.scored(s)), k)), L.listed(K.standing(rest, one), k)) == Bool.or(Bool.and(K.holds(s, one), Nat.is_eq(K.number(K.scored(s)), k)), _) : Bool}
      {==}

law either_listed:
  for c: Bool
  for +a: Nat
  for +x: Nat
  for +b: Nat
  for +y: Nat
  for +r: List<&2, K.Score>
  for new: {Bool.or(Nat.is_eq(a, K.number(K.leader(r, K.Score{a, x}))), L.listed(r, K.number(K.leader(r, K.Score{a, x})))) == True{} : Bool}
  for old: {Bool.or(Nat.is_eq(b, K.number(K.leader(r, K.Score{b, y}))), L.listed(r, K.number(K.leader(r, K.Score{b, y})))) == True{} : Bool}
  {Bool.or(Nat.is_eq(b, K.number(K.leader(r, Bool.pick(K.Score, c, K.Score{a, x}, K.Score{b, y})))), Bool.or(Nat.is_eq(a, K.number(K.leader(r, Bool.pick(K.Score, c, K.Score{a, x}, K.Score{b, y})))), L.listed(r, K.number(K.leader(r, Bool.pick(K.Score, c, K.Score{a, x}, K.Score{b, y})))))) == True{} : Bool}
def either_listed(c, a, x, b, y, r, new, old):
  match c:
    case True{}:
      %Equal.sym(Bool, Bool.or(Nat.is_eq(a, K.number(K.leader(r, K.Score{a, x}))), L.listed(r, K.number(K.leader(r, K.Score{a, x})))), True{}, new) : {Bool.or(Nat.is_eq(b, K.number(K.leader(r, K.Score{a, x}))), _) == True{} : Bool}
      or_true(Nat.is_eq(b, K.number(K.leader(r, K.Score{a, x}))))
    case False{}:
      or_mid(Nat.is_eq(b, K.number(K.leader(r, K.Score{b, y}))), Nat.is_eq(a, K.number(K.leader(r, K.Score{b, y}))), L.listed(r, K.number(K.leader(r, K.Score{b, y}))), old)

def L.the_best_is_one_of_them(rest, s):
  match rest s:
    case Nil{} s:
      %Equal.sym(Bool, Nat.is_eq(K.number(s), K.number(s)), True{}, eq_refl(K.number(s))) : {Bool.or(_, False{}) == True{} : Bool}
      {==}
    case Con{K.Score{+a, +x}, +r} K.Score{+b, +y}:
      either_listed(Nat.is_lt(y, x), a, x, b, y, r, L.the_best_is_one_of_them(r, K.Score{a, x}), L.the_best_is_one_of_them(r, K.Score{b, y}))

law pick_some:
  for c: Bool
  for x: Nat
  for +m: Maybe<&2, Nat>
  for +l: Bool
  for e: {L.some(m) == l : Bool}
  {L.some(Bool.pick(Maybe<&2, Nat>, c, Some{x}, m)) == Bool.or(c, l) : Bool}
def pick_some(c, x, m, l, e):
  match c:
    case True{}:
      {==}
    case False{}:
      e

def L.only_a_listed_number_has_a_score(xs, k):
  match xs:
    case Nil{}:
      {==}
    case Con{K.Score{+j, +x}, +rest}:
      pick_some(Nat.is_eq(j, k), x, K.score_of(rest, k), L.listed(rest, k), L.only_a_listed_number_has_a_score(rest, k))

law picked_listed:
  for c: Bool
  for +k: Nat
  for +b: Nat
  for +xs: List<&2, K.Score>
  for ek: {L.listed(xs, k) == True{} : Bool}
  for eb: {L.listed(xs, b) == True{} : Bool}
  {L.listed(xs, Bool.pick(Nat, c, k, b)) == True{} : Bool}
def picked_listed(c, k, b, xs, ek, eb):
  match c:
    case True{}:
      ek
    case False{}:
      eb

def L.smoothing_picks_one_of_them(one, best, k, m, xs, eb, em):
  match best m:
    case K.Score{b, y} None{}:
      eb
    case K.Score{+b, +y} Some{+x}:
      picked_listed(K.steady(one, y, x), k, b, xs, Equal.sym(Bool, True{}, L.listed(xs, k), em), eb)

def L.the_choice_is_one_of_them(xs, one, prior):
  match xs prior:
    case Nil{} _:
      {==}
    case Con{+s, +rest} None{}:
      L.the_best_is_one_of_them(rest, s)
    case Con{+s, +rest} Some{+k}:
      L.smoothing_picks_one_of_them(one, K.leader(rest, s), k, K.score_of(s <> rest, k), s <> rest, L.the_best_is_one_of_them(rest, s), L.only_a_listed_number_has_a_score(s <> rest, k))

law within_shown:
  for +v: K.Verdict
  for +splits: List<&2, K.Split>
  for +one: Nat
  {L.within(v, K.standing(splits, one)) == L.shown(v, splits, one) : Bool}
def within_shown(v, splits, one):
  match v:
    case K.United{}:
      {==}
    case K.Divided{+k}:
      L.what_stands_was_counted(splits, one, k)

def L.only_a_split_that_counts_is_shown(splits, one, prior):
  %within_shown(K.settle(splits, one, prior), splits, one) : {_ == True{} : Bool}
  L.the_choice_is_one_of_them(K.standing(splits, one), one, prior)

# ---- The best score.

law rise:
  for +c: Bool
  for +a: Nat
  for +x: Nat
  for +b: Nat
  for +y: Nat
  for +r: List<&2, K.Score>
  for e: {Nat.is_lt(y, x) == c : Bool}
  for new: {Nat.is_le(x, L.points(K.leader(r, K.Score{a, x}))) == True{} : Bool}
  for old: {Nat.is_le(y, L.points(K.leader(r, K.Score{b, y}))) == True{} : Bool}
  {Nat.is_le(y, L.points(K.leader(r, Bool.pick(K.Score, c, K.Score{a, x}, K.Score{b, y})))) == True{} : Bool}
def rise(c, a, x, b, y, r, e, new, old):
  match c:
    case True{}:
      le_trans(y, x, L.points(K.leader(r, K.Score{a, x})), lt_true(y, x, e), new)
    case False{}:
      old

law rises:
  for +rest: List<&2, K.Score>
  for +best: K.Score
  {Nat.is_le(L.points(best), L.points(K.leader(rest, best))) == True{} : Bool}
def rises(rest, best):
  match rest best:
    case Nil{} best:
      le_refl(L.points(best))
    case Con{K.Score{+a, +x}, +r} K.Score{+b, +y}:
      rise(Nat.is_lt(y, x), a, x, b, y, r, {==}, rises(r, K.Score{a, x}), rises(r, K.Score{b, y}))

law top:
  for +c: Bool
  for +a: Nat
  for +x: Nat
  for +b: Nat
  for +y: Nat
  for +r: List<&2, K.Score>
  for e: {Nat.is_lt(y, x) == c : Bool}
  for new: {L.at_most(r, L.points(K.leader(r, K.Score{a, x}))) == True{} : Bool}
  for old: {L.at_most(r, L.points(K.leader(r, K.Score{b, y}))) == True{} : Bool}
  {Bool.and(Nat.is_le(x, L.points(K.leader(r, Bool.pick(K.Score, c, K.Score{a, x}, K.Score{b, y})))), L.at_most(r, L.points(K.leader(r, Bool.pick(K.Score, c, K.Score{a, x}, K.Score{b, y}))))) == True{} : Bool}
def top(c, a, x, b, y, r, e, new, old):
  match c:
    case True{}:
      both(Nat.is_le(x, L.points(K.leader(r, K.Score{a, x}))), L.at_most(r, L.points(K.leader(r, K.Score{a, x}))), rises(r, K.Score{a, x}), new)
    case False{}:
      both(Nat.is_le(x, L.points(K.leader(r, K.Score{b, y}))), L.at_most(r, L.points(K.leader(r, K.Score{b, y}))), le_trans(x, y, L.points(K.leader(r, K.Score{b, y})), lt_false(y, x, e), rises(r, K.Score{b, y})), old)

law tops:
  for +rest: List<&2, K.Score>
  for +best: K.Score
  {L.at_most(rest, L.points(K.leader(rest, best))) == True{} : Bool}
def tops(rest, best):
  match rest best:
    case Nil{} best:
      {==}
    case Con{K.Score{+a, +x}, +r} K.Score{+b, +y}:
      top(Nat.is_lt(y, x), a, x, b, y, r, {==}, tops(r, K.Score{a, x}), tops(r, K.Score{b, y}))

def L.the_best_score_wins(rest, first):
  both(Nat.is_le(L.points(first), L.points(K.leader(rest, first))), L.at_most(rest, L.points(K.leader(rest, first))), rises(rest, first), tops(rest, first))

def L.a_small_gain_changes_nothing(one, b, y, k, x, small):
  %Equal.sym(Bool, K.steady(one, y, x), True{}, small) : {Bool.pick(Nat, _, k, b) == k : Nat}
  {==}

def L.a_clear_gain_wins(one, b, y, k, x, large):
  %Equal.sym(Bool, K.steady(one, y, x), False{}, large) : {Bool.pick(Nat, _, k, b) == b : Nat}
  {==}

# ---- Two thirds.

def L.exactly_two_thirds_suffice(g, a, exact):
  %Equal.sym(Nat, Nat.mul(3n, g), Nat.mul(2n, 1n+a), exact) : {Bool.and(Nat.is_lt(0n, 1n+a), Nat.is_le(Nat.mul(2n, 1n+a), _)) == True{} : Bool}
  le_refl(Nat.mul(2n, 1n+a))

def L.less_does_not_suffice(g, a, less):
  %Equal.sym(Bool, Nat.is_le(Nat.mul(2n, a), Nat.mul(3n, g)), False{}, less) : {Bool.and(Nat.is_lt(0n, a), _) == False{} : Bool}
  and_false(Nat.is_lt(0n, a))

# ---- Everybody agrees.

law nothing_divided:
  for n: Nat
  {Nat.div(0n, n) == 0n : Nat}
def nothing_divided(n):
  match n:
    case 0n:
      {==}
    case 1n+p:
      {==}

law from_nothing:
  for +n: Nat
  {K.distance(n, 0n) == n : Nat}
def from_nothing(n):
  match n:
    case 0n:
      {==}
    case 1n+p:
      add_zero(1n+p)

def L.groups_that_agree_add_up_to_agreement(row):
  match row:
    case Nil{}:
      {==}
    case Con{L.Head{+p, +n}, +rest}:
      %Equal.sym(K.Answers, K.everybody(L.agreed(rest)), K.Answers{L.heads(rest), L.voices(rest), 0n, L.voices(rest)}, L.groups_that_agree_add_up_to_agreement(rest)) : {K.join(K.Answers{p, n, 0n, n}, _) == K.Answers{Nat.add(p, L.heads(rest)), Nat.add(n, L.voices(rest)), 0n, Nat.add(n, L.voices(rest))} : K.Answers}
      {==}

def L.agreement_has_no_differences(p, n, fine):
  %Equal.sym(Nat, Nat.add(n, 0n), n, add_zero(n)) : {Nat.div(Nat.mul(Nat.sub(Nat.mul(_, n), K.square(K.distance(n, 0n))), K.square(fine)), n) == 0n : Nat}
  %Equal.sym(Nat, K.distance(n, 0n), n, from_nothing(n)) : {Nat.div(Nat.mul(Nat.sub(Nat.mul(n, n), K.square(_)), K.square(fine)), n) == 0n : Nat}
  %Equal.sym(Nat, Nat.sub(Nat.mul(n, n), Nat.mul(n, n)), 0n, sub_self(Nat.mul(n, n))) : {Nat.div(Nat.mul(_, K.square(fine)), n) == 0n : Nat}
  nothing_divided(n)

law calm:
  for +row: List<&2, L.Head>
  for +fine: Nat
  {K.spread(K.everybody(L.agreed(row)), fine) == 0n : Nat}
def calm(row, fine):
  %Equal.sym(K.Answers, K.everybody(L.agreed(row)), K.Answers{L.heads(row), L.voices(row), 0n, L.voices(row)}, L.groups_that_agree_add_up_to_agreement(row)) : {K.spread(_, fine) == 0n : Nat}
  L.agreement_has_no_differences(L.heads(row), L.voices(row), fine)

def L.agreement_never_suffices(rows, fine, g):
  match rows:
    case Nil{}:
      {==}
    case Con{+row, +rest}:
      %Equal.sym(Nat, K.spread(K.everybody(L.agreed(row)), fine), 0n, calm(row, fine)) : {K.enough(K.shares(L.all_agreed(rest), fine, K.Shares{Nat.add(K.between(L.agreed(row), K.everybody(L.agreed(row)), fine), g), Nat.add(_, 0n)})) == False{} : Bool}
      L.agreement_never_suffices(rest, fine, Nat.add(K.between(L.agreed(row), K.everybody(L.agreed(row)), fine), g))

def L.unanimous_votes_are_one_group(rows, fine):
  L.agreement_never_suffices(rows, fine, 0n)

# ---- Like everybody.

law same_balance:
  for +x: Nat
  for +y: Nat
  for +m: Nat
  {Nat.add(Nat.mul(y, m), Nat.mul(m, x)) == Nat.add(Nat.mul(x, m), Nat.mul(m, y)) : Nat}
def same_balance(x, y, m):
  %mul_comm(x, m) : {Nat.add(Nat.mul(y, m), _) == Nat.add(Nat.mul(x, m), Nat.mul(m, y)) : Nat}
  %mul_comm(y, m) : {Nat.add(Nat.mul(y, m), Nat.mul(x, m)) == Nat.add(Nat.mul(x, m), _) : Nat}
  add_comm(Nat.mul(y, m), Nat.mul(x, m))

law no_distance:
  for +a: Nat
  {K.distance(a, a) == 0n : Nat}
def no_distance(a):
  %Equal.sym(Nat, Nat.sub(a, a), 0n, sub_self(a)) : {Nat.add(_, _) == 0n : Nat}
  {==}

def L.a_group_like_everybody_explains_nothing(t):
  match t:
    case K.Answers{q, +x, +y, +m}:
      %Equal.sym(Nat, Nat.add(Nat.mul(y, m), Nat.mul(m, x)), Nat.add(Nat.mul(x, m), Nat.mul(m, y)), same_balance(x, y, m)) : {K.distance(Nat.add(Nat.mul(x, m), Nat.mul(m, y)), _) == 0n : Nat}
      no_distance(Nat.add(Nat.mul(x, m), Nat.mul(m, y)))

# ---- Both directions.

law distance_comm:
  for +x: Nat
  for +y: Nat
  {K.distance(x, y) == K.distance(y, x) : Nat}
def distance_comm(x, y):
  add_comm(Nat.sub(x, y), Nat.sub(y, x))

law join_flipped:
  for c: K.Answers
  for e: K.Answers
  {K.join(L.flipped(c), L.flipped(e)) == L.flipped(K.join(c, e)) : K.Answers}
def join_flipped(c, e):
  match c e:
    case K.Answers{p, a, d, n} K.Answers{q, x, y, m}:
      {==}

def L.a_total_turns_round_with_its_groups(row):
  match row:
    case Nil{}:
      {==}
    case Con{+c, +rest}:
      %Equal.sym(K.Answers, K.everybody(L.flipped_row(rest)), L.flipped(K.everybody(rest)), L.a_total_turns_round_with_its_groups(rest)) : {K.join(L.flipped(c), _) == L.flipped(K.join(c, K.everybody(rest))) : K.Answers}
      join_flipped(c, K.everybody(rest))

def L.a_group_stands_as_far_apart(c, t, fine):
  match c t:
    case K.Answers{+p, +a, +d, +n} K.Answers{+q, +x, +y, +m}:
      %distance_comm(Nat.add(Nat.mul(d, m), Nat.mul(n, x)), Nat.add(Nat.mul(a, m), Nat.mul(n, y))) : {K.apart(K.Answers{p, d, a, n}, K.Answers{q, y, x, m}, fine) == K.share(K.square(K.share(Nat.mul(_, fine), m)), p) : Nat}
      {==}

def L.the_groups_stand_as_far_apart(row, t, fine):
  match row:
    case Nil{}:
      {==}
    case Con{+c, +rest}:
      %Equal.sym(Nat, K.apart(L.flipped(c), L.flipped(t), fine), K.apart(c, t, fine), L.a_group_stands_as_far_apart(c, t, fine)) : {Nat.add(_, K.between(L.flipped_row(rest), L.flipped(t), fine)) == Nat.add(K.apart(c, t, fine), K.between(rest, t, fine)) : Nat}
      %L.the_groups_stand_as_far_apart(rest, t, fine) : {Nat.add(K.apart(c, t, fine), K.between(L.flipped_row(rest), L.flipped(t), fine)) == Nat.add(K.apart(c, t, fine), _) : Nat}
      {==}

def L.the_differences_stay(t, fine):
  match t:
    case K.Answers{p, +x, +y, +m}:
      %Equal.sym(Nat, Nat.add(y, x), Nat.add(x, y), add_comm(y, x)) : {Nat.div(Nat.mul(Nat.sub(Nat.mul(_, m), K.square(K.distance(y, x))), K.square(fine)), m) == Nat.div(Nat.mul(Nat.sub(Nat.mul(Nat.add(x, y), m), K.square(K.distance(x, y))), K.square(fine)), m) : Nat}
      %Equal.sym(Nat, K.distance(y, x), K.distance(x, y), distance_comm(y, x)) : {Nat.div(Nat.mul(Nat.sub(Nat.mul(Nat.add(x, y), m), K.square(_)), K.square(fine)), m) == Nat.div(Nat.mul(Nat.sub(Nat.mul(Nat.add(x, y), m), K.square(K.distance(x, y))), K.square(fine)), m) : Nat}
      {==}

def L.a_statement_counts_the_same(row, fine, acc):
  match acc:
    case K.Shares{+g, +a}:
      %Equal.sym(K.Answers, K.everybody(L.flipped_row(row)), L.flipped(K.everybody(row)), L.a_total_turns_round_with_its_groups(row)) : {K.Shares{Nat.add(K.between(L.flipped_row(row), _, fine), g), Nat.add(K.spread(_, fine), a)} == K.statement(row, fine, K.Shares{g, a}) : K.Shares}
      %Equal.sym(Nat, K.between(L.flipped_row(row), L.flipped(K.everybody(row)), fine), K.between(row, K.everybody(row), fine), L.the_groups_stand_as_far_apart(row, K.everybody(row), fine)) : {K.Shares{Nat.add(_, g), Nat.add(K.spread(L.flipped(K.everybody(row)), fine), a)} == K.statement(row, fine, K.Shares{g, a}) : K.Shares}
      %Equal.sym(Nat, K.spread(L.flipped(K.everybody(row)), fine), K.spread(K.everybody(row), fine), L.the_differences_stay(K.everybody(row), fine)) : {K.Shares{Nat.add(K.between(row, K.everybody(row), fine), g), Nat.add(_, a)} == K.statement(row, fine, K.Shares{g, a}) : K.Shares}
      {==}

def L.the_sums_stay(rows, fine, acc):
  match rows:
    case Nil{}:
      {==}
    case Con{+row, +rest}:
      %Equal.sym(K.Shares, K.statement(L.flipped_row(row), fine, acc), K.statement(row, fine, acc), L.a_statement_counts_the_same(row, fine, acc)) : {K.shares(L.flipped_rows(rest), fine, _) == K.shares(rest, fine, K.statement(row, fine, acc)) : K.Shares}
      L.the_sums_stay(rest, fine, K.statement(row, fine, acc))

def L.both_directions_weigh_the_same(rows, fine):
  %Equal.sym(K.Shares, K.shares(L.flipped_rows(rows), fine, K.Shares{0n, 0n}), K.shares(rows, fine, K.Shares{0n, 0n}), L.the_sums_stay(rows, fine, K.Shares{0n, 0n})) : {K.enough(_) == K.explained(rows, fine) : Bool}
  {==}

# ---- Rounding.

law le_drop:
  for +p: Nat
  for +a: Nat
  for +b: Nat
  for e: {Nat.is_le(Nat.add(p, a), Nat.add(p, b)) == True{} : Bool}
  {Nat.is_le(a, b) == True{} : Bool}
def le_drop(p, a, b, e):
  match p:
    case 0n:
      e
    case 1n+q:
      le_drop(q, a, b, e)

law covers:
  for +n: Nat
  for +m: Nat
  for +d: Nat
  for +r: Nat
  {Nat.is_le(Nat.add(n, Nat.add(r, Nat.mul(d, 1n+Nat.add(r, m)))), Nat.add(Nat.mul(Nat.div.go(Nat.divmod.go(n, m, d, r)), 1n+Nat.add(r, m)), Nat.add(r, m))) == True{} : Bool}
def covers(n, m, d, r):
  match n m:
    case 0n m:
      %add_swap(r, Nat.mul(d, 1n+Nat.add(r, m)), m) : {Nat.is_le(Nat.add(r, Nat.mul(d, 1n+Nat.add(r, m))), _) == True{} : Bool}
      le_add_left(r, Nat.mul(d, 1n+Nat.add(r, m)), Nat.add(Nat.mul(d, 1n+Nat.add(r, m)), m), le_add(Nat.mul(d, 1n+Nat.add(r, m)), m))
    case 1n+np 0n:
      %Equal.sym(Nat, Nat.add(r, 0n), r, add_zero(r)) : {Nat.is_le(1n+Nat.add(np, Nat.add(r, Nat.mul(d, 1n+_))), Nat.add(Nat.mul(Nat.div.go(Nat.divmod.go(np, r, 1n+d, 0n)), 1n+_), _)) == True{} : Bool}
      %add_succ(np, Nat.add(r, Nat.mul(d, 1n+r))) : {Nat.is_le(_, Nat.add(Nat.mul(Nat.div.go(Nat.divmod.go(np, r, 1n+d, 0n)), 1n+r), r)) == True{} : Bool}
      covers(np, r, 1n+d, 0n)
    case 1n+np 1n+mp:
      %Equal.sym(Nat, Nat.add(r, 1n+mp), 1n+Nat.add(r, mp), add_succ(r, mp)) : {Nat.is_le(1n+Nat.add(np, Nat.add(r, Nat.mul(d, 1n+_))), Nat.add(Nat.mul(Nat.div.go(Nat.divmod.go(np, mp, d, 1n+r)), 1n+_), _)) == True{} : Bool}
      %add_succ(np, Nat.add(r, Nat.mul(d, 2n+Nat.add(r, mp)))) : {Nat.is_le(_, Nat.add(Nat.mul(Nat.div.go(Nat.divmod.go(np, mp, d, 1n+r)), 2n+Nat.add(r, mp)), 1n+Nat.add(r, mp))) == True{} : Bool}
      covers(np, mp, d, 1n+r)

law raised:
  for +a: Nat
  for +p: Nat
  {Nat.is_le(Nat.add(p, a), Nat.add(p, Nat.mul(Nat.div(Nat.add(a, p), 1n+p), 1n+p))) == True{} : Bool}
def raised(a, p):
  %add_comm(a, p) : {Nat.is_le(_, Nat.add(p, Nat.mul(Nat.div(Nat.add(a, p), 1n+p), 1n+p))) == True{} : Bool}
  %add_comm(Nat.mul(Nat.div(Nat.add(a, p), 1n+p), 1n+p), p) : {Nat.is_le(Nat.add(a, p), _) == True{} : Bool}
  %add_zero(Nat.add(a, p)) : {Nat.is_le(_, Nat.add(Nat.mul(Nat.div(Nat.add(a, p), 1n+p), 1n+p), p)) == True{} : Bool}
  covers(Nat.add(a, p), p, 0n, 0n)

def L.a_share_is_never_too_small(a, p):
  le_drop(p, a, Nat.mul(Nat.div(Nat.add(a, p), 1n+p), 1n+p), raised(a, p))

def L.the_whole_is_never_too_large(people, x, y, m, fine):
  shares_fit(m, Nat.mul(Nat.sub(Nat.mul(Nat.add(x, y), m), K.square(K.distance(x, y))), K.square(fine)))

def L.statements_can_be_read_in_parts(xs, ys, fine, acc):
  match xs:
    case Nil{}:
      {==}
    case Con{+row, +rest}:
      L.statements_can_be_read_in_parts(rest, ys, fine, K.statement(row, fine, acc))
