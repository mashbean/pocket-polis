import Base

# DiverseBJR: which contested stances a conversation shows as its lines of tension.
# Every share is a pair of whole numbers and is compared by cross-multiplying.

type Share is Data:
  Share{top: Nat, bottom: Nat}

# x / y is at least the share. A share with bottom 0 and top above 0 is never reached.
def reaches(x: Nat, y: Nat, s: Share) -> Bool:
  match s:
    case Share{top, bottom}:
      Nat.is_ge(Nat.mul(x, bottom), Nat.mul(top, y))

# A count of zero is read as one, for slots, support and the candidate limit.
def one(k: Nat) -> Nat:
  match k:
    case 0n:
      1n
    case 1n+p:
      1n+p

# ---- Budgets: how many participants each slot has to speak for.

def deal(k: Nat, extra: Nat, +q: Nat) -> List<&2, Nat>:
  match k extra:
    case 0n _:
      []
    case 1n+p 0n:
      q <> deal(p, 0n, q)
    case 1n+p 1n+e:
      Con{1n+q, deal(p, e, q)}

def budgets(+n: Nat, +k: Nat) -> List<&2, Nat>:
  match k:
    case 0n:
      []
    case 1n+p:
      deal(1n+p, Nat.mod(n, 1n+p), Nat.div(n, 1n+p))

# ---- The shortlist: contested statements, most contested first, as stances.

# One statement's counters. `allowed` is the caller's whitelist answer.
type Column is Data:
  Column{col: Nat, sid: Nat, allowed: Bool, agrees: Nat, disagrees: Nat, seen: Nat}

type Rule is Data:
  Rule{crowd: Nat, share: Share, most: Nat, least: Nat}

type Stance is Data:
  Stance{of: Column, agree: Bool}

# A tenth of the participants, rounded up, but never below 4 or above 20.
def floor(n: Nat) -> Nat:
  4n+Nat.min(16n, Nat.sub(Nat.div(9n+n, 10n), 4n))

def minority(c: Column) -> Nat:
  match c:
    case Column{col, sid, allowed, agrees, disagrees, seen}:
      Nat.min(agrees, disagrees)

def seen(c: Column) -> Nat:
  match c:
    case Column{col, sid, allowed, agrees, disagrees, seen}:
      seen

def contested(r: Rule, +c: Column) -> Bool:
  match r c:
    case Rule{crowd, share, most, least} Column{col, sid, allowed, agrees, disagrees, +n}:
      Bool.and(reaches(minority(c), n, share), Bool.and(allowed, Nat.is_ge(n, floor(crowd))))

def most(r: Rule) -> Nat:
  match r:
    case Rule{crowd, share, most, least}:
      one(most)

def least(r: Rule) -> Nat:
  match r:
    case Rule{crowd, share, most, least}:
      one(least)

# The second answer decides only when the first is a tie.
def then(c: Cmp, d: Cmp) -> Cmp:
  match c:
    case EQ{}:
      d
    case o:
      o

# LT when x has the larger minority share.
def rate(+x: Column, +y: Column) -> Cmp:
  Nat.cmp(Nat.mul(minority(y), seen(x)), Nat.mul(minority(x), seen(y)))

# x is listed before y: a larger minority share, then more seen, then the lower id.
def ahead(+x: Column, +y: Column) -> Bool:
  match x y:
    case Column{c1, s1, o1, a1, d1, n1} Column{c2, s2, o2, a2, d2, n2}:
      Cmp.is_lt(then(rate(x, y), then(Nat.cmp(n2, n1), Nat.cmp(s1, s2))))

def place(first: Bool, x: Column, y: Column, rest: List<&2, Column>, later: List<&2, Column>) -> List<&2, Column>:
  match first:
    case True{}:
      x <> y <> rest
    case False{}:
      y <> later

def insert(ys: List<&2, Column>, +x: Column) -> List<&2, Column>:
  match ys:
    case Nil{}:
      [x]
    case Con{+y, +rest}:
      place(ahead(x, y), x, y, rest, insert(rest, x))

def first(n: Nat, xs: List<&2, Column>) -> List<&2, Column>:
  match n xs:
    case 0n _:
      []
    case 1n+p Nil{}:
      []
    case 1n+p Con{x, rest}:
      x <> first(p, rest)

def keep(ok: Bool, r: Rule, c: Column, best: List<&2, Column>) -> List<&2, Column>:
  match ok:
    case False{}:
      best
    case True{}:
      first(most(r), insert(best, c))

def scan(cols: List<&2, Column>, +r: Rule, best: List<&2, Column>) -> List<&2, Column>:
  match cols:
    case Nil{}:
      best
    case Con{+c, rest}:
      scan(rest, r, keep(contested(r, c), r, c, best))

def support(s: Stance) -> Nat:
  match s:
    case Stance{Column{col, sid, allowed, agrees, disagrees, seen}, agree}:
      match agree:
        case True{}:
          agrees
        case False{}:
          disagrees

def admit(ok: Bool, s: Stance, rest: List<&2, Stance>) -> List<&2, Stance>:
  match ok:
    case True{}:
      s <> rest
    case False{}:
      rest

def side(+s: Stance, +least: Nat, rest: List<&2, Stance>) -> List<&2, Stance>:
  admit(Nat.is_ge(support(s), least), s, rest)

def sides(cs: List<&2, Column>, +least: Nat) -> List<&2, Stance>:
  match cs:
    case Nil{}:
      []
    case Con{+c, rest}:
      side(Stance{c, True{}}, least, side(Stance{c, False{}}, least, sides(rest, least)))

def crowd(r: Rule) -> Nat:
  match r:
    case Rule{crowd, share, most, least}:
      crowd

# Fewer than four participants show no line of tension.
def quorum(n: Nat) -> Bool:
  Nat.is_ge(n, 4n)

def listed(ok: Bool, +r: Rule, cols: List<&2, Column>) -> List<&2, Stance>:
  match ok:
    case False{}:
      []
    case True{}:
      sides(scan(cols, r, []), least(r))

def shortlist(+r: Rule, cols: List<&2, Column>) -> List<&2, Stance>:
  listed(quorum(crowd(r)), r, cols)

# ---- Supporter sets: 32 participants to a word, lowest participant in the lowest bit.

def both(xs: List<&2, U32>, ys: List<&2, U32>, acc: Nat) -> Nat:
  match xs ys:
    case Con{x, xr} Con{y, yr}:
      both(xr, yr, Nat.add(acc, U32.popcount(U32.and(x, y))))
    case _ _:
      acc

# Members of xs that `done` does not hold yet.
def fresh(xs: List<&2, U32>, done: List<&2, U32>, acc: Nat) -> Nat:
  match xs done:
    case Nil{} _:
      acc
    case Con{x, xr} Nil{}:
      fresh(xr, [], Nat.add(acc, U32.popcount(x)))
    case Con{x, xr} Con{d, dr}:
      fresh(xr, dr, Nat.add(acc, U32.popcount(U32.and(x, U32.not(d)))))

def join(xs: List<&2, U32>, ys: List<&2, U32>, acc: List<&2, U32>) -> List<&2, U32>:
  match xs ys:
    case Nil{} rest:
      List.reverse.go(&2, U32, acc, rest)
    case Con{x, xr} Nil{}:
      List.reverse.go(&2, U32, acc, x <> xr)
    case Con{x, xr} Con{y, yr}:
      join(xr, yr, U32.or(x, y) <> acc)

# The k lowest members of a word.
def low(k: Nat, +x: U32, acc: U32) -> U32:
  match k:
    case 0n:
      acc
    case 1n+p:
      +bit = U32.and(x, U32.add(U32.not(x), 1))
      low(p, U32.xor(x, bit), U32.or(acc, bit))

# Take the r lowest participants that `left` and `bits` share out of `left`.
def spend(left: List<&2, U32>, bits: List<&2, U32>, +r: Nat, acc: List<&2, U32>) -> List<&2, U32>:
  match left bits:
    case Nil{} _:
      List.reverse.go(&2, U32, acc, [])
    case Con{v, vr} Nil{}:
      List.reverse.go(&2, U32, acc, v <> vr)
    case Con{+v, vr} Con{b, br}:
      +hit = U32.and(v, b)
      +take = Nat.min(r, U32.popcount(hit))
      spend(vr, br, Nat.sub(r, take), U32.xor(v, low(take, hit, 0)) <> acc)

def ones(k: Nat, acc: List<&2, U32>) -> List<&2, U32>:
  match k:
    case 0n:
      acc
    case 1n+p:
      ones(p, 4294967295 <> acc)

def last_word(extra: Nat) -> List<&2, U32>:
  match extra:
    case 0n:
      []
    case 1n+p:
      [U32.shrn(4294967295, Nat.sub(31n, p))]

# Everybody: participants 0 to n - 1.
def full(+n: Nat) -> List<&2, U32>:
  ones(Nat.div(n, 32n), last_word(Nat.mod(n, 32n)))

# ---- Candidates: stances with their supporters and the stances they overlap.

type Entry is Data:
  Entry{stance: Stance, bits: List<&2, U32>}

type Cand is Data:
  Cand{id: Nat, stance: Stance, bits: List<&2, U32>, near: List<&2, Nat>, barred: Bool}

def id(c: Cand) -> Nat:
  match c:
    case Cand{id, stance, bits, near, barred}:
      id

def stance(c: Cand) -> Stance:
  match c:
    case Cand{id, stance, bits, near, barred}:
      stance

def bits(c: Cand) -> List<&2, U32>:
  match c:
    case Cand{id, stance, bits, near, barred}:
      bits

def near(c: Cand) -> List<&2, Nat>:
  match c:
    case Cand{id, stance, bits, near, barred}:
      near

def barred(c: Cand) -> Bool:
  match c:
    case Cand{id, stance, bits, near, barred}:
      barred

def statement(s: Stance) -> Nat:
  match s:
    case Stance{Column{col, sid, allowed, agrees, disagrees, seen}, agree}:
      sid

def number(es: List<&2, Entry>, +i: Nat) -> List<&2, Cand>:
  match es:
    case Nil{}:
      []
    case Con{Entry{s, bits}, rest}:
      Cand{i, s, bits, [], False{}} <> number(rest, 1n+i)

# Two stances overlap when the supporters they share are at least `share` of the
# supporters either has. Overlap is 1 minus the Jaccard distance.
def close(+inter: Nat, sa: Nat, sb: Nat, share: Share) -> Bool:
  reaches(inter, Nat.sub(Nat.add(sa, sb), inter), share)

def same(alike: Bool, +a: Cand, +b: Cand, share: Share) -> Bool:
  match alike:
    case True{}:
      True{}
    case False{}:
      close(both(bits(a), bits(b), 0n), support(stance(a)), support(stance(b)), share)

# The two sides of one statement always count as overlapping.
def overlap(+a: Cand, +b: Cand, share: Share) -> Bool:
  same(Nat.is_eq(statement(stance(a)), statement(stance(b))), a, b, share)

def tie(hit: Bool, i: Nat, acc: List<&2, Nat>) -> List<&2, Nat>:
  match hit:
    case True{}:
      i <> acc
    case False{}:
      acc

def peer(self: Bool, +c: Cand, +o: Cand, share: Share, acc: List<&2, Nat>) -> List<&2, Nat>:
  match self:
    case True{}:
      acc
    case False{}:
      tie(overlap(c, o, share), id(o), acc)

# The candidates that c overlaps, itself left out.
def peers(others: List<&2, Cand>, +c: Cand, +share: Share, acc: List<&2, Nat>) -> List<&2, Nat>:
  match others:
    case Nil{}:
      acc
    case Con{+o, rest}:
      peers(rest, c, share, peer(Nat.is_eq(id(o), id(c)), c, o, share, acc))

def linked(c: Cand, near: List<&2, Nat>) -> Cand:
  match c:
    case Cand{id, stance, bits, old, barred}:
      Cand{id, stance, bits, near, barred}

def wire(cs: List<&2, Cand>, +all: List<&2, Cand>, +share: Share) -> List<&2, Cand>:
  match cs:
    case Nil{}:
      []
    case Con{+c, rest}:
      linked(c, peers(all, c, share, [])) <> wire(rest, all, share)

def member(xs: List<&2, Nat>, +i: Nat) -> Bool:
  match xs:
    case Nil{}:
      False{}
    case Con{x, rest}:
      Bool.or(Nat.is_eq(x, i), member(rest, i))

def shut(hit: Bool, c: Cand) -> Cand:
  match hit c:
    case True{} Cand{id, stance, bits, near, barred}:
      Cand{id, stance, bits, near, True{}}
    case False{} c:
      c

# Bar every candidate that the list names.
def mark(pool: List<&2, Cand>, +ids: List<&2, Nat>) -> List<&2, Cand>:
  match pool:
    case Nil{}:
      []
    case Con{+c, rest}:
      shut(member(ids, id(c)), c) <> mark(rest, ids)

type Pulled is Data:
  Pulled{cand: Cand, others: List<&2, Cand>}

def behind(c: Cand, deeper: Maybe<&2, Pulled>) -> Maybe<&2, Pulled>:
  match deeper:
    case None{}:
      None{}
    case Some{Pulled{x, others}}:
      Some{Pulled{x, c <> others}}

def found(hit: Bool, c: Cand, rest: List<&2, Cand>, deeper: Maybe<&2, Pulled>) -> Maybe<&2, Pulled>:
  match hit:
    case True{}:
      Some{Pulled{c, rest}}
    case False{}:
      behind(c, deeper)

# Take the candidate with this id out of the pool. The others keep their order.
def pull(pool: List<&2, Cand>, +i: Nat) -> Maybe<&2, Pulled>:
  match pool:
    case Nil{}:
      None{}
    case Con{+c, +rest}:
      found(Nat.is_eq(i, id(c)), c, rest, pull(rest, i))

# ---- Choosing: a score for every candidate, then the best of those that qualify.

type Rated is Data:
  Rated{cand: Cand, score: Nat}

type Stage is Data:
  First{}
  Second{}
  Trial{}

def cand(x: Rated) -> Cand:
  match x:
    case Rated{cand, score}:
      cand

def score(x: Rated) -> Nat:
  match x:
    case Rated{cand, score}:
      score

# Stage 1 score: supporters nobody has been counted for yet.
def rate_left(pool: List<&2, Cand>, +left: List<&2, U32>) -> List<&2, Rated>:
  match pool:
    case Nil{}:
      []
    case Con{+c, rest}:
      Rated{c, both(bits(c), left, 0n)} <> rate_left(rest, left)

def tag(ok: Bool, +c: Cand, done: List<&2, U32>, rest: List<&2, Rated>) -> List<&2, Rated>:
  match ok:
    case True{}:
      Rated{c, fresh(bits(c), done, 0n)} <> rest
    case False{}:
      rest

# Stage 2 score: supporters no chosen stance speaks for. Small stances are left out.
def rate_new(pool: List<&2, Cand>, +done: List<&2, U32>, +least: Nat) -> List<&2, Rated>:
  match pool:
    case Nil{}:
      []
    case Con{+c, rest}:
      tag(Nat.is_ge(support(stance(c)), least), c, done, rate_new(rest, done, least))

def poles(a: Bool, b: Bool) -> Cmp:
  match a b:
    case True{} False{}:
      LT{}
    case False{} True{}:
      GT{}
    case _ _:
      EQ{}

# LT when a is named first: the more contested statement, then the larger support,
# then the lower statement id, then agree before disagree.
def order(+a: Stance, +b: Stance) -> Cmp:
  match a b:
    case Stance{+ca, sa} Stance{+cb, sb}:
      then(rate(ca, cb), then(Nat.cmp(support(b), support(a)), then(Nat.cmp(statement(a), statement(b)), poles(sa, sb))))

def ties(x: Rated) -> Nat:
  List.length(&2, Nat, near(cand(x)))

# x wins over y. Ties stay with y, which came first.
def beats(how: Stage, +x: Rated, +y: Rated) -> Bool:
  match how:
    case First{}:
      Cmp.is_lt(then(Nat.cmp(score(y), score(x)), then(Nat.cmp(ties(x), ties(y)), order(stance(cand(x)), stance(cand(y))))))
    case Second{}:
      Cmp.is_lt(then(Nat.cmp(score(y), score(x)), then(order(stance(cand(x)), stance(cand(y))), Nat.cmp(ties(x), ties(y)))))
    case Trial{}:
      Nat.is_gt(score(x), score(y))

def winner(won: Bool, x: Rated, y: Rated) -> Maybe<&2, Rated>:
  match won:
    case True{}:
      Some{x}
    case False{}:
      Some{y}

def challenge(how: Stage, +x: Rated, best: Maybe<&2, Rated>) -> Maybe<&2, Rated>:
  match best:
    case None{}:
      Some{x}
    case Some{+y}:
      winner(beats(how, x, y), x, y)

def rise(enough: Bool, free: Bool, how: Stage, x: Rated, best: Maybe<&2, Rated>) -> Maybe<&2, Rated>:
  match enough free:
    case True{} True{}:
      challenge(how, x, best)
    case _ _:
      best

def free(strict: Bool, x: Rated) -> Bool:
  match strict:
    case False{}:
      True{}
    case True{}:
      Bool.not(barred(cand(x)))

# The best candidate whose score reaches `need`. `strict` leaves barred ones out.
def lead(xs: List<&2, Rated>, +how: Stage, +need: Nat, +strict: Bool, best: Maybe<&2, Rated>) -> Maybe<&2, Rated>:
  match xs:
    case Nil{}:
      best
    case Con{+x, rest}:
      lead(rest, how, need, strict, rise(Nat.is_ge(score(x), need), free(strict, x), how, x, best))

def prefer(strict: Maybe<&2, Rated>, xs: List<&2, Rated>, how: Stage, need: Nat) -> Maybe<&2, Rated>:
  match strict:
    case Some{x}:
      Some{x}
    case None{}:
      lead(xs, how, need, False{}, None{})

# Barred candidates are chosen only when no other candidate qualifies.
def stage(+how: Stage, +need: Nat, +xs: List<&2, Rated>) -> Maybe<&2, Rated>:
  prefer(lead(xs, how, need, True{}, None{}), xs, how, need)

# Stage 2 stops when its best candidate would add nobody.
def worth(got: Maybe<&2, Rated>) -> Maybe<&2, Rated>:
  match got:
    case None{}:
      None{}
    case Some{Rated{c, s}}:
      match s:
        case 0n:
          None{}
        case 1n+p:
          Some{Rated{c, 1n+p}}

# A stage 2 stance needs 3 supporters and one in a hundred participants.
def fringe(n: Nat) -> Nat:
  3n+Nat.sub(Nat.div(99n+n, 100n), 3n)

# ---- Rounds.

# people: participants. left: those no stance was counted for. done: those some chosen
# stance speaks for. total: how many `done` holds.
type State is Data:
  State{people: Nat, pool: List<&2, Cand>, left: List<&2, U32>, done: List<&2, U32>, total: Nat, live: Bool}

def people(st: State) -> Nat:
  match st:
    case State{people, pool, left, done, total, live}:
      people

def pool(st: State) -> List<&2, Cand>:
  match st:
    case State{people, pool, left, done, total, live}:
      pool

def total(st: State) -> Nat:
  match st:
    case State{people, pool, left, done, total, live}:
      total

type Slot is Data:
  Slot{need: Nat, later: List<&2, Nat>}

type Pick is Data:
  Pick{cand: Cand, fresh: Nat}

type Turn is Data:
  Turn{pick: Maybe<&2, Pick>, next: State}

type Sim is Data:
  Sim{ok: Bool, pool: List<&2, Cand>, left: List<&2, U32>}

def seat(got: Maybe<&2, Pulled>, r: Nat, left: List<&2, U32>) -> Sim:
  match got:
    case None{}:
      Sim{False{}, [], []}
    case Some{Pulled{c, others}}:
      Sim{True{}, others, spend(left, bits(c), r, [])}

def fill(got: Maybe<&2, Rated>, r: Nat, pool: List<&2, Cand>, left: List<&2, U32>) -> Sim:
  match got:
    case None{}:
      Sim{False{}, [], []}
    case Some{x}:
      seat(pull(pool, id(cand(x))), r, left)

def trial(+r: Nat, s: Sim) -> Sim:
  match s:
    case Sim{ok, +pool, +left}:
      match ok:
        case False{}:
          Sim{False{}, [], []}
        case True{}:
          fill(lead(rate_left(pool, left), Trial{}, r, True{}, None{}), r, pool, left)

# Can the later budgets still be filled, largest count first, without barred stances?
def feasible(needs: List<&2, Nat>, s: Sim) -> Bool:
  match needs:
    case Nil{}:
      match s:
        case Sim{ok, pool, left}:
          ok
    case Con{r, rest}:
      feasible(rest, trial(r, s))

def either(ok: Bool, yes: List<&2, Cand>, no: List<&2, Cand>) -> List<&2, Cand>:
  match ok:
    case True{}:
      yes
    case False{}:
      no

# Bar what the chosen stance overlaps, unless a later budget could then not be filled.
def bar(ids: List<&2, Nat>, later: List<&2, Nat>, +pool: List<&2, Cand>, left: List<&2, U32>) -> List<&2, Cand>:
  match ids:
    case Nil{}:
      pool
    case Con{i, rest}:
      +barred = mark(pool, i <> rest)
      either(feasible(later, Sim{True{}, barred, left}), barred, pool)

def rescue(got: Maybe<&2, Rated>, +st: State) -> Maybe<&2, Rated>:
  match got:
    case Some{x}:
      Some{x}
    case None{}:
      match st:
        case State{crowd, pool, left, done, total, live}:
          worth(stage(Second{}, 0n, rate_new(pool, done, fringe(crowd))))

def choice(+r: Nat, +st: State) -> Maybe<&2, Rated>:
  match st:
    case State{crowd, pool, left, done, total, live}:
      rescue(stage(First{}, r, rate_left(pool, left)), st)

def halt(st: State) -> Turn:
  match st:
    case State{crowd, pool, left, done, total, live}:
      Turn{None{}, State{crowd, pool, left, done, total, False{}}}

# The stance is counted for at most the participants that no stance was counted for.
def advance(+c: Cand, others: List<&2, Cand>, slot: Slot, st: State) -> Turn:
  match slot st:
    case Slot{need, later} State{+crowd, pool, left, +done, +total, live}:
      +gain = Nat.min(fresh(bits(c), done, 0n), Nat.sub(crowd, total))
      +rest = spend(left, bits(c), need, [])
      Turn{Some{Pick{c, gain}}, State{crowd, bar(near(c), later, others, rest), rest, join(done, bits(c), []), Nat.add(total, gain), True{}}}

def take(got: Maybe<&2, Pulled>, slot: Slot, st: State) -> Turn:
  match got:
    case None{}:
      halt(st)
    case Some{Pulled{c, others}}:
      advance(c, others, slot, st)

def settle(got: Maybe<&2, Rated>, slot: Slot, +st: State) -> Turn:
  match got:
    case None{}:
      halt(st)
    case Some{x}:
      match st:
        case State{crowd, pool, left, done, total, live}:
          take(pull(pool, id(cand(x))), slot, st)

def need(slot: Slot) -> Nat:
  match slot:
    case Slot{need, later}:
      need

def live(st: State) -> Bool:
  match st:
    case State{crowd, pool, left, done, total, live}:
      live

def go(on: Bool, +slot: Slot, +st: State) -> Turn:
  match on:
    case False{}:
      halt(st)
    case True{}:
      settle(choice(need(slot), st), slot, st)

# One slot: stage 1, then stage 2, then nothing more for the rest of the run.
def turn(slot: Slot, +st: State) -> Turn:
  go(live(st), slot, st)

def pick(t: Turn) -> Maybe<&2, Pick>:
  match t:
    case Turn{pick, next}:
      pick

def next(t: Turn) -> State:
  match t:
    case Turn{pick, next}:
      next

def put(got: Maybe<&2, Pick>, rest: List<&2, Pick>) -> List<&2, Pick>:
  match got:
    case None{}:
      rest
    case Some{p}:
      p <> rest

def run(budgets: List<&2, Nat>, st: State) -> List<&2, Pick>:
  match budgets:
    case Nil{}:
      []
    case Con{r, +rest}:
      +t = turn(Slot{r, rest}, st)
      put(pick(t), run(rest, next(t)))

# ---- The outcome.

type Gap is Data:
  Gap{inter: Nat, union: Nat}

type Outcome is Data:
  Outcome{slots: Nat, picks: List<&2, Pick>, covered: Nat, closest: Maybe<&2, Gap>}

def gained(p: Pick) -> Nat:
  match p:
    case Pick{cand, fresh}:
      fresh

def chosen(p: Pick) -> Cand:
  match p:
    case Pick{cand, fresh}:
      cand

def covered(ps: List<&2, Pick>) -> Nat:
  match ps:
    case Nil{}:
      0n
    case Con{p, rest}:
      Nat.add(gained(p), covered(rest))

def picks(o: Outcome) -> List<&2, Pick>:
  match o:
    case Outcome{slots, picks, covered, closest}:
      picks

def hit(same: Bool) -> Nat:
  match same:
    case True{}:
      1n
    case False{}:
      0n

def ids(cs: List<&2, Cand>) -> List<&2, Nat>:
  match cs:
    case Nil{}:
      []
    case Con{c, rest}:
      id(c) <> ids(rest)

def gap(+a: Cand, +b: Cand) -> Gap:
  +inter = both(bits(a), bits(b), 0n)
  Gap{inter, Nat.sub(Nat.add(support(stance(a)), support(stance(b))), inter)}

def closer(won: Bool, g: Gap, h: Gap) -> Maybe<&2, Gap>:
  match won:
    case True{}:
      Some{g}
    case False{}:
      Some{h}

# g shares a larger part than h.
def wider(g: Gap, h: Gap) -> Bool:
  match g h:
    case Gap{i, u} Gap{j, v}:
      Nat.is_gt(Nat.mul(i, v), Nat.mul(j, u))

def tighter(+g: Gap, best: Maybe<&2, Gap>) -> Maybe<&2, Gap>:
  match best:
    case None{}:
      Some{g}
    case Some{+h}:
      closer(wider(g, h), g, h)

def nearest(others: List<&2, Pick>, +p: Pick, best: Maybe<&2, Gap>) -> Maybe<&2, Gap>:
  match others:
    case Nil{}:
      best
    case Con{o, rest}:
      nearest(rest, p, tighter(gap(chosen(p), chosen(o)), best))

# The two chosen stances that share the largest part of their supporters.
def closest(ps: List<&2, Pick>, best: Maybe<&2, Gap>) -> Maybe<&2, Gap>:
  match ps:
    case Nil{}:
      best
    case Con{p, +rest}:
      closest(rest, nearest(rest, p, best))

def select(+n: Nat, target: Nat, share: Share, es: List<&2, Entry>) -> Outcome:
  +pool = number(es, 0n)
  +wired = wire(pool, pool, share)
  +slots = Nat.min(one(target), List.length(&2, Cand, wired))
  +picks = run(budgets(n, slots), State{n, wired, full(n), [], 0n, True{}})
  Outcome{slots, picks, covered(picks), closest(picks, None{})}
