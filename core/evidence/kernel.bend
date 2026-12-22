import Base

# A zero denominator means no observation, not zero agreement.
type Rate is Data:
  Rate{votes: Nat, total: Nat}

type Cell is Data:
  Hidden{}
  Votes{agrees: Nat, disagrees: Nat, seen: Nat}

def reports(k: Nat, size: Nat) -> Bool:
  Bool.not(Nat.is_lt(size, k))

def visible(k: Nat, size: Nat, cell: Cell) -> Cell:
  Bool.pick(Cell, reports(k, size), cell, Hidden{})

def names(a: Bool, b: Bool) -> Bool:
  a && b

def theme(named: Bool, public: Bool) -> Bool:
  Bool.not(named) || public

def rotated(current: Bool, revision: Bool, same: Bool) -> Bool:
  current && revision && Bool.not(same)

def stance(rep: Bool, stale: Bool, known: Bool, listed: Bool) -> Bool:
  rep || (stale && (Bool.not(known) || listed))

def agreement(c: Cell) -> Rate:
  match c:
    case Hidden{}:
      Rate{0n, 0n}
    case Votes{a, d, n}:
      Rate{a, n}

def observed(r: Rate) -> Bool:
  match r:
    case Rate{a, n}:
      Nat.is_gt(n, 0n)

def distance(+x: Nat, +y: Nat) -> Nat:
  Nat.add(Nat.sub(x, y), Nat.sub(y, x))

def gap(x: Rate, y: Rate) -> Rate:
  match x y:
    case Rate{a, +m} Rate{b, +n}:
      Rate{distance(Nat.mul(a, n), Nat.mul(b, m)), Nat.mul(m, n)}

def points() -> Nat:
  35n

def wide(r: Rate) -> Bool:
  match r:
    case Rate{a, n}:
      Nat.is_ge(Nat.mul(100n, a), Nat.mul(points(), n))

def divides(+r: Rate, groups: Nat, rep: Bool) -> Bool:
  observed(r) && (wide(r) || (Nat.is_eq(groups, 2n) && rep))

type Side is Data:
  Side{rate: Rate, rep: Bool}

def side(k: Nat, size: Nat, cell: Cell, rep: Bool) -> Side:
  Side{agreement(visible(k, size, cell)), rep}

def distinguishes(groups: Nat, a: Side, b: Side) -> Bool:
  match a b:
    case Side{x, p} Side{y, q}:
      divides(gap(x, y), groups, p || q)

def retain(known: Bool, stale: Bool, both: Bool, divided: Bool) -> Bool:
  Bool.not(known) || (both && (stale || divided))

# The pipeline supplies only the candidates that passed its population test.
def multiple(groups: Nat) -> Bool:
  Nat.is_ge(groups, 2n)

def enough(success: Nat, seen: Nat) -> Bool:
  Nat.is_ge(Nat.mul(5n, 1n+success), Nat.mul(3n, 2n+seen))

def supports(c: Cell, agree: Bool, floor: Nat) -> Bool:
  match c:
    case Hidden{}:
      Nat.is_ge(floor, 60n)
    case Votes{a, d, n}:
      enough(Bool.pick(Nat, agree, a, d), n)

def consensus(cells: List<Cell>, +agree: Bool, +floor: Nat) -> Bool:
  match cells:
    case Nil{}:
      True{}
    case Con{c, rest}:
      supports(c, agree, floor) && consensus(rest, agree, floor)

def lower(x: Rate, y: Rate) -> Bool:
  match x y:
    case Rate{a, m} Rate{b, n}:
      Nat.is_lt(Nat.mul(a, n), Nat.mul(b, m))

def lesser(+x: Rate, +y: Rate) -> Rate:
  Bool.pick(Rate, lower(x, y), x, y)

type Range is Data:
  Bounds{low: Rate, high: Rate, count: Nat}

def include(+r: Rate, bounds: Range) -> Range:
  match bounds:
    case Bounds{+lo, +hi, +n}:
      high = Bool.pick(Rate, lower(hi, r), r, hi)
      Bool.pick(Range, observed(r), Bounds{lesser(lo, r), high, 1n+n}, Bounds{lo, hi, n})

def spread(cells: List<Cell>, bounds: Range) -> Rate:
  match cells:
    case Nil{}:
      Bounds{lo, hi, n} = bounds
      Bool.pick(Rate, multiple(n), gap(lo, hi), Rate{0n, 0n})
    case Con{c, rest}:
      spread(rest, include(agreement(c), bounds))

def across(cells: List<Cell>) -> Rate:
  spread(cells, Bounds{Rate{1n, 1n}, Rate{0n, 1n}, 0n})

def candidate(rep: Bool, +r: Rate) -> Bool:
  rep || (observed(r) && wide(r))

# Ranking skips empty rows, unlike consensus admission. A missing cell in
# a nonempty row uses the pipeline floor or caps the strength at one half.
def missing(floor: Maybe<Rate>, weakest: Rate) -> Rate:
  match floor:
    case None{}:
      lesser(weakest, Rate{1n, 2n})
    case Some{r}:
      r

def strength(cells: List<Maybe<Cell>>, floor: Maybe<Rate>, +weakest: Rate, absent: Bool) -> Rate:
  match cells:
    case Nil{}:
      Bool.pick(Rate, absent, missing(floor, weakest), weakest)
    case Con{None{}, rest}:
      strength(rest, floor, weakest, absent)
    case Con{Some{Hidden{}}, rest}:
      strength(rest, floor, weakest, True{})
    case Con{Some{Votes{a, d, n}}, rest}:
      strength(rest, floor, lesser(weakest, Rate{1n+Nat.max(a, d), 2n+n}), absent)

# Cross-products for up to four fractions and a billionth do not fit
# in one host Nat. Little-endian base 10^7 keeps each multiply-add < 10^14.
def digits(+n: Nat) -> List<&2, Nat>:
  [Nat.mod(n, 10000000n), Nat.div(n, 10000000n)]

def scale(xs: List<&2, Nat>, +m: Nat, carry: Nat) -> List<&2, Nat>:
  match xs:
    case Nil{}:
      [carry]
    case Con{x, rest}:
      +v = Nat.add(Nat.mul(x, m), carry)
      Nat.mod(v, 10000000n) <> scale(rest, m, Nat.div(v, 10000000n))

def plus(xs: List<&2, Nat>, ys: List<&2, Nat>, carry: Nat) -> List<&2, Nat>:
  match xs ys:
    case Nil{} _:
      scale(ys, 1n, carry)
    case Con{x, xt} Nil{}:
      scale(x <> xt, 1n, carry)
    case Con{x, xt} Con{y, yt}:
      +v = Nat.add(Nat.add(x, y), carry)
      Nat.mod(v, 10000000n) <> plus(xt, yt, Nat.div(v, 10000000n))

def times(xs: List<&2, Nat>, +ys: List<&2, Nat>) -> List<&2, Nat>:
  match xs:
    case Nil{}:
      []
    case Con{x, xt}:
      plus(scale(ys, x, 0n), 0n <> times(xt, ys), 0n)

def higher(xs: List<&2, Nat>, ys: List<&2, Nat>, ahead: Bool) -> Bool:
  match xs ys:
    case Nil{} Nil{}:
      ahead
    case Nil{} Con{y, yt}:
      higher([], yt, Nat.is_eq(y, 0n) && ahead)
    case Con{x, xt} Nil{}:
      higher(xt, [], Nat.is_gt(x, 0n) || ahead)
    case Con{+x, xt} Con{+y, yt}:
      higher(xt, yt, Nat.is_gt(x, y) || (Nat.is_eq(x, y) && ahead))

type Total is Data:
  Total{num: List<&2, Nat>, den: List<&2, Nat>}

# Ranking gives a nominated statement with no measured spread a score of zero.
def fraction(r: Rate) -> Total:
  match r:
    case Rate{a, n}:
      Total{digits(a), digits(Nat.max(n, 1n))}

def combine(x: Total, y: Total) -> Total:
  match x y:
    case Total{a, +m} Total{b, +n}:
      Total{plus(times(a, n), times(b, m), 0n), times(m, n)}

# x > y + 1/unit.
def exceeds(x: Total, y: Total, unit: Nat) -> Bool:
  match x y:
    case Total{a, +m} Total{b, +n}:
      +u = digits(unit)
      higher(times(u, times(a, n)), plus(times(u, times(b, m)), times(m, n), 0n), False{})

type Entry is Data:
  Item{sid: Nat, score: Rate}

def citations() -> Nat:
  4n

def total(xs: List<&2, Entry>) -> Total:
  match xs:
    case Nil{}:
      Total{[0n], [1n]}
    case Con{Item{s, r}, rest}:
      combine(fraction(r), total(rest))

def matches(who: Maybe<&2, Nat>, e: Entry) -> Bool:
  match who e:
    case None{} _:
      True{}
    case Some{id} Item{s, r}:
      Nat.is_eq(id, s)

# Count all citations, or just those of a particular statement.
def count(xs: List<&2, Entry>, +who: Maybe<&2, Nat>) -> Nat:
  match xs:
    case Nil{}:
      0n
    case Con{x, rest}:
      Nat.add(Bool.pick(Nat, matches(who, x), 1n, 0n), count(rest, who))

def prefer(equal: Bool, more: Bool, next: List<&2, Entry>, best: List<&2, Entry>) -> Bool:
  match equal:
    case False{}:
      more
    case True{}:
      exceeds(total(next), total(best), 1000000000n)

def better(+next: List<&2, Entry>, +best: List<&2, Entry>) -> Bool:
  +n = count(next, None{})
  +m = count(best, None{})
  prefer(Nat.is_eq(n, m), Nat.is_gt(n, m), next, best)

def ahead_within(tie: Bool, x: Rate, y: Rate, unit: Nat) -> Bool:
  match tie:
    case True{}:
      Bool.not(exceeds(fraction(y), fraction(x), unit))
    case False{}:
      exceeds(fraction(x), fraction(y), unit)

def first(smooth: Bool, x: Entry, y: Entry) -> Bool:
  match smooth x y:
    case False{} Item{i, Rate{a, m}} Item{j, Rate{b, n}}:
      higher(times(digits(a), digits(n)), times(digits(b), digits(m)), Nat.is_le(i, j))
    case True{} Item{i, a} Item{j, b}:
      ahead_within(Nat.is_le(i, j), a, b, 1000000000n)

def insert(xs: List<&2, Entry>, +x: Entry, +smooth: Bool) -> List<&2, Entry>:
  match xs:
    case Nil{}:
      [x]
    case Con{+y, rest}:
      +wins = first(smooth, x, y)
      Bool.pick(Entry, wins, x, y) <> insert(rest, Bool.pick(Entry, wins, y, x), smooth)

def rank(xs: List<&2, Entry>) -> List<&2, Entry>:
  match xs:
    case Nil{}:
      []
    case Con{x, rest}:
      insert(rank(rest), x, True{})

def consider(known: Bool, groups: Nat, a: Side, b: Side, sid: Nat, +best: List<&2, Entry>) -> List<&2, Entry>:
  match a b:
    case Side{x, p} Side{y, q}:
      +r = gap(x, y)
      Bool.pick(List<&2, Entry>, known && divides(r, groups, p || q), List.take(&2, Entry, insert(best, Item{sid, r}, False{}), citations()), best)

def prompt_first(left: Rate, right: Rate, +ar: Bool, +br: Bool, +x: Nat, +y: Nat, tie: Bool) -> Bool:
  +rep = Bool.pick(Bool, Nat.is_gt(distance(x, y), 1000n), Nat.is_gt(x, y), tie)
  priority = Bool.pick(Bool, ar, Bool.not(br) || rep, Bool.not(br) && rep)
  ahead_within(priority, left, right, 1000000n)

# The host rounds the mention and its absolute offsets up to whole
# percentage points. Both cutoffs are inclusive whole numbers.
def grounded(offsets: List<Nat>, found: Bool) -> Bool:
  match offsets:
    case Nil{}:
      found
    case Con{x, rest}:
      grounded(rest, Nat.is_le(x, 2n) || found)

def fabricated(value: Nat, offsets: List<Nat>) -> Bool:
  Nat.is_gt(value, 100n) || Bool.not(grounded(offsets, False{}))

def participants() -> Nat:
  4n

def sufficient(people: Nat, groups: Nat, statements: Nat) -> Bool:
  Nat.is_ge(people, participants()) && multiple(groups) && Nat.is_ge(statements, 3n)

def chinese(counted: Nat) -> Bool:
  Nat.is_ge(counted, 3n)

type Limits is Data:
  Limits{points: Nat, tensions: Nat, fallback: Nat, examples: Nat}

def limits() -> Limits:
  Limits{5n, 6n, 3n, 8n}

type Topics is Data:
  Topics{low: Nat, high: Nat}

def topics(+n: Nat) -> Topics:
  Topics{Nat.min(3n, n), Nat.min(7n, Nat.max(3n, n))}

def valid_count(+raw: Nat, valid: Nat, overview: Bool) -> Bool:
  Nat.is_gt(raw, 0n) && Nat.is_le(raw, Bool.pick(Nat, overview, 5n, citations())) && Nat.is_eq(raw, valid)

def inline_sid(source: Bool, allowed: Bool) -> Bool:
  source || allowed
