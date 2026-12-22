import Base
import ./LAWS.bend as L
import ./kernel.bend as K

# ---- An impossible case: a branch whose hypothesis says False is True.

def Never(b: Bool) -> Type:
  match b:
    case False{}:
      Unit
    case True{}:
      Empty

law clash:
  for +h: {False{} == True{} : Bool}
  Empty
def clash(h):
  %h : Never(_)
  Unit{}

def boom(-A: Type, e: Empty) -> A:
  match e:

# ---- Truth values.

law both_true:
  for +a: Bool
  for +b: Bool
  for +ha: {a == True{} : Bool}
  for +hb: {b == True{} : Bool}
  {Bool.and(a, b) == True{} : Bool}
def both_true(a, b, ha, hb):
  match a:
    case True{}:
      hb
    case False{}:
      boom({False{} == True{} : Bool}, clash(ha))

law and_left:
  for +a: Bool
  for +b: Bool
  for +h: {Bool.and(a, b) == True{} : Bool}
  {a == True{} : Bool}
def and_left(a, b, h):
  match a:
    case True{}:
      {==}
    case False{}:
      h

law and_right:
  for +a: Bool
  for +b: Bool
  for +h: {Bool.and(a, b) == True{} : Bool}
  {b == True{} : Bool}
def and_right(a, b, h):
  match a:
    case True{}:
      h
    case False{}:
      boom({b == True{} : Bool}, clash(h))

law and_false:
  for +a: Bool
  {Bool.and(a, False{}) == False{} : Bool}
def and_false(a):
  match a:
    case True{}:
      {==}
    case False{}:
      {==}

law and_and_false:
  for +a: Bool
  for +b: Bool
  {Bool.and(a, Bool.and(b, False{})) == False{} : Bool}
def and_and_false(a, b):
  match a b:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} True{}:
      {==}
    case False{} False{}:
      {==}

law not_ge:
  for +c: Cmp
  for +h: {Cmp.is_lt(c) == True{} : Bool}
  {Cmp.is_ge(c) == False{} : Bool}
def not_ge(c, h):
  match c:
    case LT{}:
      {==}
    case EQ{}:
      boom({True{} == False{} : Bool}, clash(h))
    case GT{}:
      boom({True{} == False{} : Bool}, clash(h))

# ---- Whole numbers.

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

law sub_zero:
  for +a: Nat
  {Nat.sub(a, 0n) == a : Nat}
def sub_zero(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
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

law ge_zero:
  for +a: Nat
  {Nat.is_ge(a, 0n) == True{} : Bool}
def ge_zero(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
      {==}

law ge_succ:
  for +a: Nat
  {Nat.is_ge(1n+a, a) == True{} : Bool}
def ge_succ(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
      ge_succ(p)

law le_zero:
  for +a: Nat
  {Nat.is_le(0n, a) == True{} : Bool}
def le_zero(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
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

law le_succ:
  for +a: Nat
  {Nat.is_le(a, 1n+a) == True{} : Bool}
def le_succ(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
      le_succ(p)

law le_step:
  for +a: Nat
  for +b: Nat
  for +h: {Nat.is_le(a, b) == True{} : Bool}
  {Nat.is_le(a, 1n+b) == True{} : Bool}
def le_step(a, b, h):
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      {==}
    case 1n+ap 0n:
      boom({Nat.is_le(1n+ap, 1n) == True{} : Bool}, clash(h))
    case 1n+ap 1n+bp:
      le_step(ap, bp, h)

law le_add:
  for +a: Nat
  for +b: Nat
  {Nat.is_le(a, Nat.add(a, b)) == True{} : Bool}
def le_add(a, b):
  match a:
    case 0n:
      le_zero(b)
    case 1n+p:
      le_add(p, b)

law le_under:
  for +c: Nat
  for +a: Nat
  for +b: Nat
  for +h: {Nat.is_le(a, b) == True{} : Bool}
  {Nat.is_le(Nat.add(c, a), Nat.add(c, b)) == True{} : Bool}
def le_under(c, a, b, h):
  match c:
    case 0n:
      h
    case 1n+p:
      le_under(p, a, b, h)

law min_le_l:
  for +a: Nat
  for +b: Nat
  {Nat.is_le(Nat.min(a, b), a) == True{} : Bool}
def min_le_l(a, b):
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      {==}
    case 1n+ap 0n:
      {==}
    case 1n+ap 1n+bp:
      min_le_l(ap, bp)

# ---- Budgets.

law deal_length:
  for +k: Nat
  for +extra: Nat
  for +q: Nat
  {List.length(&2, Nat, K.deal(k, extra, q)) == k : Nat}
def deal_length(k, extra, q):
  match k extra:
    case 0n _:
      {==}
    case 1n+p 0n:
      %deal_length(p, 0n, q) : {1n+List.length(&2, Nat, K.deal(p, 0n, q)) == 1n+_ : Nat}
      {==}
    case 1n+p 1n+e:
      %deal_length(p, e, q) : {1n+List.length(&2, Nat, K.deal(p, e, q)) == 1n+_ : Nat}
      {==}

def L.there_is_one_budget_for_each_slot(n, k):
  match k:
    case 0n:
      {==}
    case 1n+p:
      deal_length(1n+p, Nat.mod(n, 1n+p), Nat.div(n, 1n+p))

law deal_level:
  for +k: Nat
  for +extra: Nat
  for +q: Nat
  {L.level(K.deal(k, extra, q), q) == True{} : Bool}
def deal_level(k, extra, q):
  match k extra:
    case 0n _:
      {==}
    case 1n+p 0n:
      both_true(Bool.and(Nat.is_ge(q, q), Nat.is_le(q, 1n+q)), L.level(K.deal(p, 0n, q), q), both_true(Nat.is_ge(q, q), Nat.is_le(q, 1n+q), Nat.ge_refl(q), le_succ(q)), deal_level(p, 0n, q))
    case 1n+p 1n+e:
      both_true(Bool.and(Nat.is_ge(1n+q, q), Nat.is_le(q, q)), L.level(K.deal(p, e, q), q), both_true(Nat.is_ge(1n+q, q), Nat.is_le(q, q), ge_succ(q), le_refl(q)), deal_level(p, e, q))

def L.budgets_differ_by_at_most_one(n, k):
  match k:
    case 0n:
      {==}
    case 1n+p:
      deal_level(1n+p, Nat.mod(n, 1n+p), Nat.div(n, 1n+p))

# ---- The budgets add up. Base divides by counting, so the proof follows its counter:
# what the finished division deals out is what is left to count plus what the counter
# has dealt so far.

def Rem(n: Nat, m: Nat, d: Nat, r: Nat) -> Nat:
  Nat.mod.go(Nat.divmod.go(n, m, d, r))

def Quo(n: Nat, m: Nat, d: Nat, r: Nat) -> Nat:
  Nat.div.go(Nat.divmod.go(n, m, d, r))

law deal_nothing:
  for +k: Nat
  {L.sum(K.deal(k, 0n, 0n)) == 0n : Nat}
def deal_nothing(k):
  match k:
    case 0n:
      {==}
    case 1n+p:
      deal_nothing(p)

# A full round of extras is one more for everybody.
law deal_round:
  for +r: Nat
  for +d: Nat
  {1n+L.sum(K.deal(1n+r, r, d)) == L.sum(K.deal(1n+r, 0n, 1n+d)) : Nat}
def deal_round(r, d):
  match r:
    case 0n:
      {==}
    case 1n+rp:
      %deal_round(rp, d) : {2n+Nat.add(d, L.sum(K.deal(1n+rp, rp, d))) == 1n+Nat.add(d, _) : Nat}
      %add_succ(d, L.sum(K.deal(1n+rp, rp, d))) : {1n+_ == 1n+Nat.add(d, 1n+L.sum(K.deal(1n+rp, rp, d))) : Nat}
      {==}

# One more extra is one more participant, while slots remain for it.
law deal_extra:
  for +r: Nat
  for +j: Nat
  for +d: Nat
  {L.sum(K.deal(Nat.add(r, 2n+j), 1n+r, d)) == 1n+L.sum(K.deal(Nat.add(r, 2n+j), r, d)) : Nat}
def deal_extra(r, j, d):
  match r:
    case 0n:
      {==}
    case 1n+rp:
      %add_succ(d, L.sum(K.deal(Nat.add(rp, 2n+j), rp, d))) : {1n+Nat.add(d, L.sum(K.deal(Nat.add(rp, 2n+j), 1n+rp, d))) == 1n+_ : Nat}
      %deal_extra(rp, j, d) : {1n+Nat.add(d, L.sum(K.deal(Nat.add(rp, 2n+j), 1n+rp, d))) == 1n+Nat.add(d, _) : Nat}
      {==}

law slots_shape:
  for +m: Nat
  for +r: Nat
  {Nat.add(r, 2n+m) == 2n+Nat.add(m, r) : Nat}
def slots_shape(m, r):
  %add_comm(r, m) : {Nat.add(r, 2n+m) == 2n+_ : Nat}
  %add_succ(r, m) : {Nat.add(r, 2n+m) == 1n+_ : Nat}
  add_succ(r, 1n+m)

law deal_step:
  for +m: Nat
  for +r: Nat
  for +d: Nat
  {L.sum(K.deal(2n+Nat.add(m, r), 1n+r, d)) == 1n+L.sum(K.deal(2n+Nat.add(m, r), r, d)) : Nat}
def deal_step(m, r, d):
  %slots_shape(m, r) : {L.sum(K.deal(_, 1n+r, d)) == 1n+L.sum(K.deal(_, r, d)) : Nat}
  deal_extra(r, m, d)

law division_deals_everybody:
  for +n: Nat
  for +m: Nat
  for +d: Nat
  for +r: Nat
  {L.sum(K.deal(1n+Nat.add(m, r), Rem(n, m, d, r), Quo(n, m, d, r))) == Nat.add(n, L.sum(K.deal(1n+Nat.add(m, r), r, d))) : Nat}
def division_deals_everybody(n, m, d, r):
  match n:
    case 0n:
      {==}
    case 1n+np:
      match m:
        case 0n:
          %add_succ(np, L.sum(K.deal(1n+r, r, d))) : {L.sum(K.deal(1n+r, Rem(np, r, 1n+d, 0n), Quo(np, r, 1n+d, 0n))) == _ : Nat}
          %Equal.sym(Nat, 1n+L.sum(K.deal(1n+r, r, d)), L.sum(K.deal(1n+r, 0n, 1n+d)), deal_round(r, d)) : {L.sum(K.deal(1n+r, Rem(np, r, 1n+d, 0n), Quo(np, r, 1n+d, 0n))) == Nat.add(np, _) : Nat}
          %add_zero(r) : {L.sum(K.deal(1n+_, Rem(np, r, 1n+d, 0n), Quo(np, r, 1n+d, 0n))) == Nat.add(np, L.sum(K.deal(1n+_, 0n, 1n+d))) : Nat}
          division_deals_everybody(np, r, 1n+d, 0n)
        case 1n+mp:
          %add_succ(np, L.sum(K.deal(2n+Nat.add(mp, r), r, d))) : {L.sum(K.deal(2n+Nat.add(mp, r), Rem(np, mp, d, 1n+r), Quo(np, mp, d, 1n+r))) == _ : Nat}
          %deal_step(mp, r, d) : {L.sum(K.deal(2n+Nat.add(mp, r), Rem(np, mp, d, 1n+r), Quo(np, mp, d, 1n+r))) == Nat.add(np, _) : Nat}
          %add_succ(mp, r) : {L.sum(K.deal(1n+_, Rem(np, mp, d, 1n+r), Quo(np, mp, d, 1n+r))) == Nat.add(np, L.sum(K.deal(1n+_, 1n+r, d))) : Nat}
          division_deals_everybody(np, mp, d, 1n+r)

def L.budgets_add_up_to_the_participants(n, k):
  %add_zero(n) : {L.sum(K.deal(1n+k, Rem(n, k, 0n, 0n), Quo(n, k, 0n, 0n))) == _ : Nat}
  %deal_nothing(1n+k) : {L.sum(K.deal(1n+k, Rem(n, k, 0n, 0n), Quo(n, k, 0n, 0n))) == Nat.add(n, _) : Nat}
  %add_zero(k) : {L.sum(K.deal(1n+_, Rem(n, k, 0n, 0n), Quo(n, k, 0n, 0n))) == Nat.add(n, L.sum(K.deal(1n+_, 0n, 0n))) : Nat}
  division_deals_everybody(n, k, 0n, 0n)

def L.every_slot_is_dealt_a_budget(k, extra, q):
  deal_length(k, extra, q)

def L.every_budget_dealt_is_level(k, extra, q):
  deal_level(k, extra, q)

law min_zero:
  for +a: Nat
  {Nat.min(a, 0n) == 0n : Nat}
def min_zero(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
      {==}

def L.the_budgets_dealt_add_up(k, extra, q):
  match k extra:
    case 0n _:
      {==}
    case 1n+p 0n:
      %Equal.sym(Nat, Nat.add(Nat.add(q, Nat.mul(p, q)), 0n), Nat.add(q, Nat.add(Nat.mul(p, q), 0n)), add_assoc(q, Nat.mul(p, q), 0n)) : {Nat.add(q, L.sum(K.deal(p, 0n, q))) == _ : Nat}
      %min_zero(p) : {Nat.add(q, L.sum(K.deal(p, 0n, q))) == Nat.add(q, Nat.add(Nat.mul(p, q), _)) : Nat}
      %L.the_budgets_dealt_add_up(p, 0n, q) : {Nat.add(q, L.sum(K.deal(p, 0n, q))) == Nat.add(q, _) : Nat}
      {==}
    case 1n+p 1n+e:
      %Equal.sym(Nat, Nat.add(Nat.add(q, Nat.mul(p, q)), 1n+Nat.min(p, e)), 1n+Nat.add(Nat.add(q, Nat.mul(p, q)), Nat.min(p, e)), add_succ(Nat.add(q, Nat.mul(p, q)), Nat.min(p, e))) : {1n+Nat.add(q, L.sum(K.deal(p, e, q))) == _ : Nat}
      %Equal.sym(Nat, Nat.add(Nat.add(q, Nat.mul(p, q)), Nat.min(p, e)), Nat.add(q, Nat.add(Nat.mul(p, q), Nat.min(p, e))), add_assoc(q, Nat.mul(p, q), Nat.min(p, e))) : {1n+Nat.add(q, L.sum(K.deal(p, e, q))) == 1n+_ : Nat}
      %L.the_budgets_dealt_add_up(p, e, q) : {1n+Nat.add(q, L.sum(K.deal(p, e, q))) == 1n+Nat.add(q, _) : Nat}
      {==}

def L.dividing_loses_nobody(n, k):
  %L.the_budgets_dealt_add_up(1n+k, Nat.mod(n, 1n+k), Nat.div(n, 1n+k)) : {_ == n : Nat}
  L.budgets_add_up_to_the_participants(n, k)

# ---- The shortlist.

def L.the_seen_floor_is_at_least_four(n):
  ge_zero(Nat.min(16n, Nat.sub(Nat.div(9n+n, 10n), 4n)))

def L.the_seen_floor_is_at_most_twenty(n):
  min_le_l(16n, Nat.sub(Nat.div(9n+n, 10n), 4n))

def L.fewer_than_four_participants_list_nothing(crowd, share, most, least, cols, h):
  %Equal.sym(Bool, Nat.is_ge(crowd, 4n), False{}, not_ge(Nat.cmp(crowd, 4n), h)) : {K.listed(_, K.Rule{crowd, share, most, least}, cols) == [] : List<&2, K.Stance>}
  {==}

def L.a_statement_too_few_saw_is_not_contested(crowd, share, most, least, col, sid, allowed, agrees, disagrees, seen, h):
  %Equal.sym(Bool, Nat.is_ge(seen, K.floor(crowd)), False{}, not_ge(Nat.cmp(seen, K.floor(crowd)), h)) : {Bool.and(K.reaches(Nat.min(agrees, disagrees), seen, share), Bool.and(allowed, _)) == False{} : Bool}
  and_and_false(K.reaches(Nat.min(agrees, disagrees), seen, share), allowed)

def L.a_statement_that_is_not_allowed_is_not_contested(r, col, sid, agrees, disagrees, seen):
  match r:
    case K.Rule{crowd, share, most, least}:
      and_false(K.reaches(Nat.min(agrees, disagrees), seen, share))

def L.a_statement_nobody_agrees_with_is_not_contested(crowd, top, bottom, most, least, col, sid, allowed, disagrees, seen):
  {==}

def L.a_statement_nobody_disagrees_with_is_not_contested(crowd, top, bottom, most, least, col, sid, allowed, agrees, seen):
  match agrees:
    case 0n:
      {==}
    case 1n+p:
      {==}

law place_fit:
  for +first: Bool
  for +x: K.Column
  for +y: K.Column
  for +rest: List<&2, K.Column>
  for +later: List<&2, K.Column>
  for +r: K.Rule
  for +hx: {K.contested(r, x) == True{} : Bool}
  for +hy: {K.contested(r, y) == True{} : Bool}
  for +hrest: {L.all_contested(rest, r) == True{} : Bool}
  for +hlater: {L.all_contested(later, r) == True{} : Bool}
  {L.all_contested(K.place(first, x, y, rest, later), r) == True{} : Bool}
def place_fit(first, x, y, rest, later, r, hx, hy, hrest, hlater):
  match first:
    case True{}:
      both_true(K.contested(r, x), Bool.and(K.contested(r, y), L.all_contested(rest, r)), hx, both_true(K.contested(r, y), L.all_contested(rest, r), hy, hrest))
    case False{}:
      both_true(K.contested(r, y), L.all_contested(later, r), hy, hlater)

law insert_fit:
  for +ys: List<&2, K.Column>
  for +x: K.Column
  for +r: K.Rule
  for +hx: {K.contested(r, x) == True{} : Bool}
  for +h: {L.all_contested(ys, r) == True{} : Bool}
  {L.all_contested(K.insert(ys, x), r) == True{} : Bool}
def insert_fit(ys, x, r, hx, h):
  match ys:
    case Nil{}:
      both_true(K.contested(r, x), True{}, hx, {==})
    case Con{y, rest}:
      place_fit(K.ahead(x, y), x, y, rest, K.insert(rest, x), r, hx, and_left(K.contested(r, y), L.all_contested(rest, r), h), and_right(K.contested(r, y), L.all_contested(rest, r), h), insert_fit(rest, x, r, hx, and_right(K.contested(r, y), L.all_contested(rest, r), h)))

law first_fit:
  for +n: Nat
  for +xs: List<&2, K.Column>
  for +r: K.Rule
  for +h: {L.all_contested(xs, r) == True{} : Bool}
  {L.all_contested(K.first(n, xs), r) == True{} : Bool}
def first_fit(n, xs, r, h):
  match n xs:
    case 0n _:
      {==}
    case 1n+p Nil{}:
      {==}
    case 1n+p Con{x, rest}:
      both_true(K.contested(r, x), L.all_contested(K.first(p, rest), r), and_left(K.contested(r, x), L.all_contested(rest, r), h), first_fit(p, rest, r, and_right(K.contested(r, x), L.all_contested(rest, r), h)))

law keep_fit:
  for +ok: Bool
  for +r: K.Rule
  for +c: K.Column
  for +best: List<&2, K.Column>
  for +e: {ok == K.contested(r, c) : Bool}
  for +h: {L.all_contested(best, r) == True{} : Bool}
  {L.all_contested(K.keep(ok, r, c, best), r) == True{} : Bool}
def keep_fit(ok, r, c, best, e, h):
  match ok:
    case False{}:
      h
    case True{}:
      first_fit(K.most(r), K.insert(best, c), r, insert_fit(best, c, r, Equal.sym(Bool, True{}, K.contested(r, c), e), h))

law scan_fit:
  for +cols: List<&2, K.Column>
  for +r: K.Rule
  for +best: List<&2, K.Column>
  for +h: {L.all_contested(best, r) == True{} : Bool}
  {L.all_contested(K.scan(cols, r, best), r) == True{} : Bool}
def scan_fit(cols, r, best, h):
  match cols:
    case Nil{}:
      h
    case Con{c, rest}:
      scan_fit(rest, r, K.keep(K.contested(r, c), r, c, best), keep_fit(K.contested(r, c), r, c, best, {==}, h))

law admit_sound:
  for +ok: Bool
  for +c: K.Column
  for +agree: Bool
  for +rest: List<&2, K.Stance>
  for +r: K.Rule
  for +e: {ok == Nat.is_ge(K.support(K.Stance{c, agree}), K.least(r)) : Bool}
  for +hc: {K.contested(r, c) == True{} : Bool}
  for +hrest: {L.all_sound(rest, r) == True{} : Bool}
  {L.all_sound(K.admit(ok, K.Stance{c, agree}, rest), r) == True{} : Bool}
def admit_sound(ok, c, agree, rest, r, e, hc, hrest):
  match ok:
    case False{}:
      hrest
    case True{}:
      both_true(L.sound(r, K.Stance{c, agree}), L.all_sound(rest, r), both_true(K.contested(r, c), Nat.is_ge(K.support(K.Stance{c, agree}), K.least(r)), hc, Equal.sym(Bool, True{}, Nat.is_ge(K.support(K.Stance{c, agree}), K.least(r)), e)), hrest)

law sides_sound:
  for +cs: List<&2, K.Column>
  for +r: K.Rule
  for +h: {L.all_contested(cs, r) == True{} : Bool}
  {L.all_sound(K.sides(cs, K.least(r)), r) == True{} : Bool}
def sides_sound(cs, r, h):
  match cs:
    case Nil{}:
      {==}
    case Con{c, rest}:
      admit_sound(Nat.is_ge(K.support(K.Stance{c, True{}}), K.least(r)), c, True{}, K.side(K.Stance{c, False{}}, K.least(r), K.sides(rest, K.least(r))), r, {==}, and_left(K.contested(r, c), L.all_contested(rest, r), h), admit_sound(Nat.is_ge(K.support(K.Stance{c, False{}}), K.least(r)), c, False{}, K.sides(rest, K.least(r)), r, {==}, and_left(K.contested(r, c), L.all_contested(rest, r), h), sides_sound(rest, r, and_right(K.contested(r, c), L.all_contested(rest, r), h))))

law listed_sound:
  for +ok: Bool
  for +r: K.Rule
  for +cols: List<&2, K.Column>
  {L.all_sound(K.listed(ok, r, cols), r) == True{} : Bool}
def listed_sound(ok, r, cols):
  match ok:
    case False{}:
      {==}
    case True{}:
      sides_sound(K.scan(cols, r, []), r, scan_fit(cols, r, [], {==}))

def L.an_empty_list_is_ready(r):
  {==}

def L.a_contested_statement_keeps_the_list_ready(ys, x, r, hx, h):
  insert_fit(ys, x, r, hx, h)

def L.cutting_the_list_keeps_it_ready(n, xs, r, h):
  first_fit(n, xs, r, h)

def L.reading_the_table_keeps_the_list_ready(cols, r, best, h):
  scan_fit(cols, r, best, h)

def L.both_sides_of_a_ready_list_are_sound(cs, r, h):
  sides_sound(cs, r, h)

def L.the_lower_id_comes_first():
  {==}

def L.every_listed_stance_is_contested_and_supported(r, cols):
  listed_sound(K.quorum(K.crowd(r)), r, cols)

# ---- Orders. Naming two things the other way round turns every comparison around.

def Flip(c: Cmp) -> Cmp:
  match c:
    case LT{}:
      GT{}
    case EQ{}:
      EQ{}
    case GT{}:
      LT{}

def Lt2(c: Cmp, d: Cmp) -> Bool:
  Bool.and(Cmp.is_lt(c), Cmp.is_lt(d))

law flip_cmp:
  for +a: Nat
  for +b: Nat
  {Flip(Nat.cmp(a, b)) == Nat.cmp(b, a) : Cmp}
def flip_cmp(a, b):
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      {==}
    case 1n+ap 0n:
      {==}
    case 1n+ap 1n+bp:
      flip_cmp(ap, bp)

law flip_then:
  for +c: Cmp
  for +d: Cmp
  {Flip(K.then(c, d)) == K.then(Flip(c), Flip(d)) : Cmp}
def flip_then(c, d):
  match c:
    case LT{}:
      {==}
    case EQ{}:
      {==}
    case GT{}:
      {==}

law flip_poles:
  for +a: Bool
  for +b: Bool
  {Flip(K.poles(a, b)) == K.poles(b, a) : Cmp}
def flip_poles(a, b):
  match a b:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} True{}:
      {==}
    case False{} False{}:
      {==}

law lt_flip:
  for +c: Cmp
  {Lt2(c, Flip(c)) == False{} : Bool}
def lt_flip(c):
  match c:
    case LT{}:
      {==}
    case EQ{}:
      {==}
    case GT{}:
      {==}

law gt_flip:
  for +c: Cmp
  {Bool.and(Cmp.is_gt(c), Cmp.is_gt(Flip(c))) == False{} : Bool}
def gt_flip(c):
  match c:
    case LT{}:
      {==}
    case EQ{}:
      {==}
    case GT{}:
      {==}

law flip_rate:
  for +x: K.Column
  for +y: K.Column
  {Flip(K.rate(x, y)) == K.rate(y, x) : Cmp}
def flip_rate(x, y):
  flip_cmp(Nat.mul(K.minority(y), K.seen(x)), Nat.mul(K.minority(x), K.seen(y)))

def L.no_two_statements_are_each_listed_ahead_of_the_other(x, y):
  match x y:
    case K.Column{c1, s1, o1, a1, d1, n1} K.Column{c2, s2, o2, a2, d2, n2}:
      %flip_rate(K.Column{c1, s1, o1, a1, d1, n1}, K.Column{c2, s2, o2, a2, d2, n2}) : {Lt2(K.then(K.rate(K.Column{c1, s1, o1, a1, d1, n1}, K.Column{c2, s2, o2, a2, d2, n2}), K.then(Nat.cmp(n2, n1), Nat.cmp(s1, s2))), K.then(_, K.then(Nat.cmp(n1, n2), Nat.cmp(s2, s1)))) == False{} : Bool}
      %flip_cmp(n2, n1) : {Lt2(K.then(K.rate(K.Column{c1, s1, o1, a1, d1, n1}, K.Column{c2, s2, o2, a2, d2, n2}), K.then(Nat.cmp(n2, n1), Nat.cmp(s1, s2))), K.then(Flip(K.rate(K.Column{c1, s1, o1, a1, d1, n1}, K.Column{c2, s2, o2, a2, d2, n2})), K.then(_, Nat.cmp(s2, s1)))) == False{} : Bool}
      %flip_cmp(s1, s2) : {Lt2(K.then(K.rate(K.Column{c1, s1, o1, a1, d1, n1}, K.Column{c2, s2, o2, a2, d2, n2}), K.then(Nat.cmp(n2, n1), Nat.cmp(s1, s2))), K.then(Flip(K.rate(K.Column{c1, s1, o1, a1, d1, n1}, K.Column{c2, s2, o2, a2, d2, n2})), K.then(Flip(Nat.cmp(n2, n1)), _))) == False{} : Bool}
      %flip_then(Nat.cmp(n2, n1), Nat.cmp(s1, s2)) : {Lt2(K.then(K.rate(K.Column{c1, s1, o1, a1, d1, n1}, K.Column{c2, s2, o2, a2, d2, n2}), K.then(Nat.cmp(n2, n1), Nat.cmp(s1, s2))), K.then(Flip(K.rate(K.Column{c1, s1, o1, a1, d1, n1}, K.Column{c2, s2, o2, a2, d2, n2})), _)) == False{} : Bool}
      %flip_then(K.rate(K.Column{c1, s1, o1, a1, d1, n1}, K.Column{c2, s2, o2, a2, d2, n2}), K.then(Nat.cmp(n2, n1), Nat.cmp(s1, s2))) : {Lt2(K.then(K.rate(K.Column{c1, s1, o1, a1, d1, n1}, K.Column{c2, s2, o2, a2, d2, n2}), K.then(Nat.cmp(n2, n1), Nat.cmp(s1, s2))), _) == False{} : Bool}
      lt_flip(K.then(K.rate(K.Column{c1, s1, o1, a1, d1, n1}, K.Column{c2, s2, o2, a2, d2, n2}), K.then(Nat.cmp(n2, n1), Nat.cmp(s1, s2))))

law flip_order:
  for +a: K.Stance
  for +b: K.Stance
  {Flip(K.order(a, b)) == K.order(b, a) : Cmp}
def flip_order(a, b):
  match a b:
    case K.Stance{ca, sa} K.Stance{cb, sb}:
      %flip_rate(ca, cb) : {Flip(K.order(K.Stance{ca, sa}, K.Stance{cb, sb})) == K.then(_, K.then(Nat.cmp(K.support(K.Stance{ca, sa}), K.support(K.Stance{cb, sb})), K.then(Nat.cmp(K.statement(K.Stance{cb, sb}), K.statement(K.Stance{ca, sa})), K.poles(sb, sa)))) : Cmp}
      %flip_cmp(K.support(K.Stance{cb, sb}), K.support(K.Stance{ca, sa})) : {Flip(K.order(K.Stance{ca, sa}, K.Stance{cb, sb})) == K.then(Flip(K.rate(ca, cb)), K.then(_, K.then(Nat.cmp(K.statement(K.Stance{cb, sb}), K.statement(K.Stance{ca, sa})), K.poles(sb, sa)))) : Cmp}
      %flip_cmp(K.statement(K.Stance{ca, sa}), K.statement(K.Stance{cb, sb})) : {Flip(K.order(K.Stance{ca, sa}, K.Stance{cb, sb})) == K.then(Flip(K.rate(ca, cb)), K.then(Flip(Nat.cmp(K.support(K.Stance{cb, sb}), K.support(K.Stance{ca, sa}))), K.then(_, K.poles(sb, sa)))) : Cmp}
      %flip_poles(sa, sb) : {Flip(K.order(K.Stance{ca, sa}, K.Stance{cb, sb})) == K.then(Flip(K.rate(ca, cb)), K.then(Flip(Nat.cmp(K.support(K.Stance{cb, sb}), K.support(K.Stance{ca, sa}))), K.then(Flip(Nat.cmp(K.statement(K.Stance{ca, sa}), K.statement(K.Stance{cb, sb}))), _))) : Cmp}
      %flip_then(Nat.cmp(K.statement(K.Stance{ca, sa}), K.statement(K.Stance{cb, sb})), K.poles(sa, sb)) : {Flip(K.order(K.Stance{ca, sa}, K.Stance{cb, sb})) == K.then(Flip(K.rate(ca, cb)), K.then(Flip(Nat.cmp(K.support(K.Stance{cb, sb}), K.support(K.Stance{ca, sa}))), _)) : Cmp}
      %flip_then(Nat.cmp(K.support(K.Stance{cb, sb}), K.support(K.Stance{ca, sa})), K.then(Nat.cmp(K.statement(K.Stance{ca, sa}), K.statement(K.Stance{cb, sb})), K.poles(sa, sb))) : {Flip(K.order(K.Stance{ca, sa}, K.Stance{cb, sb})) == K.then(Flip(K.rate(ca, cb)), _) : Cmp}
      %flip_then(K.rate(ca, cb), K.then(Nat.cmp(K.support(K.Stance{cb, sb}), K.support(K.Stance{ca, sa})), K.then(Nat.cmp(K.statement(K.Stance{ca, sa}), K.statement(K.Stance{cb, sb})), K.poles(sa, sb)))) : {Flip(K.order(K.Stance{ca, sa}, K.Stance{cb, sb})) == _ : Cmp}
      {==}

def Mine(x: K.Rated) -> K.Stance:
  K.stance(K.cand(x))

def L.no_two_candidates_each_beat_the_other(how, x, y):
  match how:
    case K.First{}:
      %flip_cmp(K.score(y), K.score(x)) : {Lt2(K.then(Nat.cmp(K.score(y), K.score(x)), K.then(Nat.cmp(K.ties(x), K.ties(y)), K.order(Mine(x), Mine(y)))), K.then(_, K.then(Nat.cmp(K.ties(y), K.ties(x)), K.order(Mine(y), Mine(x))))) == False{} : Bool}
      %flip_cmp(K.ties(x), K.ties(y)) : {Lt2(K.then(Nat.cmp(K.score(y), K.score(x)), K.then(Nat.cmp(K.ties(x), K.ties(y)), K.order(Mine(x), Mine(y)))), K.then(Flip(Nat.cmp(K.score(y), K.score(x))), K.then(_, K.order(Mine(y), Mine(x))))) == False{} : Bool}
      %flip_order(Mine(x), Mine(y)) : {Lt2(K.then(Nat.cmp(K.score(y), K.score(x)), K.then(Nat.cmp(K.ties(x), K.ties(y)), K.order(Mine(x), Mine(y)))), K.then(Flip(Nat.cmp(K.score(y), K.score(x))), K.then(Flip(Nat.cmp(K.ties(x), K.ties(y))), _))) == False{} : Bool}
      %flip_then(Nat.cmp(K.ties(x), K.ties(y)), K.order(Mine(x), Mine(y))) : {Lt2(K.then(Nat.cmp(K.score(y), K.score(x)), K.then(Nat.cmp(K.ties(x), K.ties(y)), K.order(Mine(x), Mine(y)))), K.then(Flip(Nat.cmp(K.score(y), K.score(x))), _)) == False{} : Bool}
      %flip_then(Nat.cmp(K.score(y), K.score(x)), K.then(Nat.cmp(K.ties(x), K.ties(y)), K.order(Mine(x), Mine(y)))) : {Lt2(K.then(Nat.cmp(K.score(y), K.score(x)), K.then(Nat.cmp(K.ties(x), K.ties(y)), K.order(Mine(x), Mine(y)))), _) == False{} : Bool}
      lt_flip(K.then(Nat.cmp(K.score(y), K.score(x)), K.then(Nat.cmp(K.ties(x), K.ties(y)), K.order(Mine(x), Mine(y)))))
    case K.Second{}:
      %flip_cmp(K.score(y), K.score(x)) : {Lt2(K.then(Nat.cmp(K.score(y), K.score(x)), K.then(K.order(Mine(x), Mine(y)), Nat.cmp(K.ties(x), K.ties(y)))), K.then(_, K.then(K.order(Mine(y), Mine(x)), Nat.cmp(K.ties(y), K.ties(x))))) == False{} : Bool}
      %flip_order(Mine(x), Mine(y)) : {Lt2(K.then(Nat.cmp(K.score(y), K.score(x)), K.then(K.order(Mine(x), Mine(y)), Nat.cmp(K.ties(x), K.ties(y)))), K.then(Flip(Nat.cmp(K.score(y), K.score(x))), K.then(_, Nat.cmp(K.ties(y), K.ties(x))))) == False{} : Bool}
      %flip_cmp(K.ties(x), K.ties(y)) : {Lt2(K.then(Nat.cmp(K.score(y), K.score(x)), K.then(K.order(Mine(x), Mine(y)), Nat.cmp(K.ties(x), K.ties(y)))), K.then(Flip(Nat.cmp(K.score(y), K.score(x))), K.then(Flip(K.order(Mine(x), Mine(y))), _))) == False{} : Bool}
      %flip_then(K.order(Mine(x), Mine(y)), Nat.cmp(K.ties(x), K.ties(y))) : {Lt2(K.then(Nat.cmp(K.score(y), K.score(x)), K.then(K.order(Mine(x), Mine(y)), Nat.cmp(K.ties(x), K.ties(y)))), K.then(Flip(Nat.cmp(K.score(y), K.score(x))), _)) == False{} : Bool}
      %flip_then(Nat.cmp(K.score(y), K.score(x)), K.then(K.order(Mine(x), Mine(y)), Nat.cmp(K.ties(x), K.ties(y)))) : {Lt2(K.then(Nat.cmp(K.score(y), K.score(x)), K.then(K.order(Mine(x), Mine(y)), Nat.cmp(K.ties(x), K.ties(y)))), _) == False{} : Bool}
      lt_flip(K.then(Nat.cmp(K.score(y), K.score(x)), K.then(K.order(Mine(x), Mine(y)), Nat.cmp(K.ties(x), K.ties(y)))))
    case K.Trial{}:
      %flip_cmp(K.score(x), K.score(y)) : {Bool.and(Cmp.is_gt(Nat.cmp(K.score(x), K.score(y))), Cmp.is_gt(_)) == False{} : Bool}
      gt_flip(Nat.cmp(K.score(x), K.score(y)))

# ---- Overlap.

def L.stances_without_a_shared_supporter_do_not_overlap(mine, yours, top, bottom):
  {==}

law mul_one:
  for +a: Nat
  {Nat.mul(a, 1n) == a : Nat}
def mul_one(a):
  match a:
    case 0n:
      {==}
    case 1n+p:
      %mul_one(p) : {1n+Nat.mul(p, 1n) == 1n+_ : Nat}
      {==}

law sub_self:
  for +a: Nat
  for +b: Nat
  {Nat.sub(Nat.add(a, b), a) == b : Nat}
def sub_self(a, b):
  match a:
    case 0n:
      sub_zero(b)
    case 1n+p:
      sub_self(p, b)

def L.stances_with_the_same_supporters_overlap(supporters):
  %Equal.sym(Nat, Nat.sub(Nat.add(supporters, supporters), supporters), supporters, sub_self(supporters, supporters)) : {Nat.is_ge(Nat.mul(supporters, 1n), Nat.add(_, 0n)) == True{} : Bool}
  %Equal.sym(Nat, Nat.add(supporters, 0n), supporters, add_zero(supporters)) : {Nat.is_ge(Nat.mul(supporters, 1n), _) == True{} : Bool}
  %Equal.sym(Nat, Nat.mul(supporters, 1n), supporters, mul_one(supporters)) : {Nat.is_ge(_, supporters) == True{} : Bool}
  Nat.ge_refl(supporters)

def L.overlap_does_not_depend_on_the_order(shared, mine, yours, share):
  %add_comm(mine, yours) : {K.reaches(shared, Nat.sub(Nat.add(mine, yours), shared), share) == K.reaches(shared, Nat.sub(_, shared), share) : Bool}
  {==}

def L.two_stances_on_one_statement_overlap(mine, yours, share, h):
  %Equal.sym(Bool, Nat.is_eq(K.statement(K.stance(mine)), K.statement(K.stance(yours))), True{}, h) : {K.same(_, mine, yours, share) == True{} : Bool}
  {==}

# ---- Choosing.

law winner_filled:
  for +won: Bool
  for +x: K.Rated
  for +y: K.Rated
  for +need: Nat
  for +hx: {Nat.is_ge(K.score(x), need) == True{} : Bool}
  for +hy: {Nat.is_ge(K.score(y), need) == True{} : Bool}
  {L.filled(need, K.winner(won, x, y)) == True{} : Bool}
def winner_filled(won, x, y, need, hx, hy):
  match won:
    case True{}:
      hx
    case False{}:
      hy

law challenge_filled:
  for +how: K.Stage
  for +x: K.Rated
  for +best: Maybe<&2, K.Rated>
  for +need: Nat
  for +hx: {Nat.is_ge(K.score(x), need) == True{} : Bool}
  for +h: {L.filled(need, best) == True{} : Bool}
  {L.filled(need, K.challenge(how, x, best)) == True{} : Bool}
def challenge_filled(how, x, best, need, hx, h):
  match best:
    case None{}:
      hx
    case Some{y}:
      winner_filled(K.beats(how, x, y), x, y, need, hx, h)

law rise_filled:
  for +enough: Bool
  for +free: Bool
  for +how: K.Stage
  for +x: K.Rated
  for +best: Maybe<&2, K.Rated>
  for +need: Nat
  for +e: {enough == Nat.is_ge(K.score(x), need) : Bool}
  for +h: {L.filled(need, best) == True{} : Bool}
  {L.filled(need, K.rise(enough, free, how, x, best)) == True{} : Bool}
def rise_filled(enough, free, how, x, best, need, e, h):
  match enough free:
    case True{} True{}:
      challenge_filled(how, x, best, need, Equal.sym(Bool, True{}, Nat.is_ge(K.score(x), need), e), h)
    case True{} False{}:
      h
    case False{} True{}:
      h
    case False{} False{}:
      h

law lead_filled:
  for +xs: List<&2, K.Rated>
  for +how: K.Stage
  for +need: Nat
  for +strict: Bool
  for +best: Maybe<&2, K.Rated>
  for +h: {L.filled(need, best) == True{} : Bool}
  {L.filled(need, K.lead(xs, how, need, strict, best)) == True{} : Bool}
def lead_filled(xs, how, need, strict, best, h):
  match xs:
    case Nil{}:
      h
    case Con{x, rest}:
      lead_filled(rest, how, need, strict, K.rise(Nat.is_ge(K.score(x), need), K.free(strict, x), how, x, best), rise_filled(Nat.is_ge(K.score(x), need), K.free(strict, x), how, x, best, need, {==}, h))

law prefer_filled:
  for +strict: Maybe<&2, K.Rated>
  for +xs: List<&2, K.Rated>
  for +how: K.Stage
  for +need: Nat
  for +h: {L.filled(need, strict) == True{} : Bool}
  {L.filled(need, K.prefer(strict, xs, how, need)) == True{} : Bool}
def prefer_filled(strict, xs, how, need, h):
  match strict:
    case Some{x}:
      h
    case None{}:
      lead_filled(xs, how, need, False{}, None{}, {==})

def L.a_supporter_counted_before_is_not_new():
  {==}

def L.only_the_budget_is_used_up():
  {==}

def L.the_stage_two_floor_is_one_in_a_hundred():
  {==}

def L.the_leader_always_fills_the_need(xs, how, need, strict, best, h):
  lead_filled(xs, how, need, strict, best, h)

def L.a_stage_one_stance_fills_its_budget(budget, scored):
  prefer_filled(K.lead(scored, K.First{}, budget, True{}, None{}), scored, K.First{}, budget, lead_filled(scored, K.First{}, budget, True{}, None{}, {==}))

def L.a_rehearsed_stance_fills_its_budget(budget, scored):
  lead_filled(scored, K.Trial{}, budget, True{}, None{}, {==})

def L.the_stage_two_floor_is_at_least_three(n):
  ge_zero(Nat.sub(Nat.div(99n+n, 100n), 3n))

def L.a_stage_two_stance_adds_somebody(got):
  match got:
    case None{}:
      {==}
    case Some{K.Rated{c, s}}:
      match s:
        case 0n:
          {==}
        case 1n+p:
          ge_zero(p)

# ---- More whole numbers, for the selection.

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

law le_trans:
  for +a: Nat
  for +b: Nat
  for +c: Nat
  for +h1: {Nat.is_le(a, b) == True{} : Bool}
  for +h2: {Nat.is_le(b, c) == True{} : Bool}
  {Nat.is_le(a, c) == True{} : Bool}
def le_trans(a, b, c, h1, h2):
  match a b c:
    case 0n b c:
      le_zero(c)
    case 1n+ap 0n c:
      boom({Nat.is_le(1n+ap, c) == True{} : Bool}, clash(h1))
    case 1n+ap 1n+bp 0n:
      boom({Nat.is_le(1n+ap, 0n) == True{} : Bool}, clash(h2))
    case 1n+ap 1n+bp 1n+cp:
      le_trans(ap, bp, cp, h1, h2)

law min_le_r:
  for +a: Nat
  for +b: Nat
  {Nat.is_le(Nat.min(a, b), b) == True{} : Bool}
def min_le_r(a, b):
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      {==}
    case 1n+ap 0n:
      {==}
    case 1n+ap 1n+bp:
      min_le_r(ap, bp)

law sub_add:
  for +p: Nat
  for +t: Nat
  for +g: Nat
  {Nat.sub(p, Nat.add(t, g)) == Nat.sub(Nat.sub(p, t), g) : Nat}
def sub_add(p, t, g):
  match p t:
    case 0n 0n:
      {==}
    case 0n 1n+tp:
      {==}
    case 1n+pp 0n:
      {==}
    case 1n+pp 1n+tp:
      sub_add(pp, tp, g)

# What is added now and what is added later fit in what is left, when each fits.
law fits:
  for +g: Nat
  for +x: Nat
  for +d: Nat
  for +hg: {Nat.is_le(g, d) == True{} : Bool}
  for +hx: {Nat.is_le(x, Nat.sub(d, g)) == True{} : Bool}
  {Nat.is_le(Nat.add(g, x), d) == True{} : Bool}
def fits(g, x, d, hg, hx):
  match g d:
    case 0n 0n:
      hx
    case 0n 1n+dp:
      hx
    case 1n+gp 0n:
      boom({Nat.is_le(1n+Nat.add(gp, x), 0n) == True{} : Bool}, clash(hg))
    case 1n+gp 1n+dp:
      fits(gp, x, dp, hg, hx)

law recast:
  for +p: Nat
  for +t: Nat
  for +g: Nat
  for +x: Nat
  for +k: {Nat.is_le(x, Nat.sub(p, Nat.add(t, g))) == True{} : Bool}
  {Nat.is_le(x, Nat.sub(Nat.sub(p, t), g)) == True{} : Bool}
def recast(p, t, g, x, k):
  %sub_add(p, t, g) : {Nat.is_le(x, _) == True{} : Bool}
  k

# ---- The whole selection.

def Wired(+share: K.Share, +es: List<&2, K.Entry>) -> List<&2, K.Cand>:
  K.wire(K.number(es, 0n), K.number(es, 0n), share)

def Slots(target: Nat, share: K.Share, es: List<&2, K.Entry>) -> Nat:
  Nat.min(K.one(target), List.length(&2, K.Cand, Wired(share, es)))

def Start(+n: Nat, share: K.Share, es: List<&2, K.Entry>) -> K.State:
  K.State{n, Wired(share, es), K.full(n), [], 0n, True{}}

# Never more stances than slots.

law put_short:
  for +got: Maybe<&2, K.Pick>
  for +rest: List<&2, K.Pick>
  for +c: Nat
  for +h: {Nat.is_le(L.count(rest), c) == True{} : Bool}
  {Nat.is_le(L.count(K.put(got, rest)), 1n+c) == True{} : Bool}
def put_short(got, rest, c, h):
  match got:
    case None{}:
      le_step(L.count(rest), c, h)
    case Some{p}:
      h

law run_short:
  for +bs: List<&2, Nat>
  for +st: K.State
  for +c: Nat
  for +h: {Nat.is_le(List.length(&2, Nat, bs), c) == True{} : Bool}
  {Nat.is_le(L.count(K.run(bs, st)), c) == True{} : Bool}
def run_short(bs, st, c, h):
  match bs:
    case Nil{}:
      le_zero(c)
    case Con{r, rest}:
      match c:
        case 0n:
          boom({Nat.is_le(L.count(K.run(Con{r, rest}, st)), 0n) == True{} : Bool}, clash(h))
        case 1n+cp:
          put_short(K.pick(K.turn(K.Slot{r, rest}, st)), K.run(rest, K.next(K.turn(K.Slot{r, rest}, st))), cp, run_short(rest, K.next(K.turn(K.Slot{r, rest}, st)), cp, h))

law budgets_fit:
  for +n: Nat
  for +k: Nat
  for +c: Nat
  for +h: {Nat.is_le(k, c) == True{} : Bool}
  {Nat.is_le(List.length(&2, Nat, K.budgets(n, k)), c) == True{} : Bool}
def budgets_fit(n, k, c, h):
  %Equal.sym(Nat, List.length(&2, Nat, K.budgets(n, k)), k, L.there_is_one_budget_for_each_slot(n, k)) : {Nat.is_le(_, c) == True{} : Bool}
  h

def L.never_more_stances_than_budgets(bs, st):
  run_short(bs, st, List.length(&2, Nat, bs), le_refl(List.length(&2, Nat, bs)))

def L.never_more_stances_than_the_target(n, target, share, es):
  run_short(K.budgets(n, Slots(target, share, es)), Start(n, share, es), K.one(target), budgets_fit(n, Slots(target, share, es), K.one(target), min_le_l(K.one(target), List.length(&2, K.Cand, Wired(share, es)))))

# The covered count. A round adds at most the participants not yet counted.

law covered_put:
  for +got: Maybe<&2, K.Pick>
  for +rest: List<&2, K.Pick>
  {K.covered(K.put(got, rest)) == Nat.add(L.added(got), K.covered(rest)) : Nat}
def covered_put(got, rest):
  match got:
    case None{}:
      {==}
    case Some{p}:
      {==}

law halt_fits:
  for +st: K.State
  for +x: Nat
  for +k: {Nat.is_le(x, Nat.sub(K.people(K.next(K.halt(st))), K.total(K.next(K.halt(st))))) == True{} : Bool}
  {Nat.is_le(Nat.add(L.added(K.pick(K.halt(st))), x), Nat.sub(K.people(st), K.total(st))) == True{} : Bool}
def halt_fits(st, x, k):
  match st:
    case K.State{people, pool, left, done, total, live}:
      k

law advance_fits:
  for +c: K.Cand
  for +others: List<&2, K.Cand>
  for +slot: K.Slot
  for +st: K.State
  for +x: Nat
  for +k: {Nat.is_le(x, Nat.sub(K.people(K.next(K.advance(c, others, slot, st))), K.total(K.next(K.advance(c, others, slot, st))))) == True{} : Bool}
  {Nat.is_le(Nat.add(L.added(K.pick(K.advance(c, others, slot, st))), x), Nat.sub(K.people(st), K.total(st))) == True{} : Bool}
def advance_fits(c, others, slot, st, x, k):
  match slot st:
    case K.Slot{need, later} K.State{people, pool, left, done, total, live}:
      fits(Nat.min(K.fresh(K.bits(c), done, 0n), Nat.sub(people, total)), x, Nat.sub(people, total), min_le_r(K.fresh(K.bits(c), done, 0n), Nat.sub(people, total)), recast(people, total, Nat.min(K.fresh(K.bits(c), done, 0n), Nat.sub(people, total)), x, k))

law take_fits:
  for +got: Maybe<&2, K.Pulled>
  for +slot: K.Slot
  for +st: K.State
  for +x: Nat
  for +k: {Nat.is_le(x, Nat.sub(K.people(K.next(K.take(got, slot, st))), K.total(K.next(K.take(got, slot, st))))) == True{} : Bool}
  {Nat.is_le(Nat.add(L.added(K.pick(K.take(got, slot, st))), x), Nat.sub(K.people(st), K.total(st))) == True{} : Bool}
def take_fits(got, slot, st, x, k):
  match got:
    case None{}:
      halt_fits(st, x, k)
    case Some{K.Pulled{c, others}}:
      advance_fits(c, others, slot, st, x, k)

law settle_fits:
  for +got: Maybe<&2, K.Rated>
  for +slot: K.Slot
  for +st: K.State
  for +x: Nat
  for +k: {Nat.is_le(x, Nat.sub(K.people(K.next(K.settle(got, slot, st))), K.total(K.next(K.settle(got, slot, st))))) == True{} : Bool}
  {Nat.is_le(Nat.add(L.added(K.pick(K.settle(got, slot, st))), x), Nat.sub(K.people(st), K.total(st))) == True{} : Bool}
def settle_fits(got, slot, st, x, k):
  match got:
    case None{}:
      halt_fits(st, x, k)
    case Some{y}:
      match st:
        case K.State{people, pool, left, done, total, live}:
          take_fits(K.pull(pool, K.id(K.cand(y))), slot, K.State{people, pool, left, done, total, live}, x, k)

law go_fits:
  for +on: Bool
  for +slot: K.Slot
  for +st: K.State
  for +x: Nat
  for +k: {Nat.is_le(x, Nat.sub(K.people(K.next(K.go(on, slot, st))), K.total(K.next(K.go(on, slot, st))))) == True{} : Bool}
  {Nat.is_le(Nat.add(L.added(K.pick(K.go(on, slot, st))), x), Nat.sub(K.people(st), K.total(st))) == True{} : Bool}
def go_fits(on, slot, st, x, k):
  match on:
    case False{}:
      halt_fits(st, x, k)
    case True{}:
      settle_fits(K.choice(K.need(slot), st), slot, st, x, k)

law run_fits:
  for +bs: List<&2, Nat>
  for +st: K.State
  {Nat.is_le(K.covered(K.run(bs, st)), Nat.sub(K.people(st), K.total(st))) == True{} : Bool}
def run_fits(bs, st):
  match bs:
    case Nil{}:
      le_zero(Nat.sub(K.people(st), K.total(st)))
    case Con{r, rest}:
      %Equal.sym(Nat, K.covered(K.put(K.pick(K.turn(K.Slot{r, rest}, st)), K.run(rest, K.next(K.turn(K.Slot{r, rest}, st))))), Nat.add(L.added(K.pick(K.turn(K.Slot{r, rest}, st))), K.covered(K.run(rest, K.next(K.turn(K.Slot{r, rest}, st))))), covered_put(K.pick(K.turn(K.Slot{r, rest}, st)), K.run(rest, K.next(K.turn(K.Slot{r, rest}, st))))) : {Nat.is_le(_, Nat.sub(K.people(st), K.total(st))) == True{} : Bool}
      go_fits(K.live(st), K.Slot{r, rest}, st, K.covered(K.run(rest, K.next(K.turn(K.Slot{r, rest}, st)))), run_fits(rest, K.next(K.turn(K.Slot{r, rest}, st))))

law halt_crowd:
  for +st: K.State
  {K.people(K.next(K.halt(st))) == K.people(st) : Nat}
def halt_crowd(st):
  match st:
    case K.State{people, pool, left, done, total, live}:
      {==}

law advance_crowd:
  for +c: K.Cand
  for +others: List<&2, K.Cand>
  for +slot: K.Slot
  for +st: K.State
  {K.people(K.next(K.advance(c, others, slot, st))) == K.people(st) : Nat}
def advance_crowd(c, others, slot, st):
  match slot st:
    case K.Slot{need, later} K.State{people, pool, left, done, total, live}:
      {==}

law take_crowd:
  for +got: Maybe<&2, K.Pulled>
  for +slot: K.Slot
  for +st: K.State
  {K.people(K.next(K.take(got, slot, st))) == K.people(st) : Nat}
def take_crowd(got, slot, st):
  match got:
    case None{}:
      halt_crowd(st)
    case Some{K.Pulled{c, others}}:
      advance_crowd(c, others, slot, st)

law settle_crowd:
  for +got: Maybe<&2, K.Rated>
  for +slot: K.Slot
  for +st: K.State
  {K.people(K.next(K.settle(got, slot, st))) == K.people(st) : Nat}
def settle_crowd(got, slot, st):
  match got:
    case None{}:
      halt_crowd(st)
    case Some{y}:
      match st:
        case K.State{people, pool, left, done, total, live}:
          take_crowd(K.pull(pool, K.id(K.cand(y))), slot, K.State{people, pool, left, done, total, live})

law go_crowd:
  for +on: Bool
  for +slot: K.Slot
  for +st: K.State
  {K.people(K.next(K.go(on, slot, st))) == K.people(st) : Nat}
def go_crowd(on, slot, st):
  match on:
    case False{}:
      halt_crowd(st)
    case True{}:
      settle_crowd(K.choice(K.need(slot), st), slot, st)

def L.a_round_keeps_the_participants(slot, st):
  go_crowd(K.live(st), slot, st)

law halt_sum:
  for +st: K.State
  {K.total(K.next(K.halt(st))) == Nat.add(K.total(st), L.added(K.pick(K.halt(st)))) : Nat}
def halt_sum(st):
  match st:
    case K.State{people, pool, left, done, total, live}:
      Equal.sym(Nat, Nat.add(total, 0n), total, add_zero(total))

law advance_sum:
  for +c: K.Cand
  for +others: List<&2, K.Cand>
  for +slot: K.Slot
  for +st: K.State
  {K.total(K.next(K.advance(c, others, slot, st))) == Nat.add(K.total(st), L.added(K.pick(K.advance(c, others, slot, st)))) : Nat}
def advance_sum(c, others, slot, st):
  match slot st:
    case K.Slot{need, later} K.State{people, pool, left, done, total, live}:
      {==}

law take_sum:
  for +got: Maybe<&2, K.Pulled>
  for +slot: K.Slot
  for +st: K.State
  {K.total(K.next(K.take(got, slot, st))) == Nat.add(K.total(st), L.added(K.pick(K.take(got, slot, st)))) : Nat}
def take_sum(got, slot, st):
  match got:
    case None{}:
      halt_sum(st)
    case Some{K.Pulled{c, others}}:
      advance_sum(c, others, slot, st)

law settle_sum:
  for +got: Maybe<&2, K.Rated>
  for +slot: K.Slot
  for +st: K.State
  {K.total(K.next(K.settle(got, slot, st))) == Nat.add(K.total(st), L.added(K.pick(K.settle(got, slot, st)))) : Nat}
def settle_sum(got, slot, st):
  match got:
    case None{}:
      halt_sum(st)
    case Some{y}:
      match st:
        case K.State{people, pool, left, done, total, live}:
          take_sum(K.pull(pool, K.id(K.cand(y))), slot, K.State{people, pool, left, done, total, live})

law go_sum:
  for +on: Bool
  for +slot: K.Slot
  for +st: K.State
  {K.total(K.next(K.go(on, slot, st))) == Nat.add(K.total(st), L.added(K.pick(K.go(on, slot, st)))) : Nat}
def go_sum(on, slot, st):
  match on:
    case False{}:
      halt_sum(st)
    case True{}:
      settle_sum(K.choice(K.need(slot), st), slot, st)

def L.a_round_counts_what_it_adds(slot, st):
  go_sum(K.live(st), slot, st)

law halt_room:
  for +st: K.State
  {Nat.is_le(L.added(K.pick(K.halt(st))), Nat.sub(K.people(st), K.total(st))) == True{} : Bool}
def halt_room(st):
  match st:
    case K.State{people, pool, left, done, total, live}:
      le_zero(Nat.sub(people, total))

law advance_room:
  for +c: K.Cand
  for +others: List<&2, K.Cand>
  for +slot: K.Slot
  for +st: K.State
  {Nat.is_le(L.added(K.pick(K.advance(c, others, slot, st))), Nat.sub(K.people(st), K.total(st))) == True{} : Bool}
def advance_room(c, others, slot, st):
  match slot st:
    case K.Slot{need, later} K.State{people, pool, left, done, total, live}:
      min_le_r(K.fresh(K.bits(c), done, 0n), Nat.sub(people, total))

law take_room:
  for +got: Maybe<&2, K.Pulled>
  for +slot: K.Slot
  for +st: K.State
  {Nat.is_le(L.added(K.pick(K.take(got, slot, st))), Nat.sub(K.people(st), K.total(st))) == True{} : Bool}
def take_room(got, slot, st):
  match got:
    case None{}:
      halt_room(st)
    case Some{K.Pulled{c, others}}:
      advance_room(c, others, slot, st)

law settle_room:
  for +got: Maybe<&2, K.Rated>
  for +slot: K.Slot
  for +st: K.State
  {Nat.is_le(L.added(K.pick(K.settle(got, slot, st))), Nat.sub(K.people(st), K.total(st))) == True{} : Bool}
def settle_room(got, slot, st):
  match got:
    case None{}:
      halt_room(st)
    case Some{y}:
      match st:
        case K.State{people, pool, left, done, total, live}:
          take_room(K.pull(pool, K.id(K.cand(y))), slot, K.State{people, pool, left, done, total, live})

law go_room:
  for +on: Bool
  for +slot: K.Slot
  for +st: K.State
  {Nat.is_le(L.added(K.pick(K.go(on, slot, st))), Nat.sub(K.people(st), K.total(st))) == True{} : Bool}
def go_room(on, slot, st):
  match on:
    case False{}:
      halt_room(st)
    case True{}:
      settle_room(K.choice(K.need(slot), st), slot, st)

def L.a_round_adds_only_people_not_counted_yet(slot, st):
  go_room(K.live(st), slot, st)

def L.a_state_holds_the_counts_it_was_given(people, pool, left, done, total, live):
  {==}

def L.a_run_covers_only_people_not_counted_yet(bs, st):
  run_fits(bs, st)

def L.the_covered_count_never_exceeds_the_participants(n, target, share, es):
  %sub_zero(n) : {Nat.is_le(K.covered(K.run(K.budgets(n, Slots(target, share, es)), Start(n, share, es))), _) == True{} : Bool}
  run_fits(K.budgets(n, Slots(target, share, es)), Start(n, share, es))

# One round never lowers the count.

law halt_up:
  for +st: K.State
  {Nat.is_le(K.total(st), K.total(K.next(K.halt(st)))) == True{} : Bool}
def halt_up(st):
  match st:
    case K.State{people, pool, left, done, total, live}:
      le_refl(total)

law advance_up:
  for +c: K.Cand
  for +others: List<&2, K.Cand>
  for +slot: K.Slot
  for +st: K.State
  {Nat.is_le(K.total(st), K.total(K.next(K.advance(c, others, slot, st)))) == True{} : Bool}
def advance_up(c, others, slot, st):
  match slot st:
    case K.Slot{need, later} K.State{people, pool, left, done, total, live}:
      le_add(total, Nat.min(K.fresh(K.bits(c), done, 0n), Nat.sub(people, total)))

law take_up:
  for +got: Maybe<&2, K.Pulled>
  for +slot: K.Slot
  for +st: K.State
  {Nat.is_le(K.total(st), K.total(K.next(K.take(got, slot, st)))) == True{} : Bool}
def take_up(got, slot, st):
  match got:
    case None{}:
      halt_up(st)
    case Some{K.Pulled{c, others}}:
      advance_up(c, others, slot, st)

law settle_up:
  for +got: Maybe<&2, K.Rated>
  for +slot: K.Slot
  for +st: K.State
  {Nat.is_le(K.total(st), K.total(K.next(K.settle(got, slot, st)))) == True{} : Bool}
def settle_up(got, slot, st):
  match got:
    case None{}:
      halt_up(st)
    case Some{y}:
      match st:
        case K.State{people, pool, left, done, total, live}:
          take_up(K.pull(pool, K.id(K.cand(y))), slot, K.State{people, pool, left, done, total, live})

law go_up:
  for +on: Bool
  for +slot: K.Slot
  for +st: K.State
  {Nat.is_le(K.total(st), K.total(K.next(K.go(on, slot, st)))) == True{} : Bool}
def go_up(on, slot, st):
  match on:
    case False{}:
      halt_up(st)
    case True{}:
      settle_up(K.choice(K.need(slot), st), slot, st)

def L.a_round_never_lowers_the_covered_count(slot, st):
  go_up(K.live(st), slot, st)

# No stance twice. A round takes its stance out of the pool, so a stance is chosen
# no more often than the pool holds it, and the pool holds each numbered stance once.

# The pool with the pulled candidate put back in front.
def Back(got: Maybe<&2, K.Pulled>, pool: List<&2, K.Cand>) -> List<&2, K.Cand>:
  match got:
    case None{}:
      pool
    case Some{K.Pulled{c, others}}:
      c <> others

law shut_id:
  for +hit: Bool
  for +c: K.Cand
  {K.id(K.shut(hit, c)) == K.id(c) : Nat}
def shut_id(hit, c):
  match hit c:
    case True{} K.Cand{j, s, bits, near, barred}:
      {==}
    case False{} K.Cand{j, s, bits, near, barred}:
      {==}

law mark_ids:
  for +pool: List<&2, K.Cand>
  for +ns: List<&2, Nat>
  {K.ids(K.mark(pool, ns)) == K.ids(pool) : List<&2, Nat>}
def mark_ids(pool, ns):
  match pool:
    case Nil{}:
      {==}
    case Con{c, rest}:
      %shut_id(K.member(ns, K.id(c)), c) : {Con{K.id(K.shut(K.member(ns, K.id(c)), c)), K.ids(K.mark(rest, ns))} == Con{_, K.ids(rest)} : List<&2, Nat>}
      %mark_ids(rest, ns) : {Con{K.id(K.shut(K.member(ns, K.id(c)), c)), K.ids(K.mark(rest, ns))} == Con{K.id(K.shut(K.member(ns, K.id(c)), c)), _} : List<&2, Nat>}
      {==}

law either_ids:
  for +ok: Bool
  for +yes: List<&2, K.Cand>
  for +no: List<&2, K.Cand>
  for +h: {K.ids(yes) == K.ids(no) : List<&2, Nat>}
  {K.ids(K.either(ok, yes, no)) == K.ids(no) : List<&2, Nat>}
def either_ids(ok, yes, no, h):
  match ok:
    case True{}:
      h
    case False{}:
      {==}

def L.barring_keeps_every_stance_in_the_pool(ns, later, pool, left):
  match ns:
    case Nil{}:
      {==}
    case Con{x, rest}:
      either_ids(K.feasible(later, K.Sim{True{}, K.mark(pool, Con{x, rest}), left}), K.mark(pool, Con{x, rest}), pool, mark_ids(pool, Con{x, rest}))

law names_put:
  for +got: Maybe<&2, K.Pick>
  for +rest: List<&2, K.Pick>
  for +i: Nat
  {L.times(L.names(K.put(got, rest)), i) == Nat.add(L.picked(got, i), L.times(L.names(rest), i)) : Nat}
def names_put(got, rest, i):
  match got:
    case None{}:
      {==}
    case Some{p}:
      {==}

law halt_keeps:
  for +st: K.State
  for +i: Nat
  {Nat.add(L.picked(K.pick(K.halt(st)), i), L.times(K.ids(K.pool(K.next(K.halt(st)))), i)) == L.times(K.ids(K.pool(st)), i) : Nat}
def halt_keeps(st, i):
  match st:
    case K.State{people, pool, left, done, total, live}:
      {==}

law advance_keeps:
  for +c: K.Cand
  for +others: List<&2, K.Cand>
  for +slot: K.Slot
  for +st: K.State
  for +i: Nat
  for +h: {L.times(K.ids(Con{c, others}), i) == L.times(K.ids(K.pool(st)), i) : Nat}
  {Nat.add(L.picked(K.pick(K.advance(c, others, slot, st)), i), L.times(K.ids(K.pool(K.next(K.advance(c, others, slot, st)))), i)) == L.times(K.ids(K.pool(st)), i) : Nat}
def advance_keeps(c, others, slot, st, i, h):
  match slot st:
    case K.Slot{need, later} K.State{people, pool, left, done, total, live}:
      %Equal.sym(List<&2, Nat>, K.ids(K.bar(K.near(c), later, others, K.spend(left, K.bits(c), need, []))), K.ids(others), L.barring_keeps_every_stance_in_the_pool(K.near(c), later, others, K.spend(left, K.bits(c), need, []))) : {Nat.add(K.hit(Nat.is_eq(K.id(c), i)), L.times(_, i)) == L.times(K.ids(pool), i) : Nat}
      h

law take_keeps:
  for +got: Maybe<&2, K.Pulled>
  for +slot: K.Slot
  for +st: K.State
  for +i: Nat
  for +h: {L.times(K.ids(Back(got, K.pool(st))), i) == L.times(K.ids(K.pool(st)), i) : Nat}
  {Nat.add(L.picked(K.pick(K.take(got, slot, st)), i), L.times(K.ids(K.pool(K.next(K.take(got, slot, st)))), i)) == L.times(K.ids(K.pool(st)), i) : Nat}
def take_keeps(got, slot, st, i, h):
  match got:
    case None{}:
      halt_keeps(st, i)
    case Some{K.Pulled{c, others}}:
      advance_keeps(c, others, slot, st, i, h)

law found_back:
  for +hit: Bool
  for +c: K.Cand
  for +rest: List<&2, K.Cand>
  for +deeper: Maybe<&2, K.Pulled>
  for +i: Nat
  for +ih: {L.times(K.ids(Back(deeper, rest)), i) == L.times(K.ids(rest), i) : Nat}
  {L.times(K.ids(Back(K.found(hit, c, rest, deeper), Con{c, rest})), i) == L.times(K.ids(Con{c, rest}), i) : Nat}
def found_back(hit, c, rest, deeper, i, ih):
  match hit:
    case True{}:
      {==}
    case False{}:
      match deeper:
        case None{}:
          {==}
        case Some{K.Pulled{x, others}}:
          %ih : {Nat.add(K.hit(Nat.is_eq(K.id(x), i)), Nat.add(K.hit(Nat.is_eq(K.id(c), i)), L.times(K.ids(others), i))) == Nat.add(K.hit(Nat.is_eq(K.id(c), i)), _) : Nat}
          add_swap(K.hit(Nat.is_eq(K.id(x), i)), K.hit(Nat.is_eq(K.id(c), i)), L.times(K.ids(others), i))

law pull_back:
  for +pool: List<&2, K.Cand>
  for +j: Nat
  for +i: Nat
  {L.times(K.ids(Back(K.pull(pool, j), pool)), i) == L.times(K.ids(pool), i) : Nat}
def pull_back(pool, j, i):
  match pool:
    case Nil{}:
      {==}
    case Con{c, rest}:
      found_back(Nat.is_eq(j, K.id(c)), c, rest, K.pull(rest, j), i, pull_back(rest, j, i))

law settle_keeps:
  for +got: Maybe<&2, K.Rated>
  for +slot: K.Slot
  for +st: K.State
  for +i: Nat
  {Nat.add(L.picked(K.pick(K.settle(got, slot, st)), i), L.times(K.ids(K.pool(K.next(K.settle(got, slot, st)))), i)) == L.times(K.ids(K.pool(st)), i) : Nat}
def settle_keeps(got, slot, st, i):
  match got:
    case None{}:
      halt_keeps(st, i)
    case Some{y}:
      match st:
        case K.State{people, pool, left, done, total, live}:
          take_keeps(K.pull(pool, K.id(K.cand(y))), slot, K.State{people, pool, left, done, total, live}, i, pull_back(pool, K.id(K.cand(y)), i))

law go_keeps:
  for +on: Bool
  for +slot: K.Slot
  for +st: K.State
  for +i: Nat
  {Nat.add(L.picked(K.pick(K.go(on, slot, st)), i), L.times(K.ids(K.pool(K.next(K.go(on, slot, st)))), i)) == L.times(K.ids(K.pool(st)), i) : Nat}
def go_keeps(on, slot, st, i):
  match on:
    case False{}:
      halt_keeps(st, i)
    case True{}:
      settle_keeps(K.choice(K.need(slot), st), slot, st, i)

law run_keeps:
  for +bs: List<&2, Nat>
  for +st: K.State
  for +i: Nat
  {Nat.is_le(L.times(L.names(K.run(bs, st)), i), L.times(K.ids(K.pool(st)), i)) == True{} : Bool}
def run_keeps(bs, st, i):
  match bs:
    case Nil{}:
      le_zero(L.times(K.ids(K.pool(st)), i))
    case Con{r, rest}:
      %Equal.sym(Nat, L.times(L.names(K.put(K.pick(K.turn(K.Slot{r, rest}, st)), K.run(rest, K.next(K.turn(K.Slot{r, rest}, st))))), i), Nat.add(L.picked(K.pick(K.turn(K.Slot{r, rest}, st)), i), L.times(L.names(K.run(rest, K.next(K.turn(K.Slot{r, rest}, st)))), i)), names_put(K.pick(K.turn(K.Slot{r, rest}, st)), K.run(rest, K.next(K.turn(K.Slot{r, rest}, st))), i)) : {Nat.is_le(_, L.times(K.ids(K.pool(st)), i)) == True{} : Bool}
      %go_keeps(K.live(st), K.Slot{r, rest}, st, i) : {Nat.is_le(Nat.add(L.picked(K.pick(K.turn(K.Slot{r, rest}, st)), i), L.times(L.names(K.run(rest, K.next(K.turn(K.Slot{r, rest}, st)))), i)), _) == True{} : Bool}
      le_under(L.picked(K.pick(K.turn(K.Slot{r, rest}, st)), i), L.times(L.names(K.run(rest, K.next(K.turn(K.Slot{r, rest}, st)))), i), L.times(K.ids(K.pool(K.next(K.turn(K.Slot{r, rest}, st)))), i), run_keeps(rest, K.next(K.turn(K.Slot{r, rest}, st)), i))

# Numbering gives every stance its own number.

law lt_step:
  for +i: Nat
  for +k: Nat
  for +h: {Nat.is_lt(i, k) == True{} : Bool}
  {Nat.is_lt(i, 1n+k) == True{} : Bool}
def lt_step(i, k, h):
  match i k:
    case 0n 0n:
      {==}
    case 0n 1n+kp:
      {==}
    case 1n+ip 0n:
      boom({Nat.is_lt(1n+ip, 1n) == True{} : Bool}, clash(h))
    case 1n+ip 1n+kp:
      lt_step(ip, kp, h)

law ne_of_lt:
  for +i: Nat
  for +k: Nat
  for +h: {Nat.is_lt(i, k) == True{} : Bool}
  {Nat.is_eq(k, i) == False{} : Bool}
def ne_of_lt(i, k, h):
  match i k:
    case 0n 0n:
      boom({True{} == False{} : Bool}, clash(h))
    case 0n 1n+kp:
      {==}
    case 1n+ip 0n:
      {==}
    case 1n+ip 1n+kp:
      ne_of_lt(ip, kp, h)

law lt_of_eq:
  for +k: Nat
  for +i: Nat
  for +h: {Nat.is_eq(k, i) == True{} : Bool}
  {Nat.is_lt(i, 1n+k) == True{} : Bool}
def lt_of_eq(k, i, h):
  match k i:
    case 0n 0n:
      {==}
    case 0n 1n+ip:
      boom({Nat.is_lt(1n+ip, 1n) == True{} : Bool}, clash(h))
    case 1n+kp 0n:
      {==}
    case 1n+kp 1n+ip:
      lt_of_eq(kp, ip, h)

law above:
  for +es: List<&2, K.Entry>
  for +k: Nat
  for +i: Nat
  for +h: {Nat.is_lt(i, k) == True{} : Bool}
  {L.times(K.ids(K.number(es, k)), i) == 0n : Nat}
def above(es, k, i, h):
  match es:
    case Nil{}:
      {==}
    case Con{K.Entry{s, bits}, rest}:
      %Equal.sym(Bool, Nat.is_eq(k, i), False{}, ne_of_lt(i, k, h)) : {Nat.add(K.hit(_), L.times(K.ids(K.number(rest, 1n+k)), i)) == 0n : Nat}
      above(rest, 1n+k, i, lt_step(i, k, h))

law head_once:
  for +b: Bool
  for +rest: List<&2, K.Entry>
  for +k: Nat
  for +i: Nat
  for +e: {b == Nat.is_eq(k, i) : Bool}
  for +ih: {Nat.is_le(L.times(K.ids(K.number(rest, 1n+k)), i), 1n) == True{} : Bool}
  {Nat.is_le(Nat.add(K.hit(b), L.times(K.ids(K.number(rest, 1n+k)), i)), 1n) == True{} : Bool}
def head_once(b, rest, k, i, e, ih):
  match b:
    case False{}:
      ih
    case True{}:
      %Equal.sym(Nat, L.times(K.ids(K.number(rest, 1n+k)), i), 0n, above(rest, 1n+k, i, lt_of_eq(k, i, Equal.sym(Bool, True{}, Nat.is_eq(k, i), e)))) : {Nat.is_le(1n+_, 1n) == True{} : Bool}
      {==}

law number_once:
  for +es: List<&2, K.Entry>
  for +k: Nat
  for +i: Nat
  {Nat.is_le(L.times(K.ids(K.number(es, k)), i), 1n) == True{} : Bool}
def number_once(es, k, i):
  match es:
    case Nil{}:
      {==}
    case Con{K.Entry{s, bits}, rest}:
      head_once(Nat.is_eq(k, i), rest, k, i, {==}, number_once(rest, 1n+k, i))

law linked_id:
  for +c: K.Cand
  for +near: List<&2, Nat>
  {K.id(K.linked(c, near)) == K.id(c) : Nat}
def linked_id(c, near):
  match c:
    case K.Cand{j, s, bits, old, barred}:
      {==}

law wire_ids:
  for +cs: List<&2, K.Cand>
  for +all: List<&2, K.Cand>
  for +share: K.Share
  {K.ids(K.wire(cs, all, share)) == K.ids(cs) : List<&2, Nat>}
def wire_ids(cs, all, share):
  match cs:
    case Nil{}:
      {==}
    case Con{c, rest}:
      %linked_id(c, K.peers(all, c, share, [])) : {Con{K.id(K.linked(c, K.peers(all, c, share, []))), K.ids(K.wire(rest, all, share))} == Con{_, K.ids(rest)} : List<&2, Nat>}
      %wire_ids(rest, all, share) : {Con{K.id(K.linked(c, K.peers(all, c, share, []))), K.ids(K.wire(rest, all, share))} == Con{K.id(K.linked(c, K.peers(all, c, share, []))), _} : List<&2, Nat>}
      {==}

law wired_once:
  for +share: K.Share
  for +es: List<&2, K.Entry>
  for +i: Nat
  {Nat.is_le(L.times(K.ids(Wired(share, es)), i), 1n) == True{} : Bool}
def wired_once(share, es, i):
  %Equal.sym(List<&2, Nat>, K.ids(K.wire(K.number(es, 0n), K.number(es, 0n), share)), K.ids(K.number(es, 0n)), wire_ids(K.number(es, 0n), K.number(es, 0n), share)) : {Nat.is_le(L.times(_, i), 1n) == True{} : Bool}
  number_once(es, 0n, i)

def L.taking_one_out_loses_no_other(pool, j, i, x, others, h):
  %h : {L.times(K.ids(Back(_, pool)), i) == L.times(K.ids(pool), i) : Nat}
  pull_back(pool, j, i)

def L.marking_moves_nobody(pool, ns):
  mark_ids(pool, ns)

def L.a_round_takes_out_what_it_chooses(slot, st, i):
  go_keeps(K.live(st), slot, st, i)

def L.a_state_holds_the_pool_it_was_given(people, pool, left, done, total, live):
  {==}

def L.a_run_chooses_from_the_pool_only(bs, st, i):
  run_keeps(bs, st, i)

def L.numbers_only_go_up(es, k, i, h):
  above(es, k, i, h)

def L.every_number_is_given_once(es, k, i):
  number_once(es, k, i)

def L.wiring_keeps_the_numbers(cs, all, share):
  wire_ids(cs, all, share)

def L.no_stance_is_chosen_twice(n, target, share, es, i):
  le_trans(L.times(L.names(K.run(K.budgets(n, Slots(target, share, es)), Start(n, share, es))), i), L.times(K.ids(Wired(share, es)), i), 1n, run_keeps(K.budgets(n, Slots(target, share, es)), Start(n, share, es), i), wired_once(share, es, i))
