import Base

# The whole numbers behind the opinion map: how votes are counted, which counts
# the public may see, and how a display budget is shared between groups.
# k is the smallest number of people a published figure may stand for.

# ---------------------------------------------------------------------------

type Ballot is Data:
  Agree{}
  Disagree{}
  Pass{}

type Tally is Data:
  Votes{agrees: Nat, disagrees: Nat, passes: Nat}

def cast(t: Tally, b: Ballot) -> Tally:
  match t b:
    case Votes{a, d, p} Agree{}:
      Votes{1n+a, d, p}
    case Votes{a, d, p} Disagree{}:
      Votes{a, 1n+d, p}
    case Votes{a, d, p} Pass{}:
      Votes{a, d, 1n+p}

# Adds a batch of ballots to what was counted before.
def count(bs: +List<Ballot>, t: Tally) -> Tally:
  match bs:
    case Nil{}:
      t
    case Con{b, rest}:
      count(rest, cast(t, b))

def seen(t: Tally) -> Nat:
  match t:
    case Votes{a, d, p}:
      Nat.add(a, Nat.add(d, p))

# The passes in a tally that stores who saw a statement and who took a side.
def passes(seen: Nat, agrees: Nat, disagrees: Nat) -> Nat:
  Nat.sub(Nat.sub(seen, agrees), disagrees)

# ---------------------------------------------------------------------------

# A consensus statement must have been seen by a tenth of the clustered
# people, rounded up, and by at least three.
def coverage_floor(people: Nat) -> Nat:
  3n+Nat.div(9n+Nat.sub(people, 30n), 10n)

# ---------------------------------------------------------------------------

# The k that is used unless a caller names another.
def minimum() -> Nat:
  3n

# n stands for at least k people.
def reaches(k: Nat, n: Nat) -> Bool:
  Nat.is_le(k, n)

# A pool of people that a figure would single out: somebody, but fewer than k.
def isolates(k: Nat, +pool: Nat) -> Bool:
  Bool.and(Nat.is_lt(0n, pool), Nat.is_lt(pool, k))

# Taking part away from a public whole leaves nobody, or at least k people.
# A part larger than the whole is not believed.
def hides(k: Nat, +whole: Nat, +part: Nat) -> Bool:
  Bool.and(Nat.is_le(part, whole), Bool.not(isolates(k, Nat.sub(whole, part))))

# One group's part in one statement: the size of the group, whether it carries
# counts at all, and how many of its members saw the statement.
type Cell is Data:
  Cell{size: Nat, listed: Bool, seen: Nat}

def viewers(c: Cell) -> Nat:
  match c:
    case Cell{size, listed, seen}:
      seen

def reports(k: Nat, c: Cell) -> Bool:
  match c:
    case Cell{size, listed, seen}:
      Bool.and(listed, reaches(k, size))

def keep(reported: Bool, n: Nat, rest: +List<Nat>) -> +List<Nat>:
  match reported:
    case True{}:
      n <> rest
    case False{}:
      rest

# The cells of one statement that are published if the statement is.
def shown(+k: Nat, cells: +List<Cell>) -> +List<Nat>:
  match cells:
    case Nil{}:
      Nil{}
    case Con{+c, rest}:
      keep(reports(k, c), viewers(c), shown(k, rest))

def all_reach(+k: Nat, ns: +List<Nat>) -> Bool:
  match ns:
    case Nil{}:
      True{}
    case Con{n, rest}:
      Bool.and(reaches(k, n), all_reach(k, rest))

def sum(ns: +List<Nat>) -> Nat:
  match ns:
    case Nil{}:
      0n
    case Con{n, rest}:
      Nat.add(n, sum(rest))

def verdict(+k: Nat, total: Nat, +ns: +List<Nat>) -> Bool:
  Bool.and(Bool.not(List.is_empty(&2, Nat, ns)), Bool.and(all_reach(k, ns), hides(k, total, sum(ns))))

# Whether the groups' cells of one statement are published at all.
def publishable(+k: Nat, total: Nat, cells: +List<Cell>) -> Bool:
  verdict(k, total, shown(k, cells))

# Everybody in any group who saw the statement, reported or not.
def clustered(cells: +List<Cell>) -> Nat:
  match cells:
    case Nil{}:
      0n
    case Con{c, rest}:
      Nat.add(viewers(c), clustered(rest))

# Whether counts over the clustered people only may stand beside the public total.
def settled(k: Nat, total: +Maybe<Nat>, part: Nat) -> Bool:
  match total:
    case None{}:
      False{}
    case Some{t}:
      hides(k, t, part)

# Whether some group is too small to be reported.
def suppresses(+k: Nat, cells: +List<Cell>) -> Bool:
  match cells:
    case Nil{}:
      False{}
    case Con{Cell{size, listed, seen}, rest}:
      Bool.or(Bool.not(reaches(k, size)), suppresses(k, rest))

# ---------------------------------------------------------------------------

# With a group suppressed, a consensus entry is rebuilt from published cells,
# so it needs some.
def survives(suppressed: Bool, published: Bool) -> Bool:
  Bool.or(Bool.not(suppressed), published)

type Source is Data:
  Clustered{}
  Totals{}

# Where the share of agreement in a consensus entry comes from.
def source(k: Nat, total: +Maybe<Nat>, part: Nat) -> Source:
  match total:
    case None{}:
      Clustered{}
    case Some{t}:
      Bool.pick(Source, hides(k, t, part), Clustered{}, Totals{})

# Whether the smallest group-level share of agreement is published with an entry.
def keeps_floor(+k: Nat, people: Nat, reporting: Nat, published: Bool) -> Bool:
  Bool.and(reaches(k, people), Bool.and(Nat.is_le(2n, reporting), Bool.or(Nat.is_eq(k, minimum()), published)))

def reporting(+k: Nat, cells: +List<Cell>) -> Nat:
  List.length(&2, Nat, shown(k, cells))

def backed(+k: Nat, +ns: +List<Nat>) -> Bool:
  Bool.and(Nat.is_le(2n, List.length(&2, Nat, ns)), all_reach(k, ns))

# Whether at least two reported groups each saw the statement k times.
def corroborated(+k: Nat, cells: +List<Cell>) -> Bool:
  backed(k, shown(k, cells))

# ---------------------------------------------------------------------------

# A stance carries counts over the clustered people only.
type Stance is Data:
  Stance{seen: Nat, support: Nat, newly: Nat, total: +Maybe<Nat>, part: Nat}

def thick(+k: Nat, s: Stance) -> Bool:
  match s:
    case Stance{seen, support, newly, total, part}:
      Bool.and(reaches(k, seen), reaches(k, support))

def stays(k: Nat, s: Stance) -> Bool:
  match s:
    case Stance{seen, support, newly, total, part}:
      settled(k, total, part)

def all_thick(+k: Nat, ss: +List<Stance>) -> Bool:
  match ss:
    case Nil{}:
      True{}
    case Con{s, rest}:
      Bool.and(thick(k, s), all_thick(k, rest))

def hold(staying: Bool, s: Stance, rest: +List<Stance>) -> +List<Stance>:
  match staying:
    case True{}:
      s <> rest
    case False{}:
      rest

def kept(+k: Nat, ss: +List<Stance>) -> +List<Stance>:
  match ss:
    case Nil{}:
      Nil{}
    case Con{+s, rest}:
      hold(stays(k, s), s, kept(k, rest))

def fresh(ss: +List<Stance>) -> Nat:
  match ss:
    case Nil{}:
      0n
    case Con{Stance{seen, support, newly, total, part}, rest}:
      Nat.add(newly, fresh(rest))

def widest(ss: +List<Stance>) -> Nat:
  match ss:
    case Nil{}:
      0n
    case Con{Stance{seen, support, newly, total, part}, rest}:
      Nat.max(support, widest(rest))

# How many participants the kept stances cover between them.
def covered_by(participants: Nat, +ss: +List<Stance>) -> Nat:
  Nat.min(participants, Nat.max(fresh(ss), widest(ss)))

type Tensions is Data:
  Withheld{}
  Whole{}
  Trimmed{covered: Nat, apart: Bool}

def trim(all: Nat, participants: Nat, +ss: +List<Stance>) -> Tensions:
  match ss:
    case Nil{}:
      Withheld{}
    case Con{s, rest}:
      Bool.pick(Tensions, Nat.is_eq(all, 1n+List.length(&2, Stance, rest)), Whole{},
        Trimmed{covered_by(participants, s <> rest), Bool.not(List.is_empty(&2, Stance, rest))})

def gate(open: Bool, +k: Nat, participants: Nat, +ss: +List<Stance>) -> Tensions:
  match open:
    case False{}:
      Withheld{}
    case True{}:
      trim(List.length(&2, Stance, ss), participants, kept(k, ss))

def tensions(+k: Nat, people: Nat, participants: Nat, +ss: +List<Stance>) -> Tensions:
  gate(Bool.and(reaches(k, people), all_thick(k, ss)), k, participants, ss)

# ---------------------------------------------------------------------------

def unit(b: Bool) -> Nat:
  match b:
    case True{}:
      1n
    case False{}:
      0n

# How many stand before somebody at this place. The best place is 0, and equal
# scores share a place.
def before(places: +List<Nat>, +mine: Nat) -> Nat:
  match places:
    case Nil{}:
      0n
    case Con{p, rest}:
      Nat.add(unit(Nat.is_lt(p, mine)), before(rest, mine))

# A short list has a place for everybody with fewer than `room` before them.
# Equals come in together or not at all, so the list may run over.
def admitted(places: +List<Nat>, mine: Nat, room: Nat) -> Bool:
  Nat.is_lt(before(places, mine), room)
