import Base

# Which groups the opinion map shows. The host measures: it runs k-means, takes
# the silhouettes and counts the answers. These functions decide whether the
# map has groups at all, and how many.

# ---- How many groups to try.

# Below four people, or with everybody on one spot, there is nothing to divide.
def divisible(people: Nat, spots: Nat) -> Bool:
  Nat.is_le(4n, people) && Nat.is_le(2n, spots)

def upward(left: Nat, +k: Nat) -> List<&2, Nat>:
  match left:
    case 0n:
      []
    case 1n+p:
      k <> upward(p, 1n+k)

# From two groups up to five, but fewer than there are points.
def attempts(spots: Nat, points: Nat) -> List<&2, Nat>:
  upward(Nat.sub(Nat.min(5n, Nat.min(spots, Nat.sub(points, 1n))), 1n), 2n)

# ---- Which of them count.

# A point on the map stands for one person or for a cluster of people.
type Dot is Data:
  Dot{group: Nat, people: Nat}

# A division into k groups. The score is its silhouette, where `one` is the
# best there is.
type Split is Data:
  Split{k: Nat, score: Nat, dots: List<&2, Dot>}

type Score is Data:
  Score{k: Nat, score: Nat}

def headcount(dots: List<&2, Dot>, +g: Nat) -> Nat:
  match dots:
    case Nil{}:
      0n
    case Con{Dot{h, w}, rest}:
      Nat.add(Bool.pick(Nat, Nat.is_eq(h, g), w, 0n), headcount(rest, g))

# Every group has at least two people.
def peopled(+k: Nat, +dots: List<&2, Dot>) -> Bool:
  match k:
    case 0n:
      True{}
    case 1n+p:
      Nat.is_le(2n, headcount(dots, p)) && peopled(p, dots)

# At least half of the best score.
def clear(one: Nat, +score: Nat) -> Bool:
  Nat.is_le(one, Nat.add(score, score))

def holds(s: Split, one: Nat) -> Bool:
  match s:
    case Split{k, score, dots}:
      clear(one, score) && peopled(k, dots)

def scored(s: Split) -> Score:
  match s:
    case Split{k, score, dots}:
      Score{k, score}

def keep(ok: Bool, s: Score, rest: List<&2, Score>) -> List<&2, Score>:
  match ok:
    case True{}:
      s <> rest
    case False{}:
      rest

def standing(splits: List<&2, Split>, +one: Nat) -> List<&2, Score>:
  match splits:
    case Nil{}:
      []
    case Con{+s, rest}:
      keep(holds(s, one), scored(s), standing(rest, one))

# ---- Which one is shown.

def better(s: Score, best: Score) -> Score:
  match s best:
    case Score{a, +x} Score{b, +y}:
      Bool.pick(Score, Nat.is_lt(y, x), Score{a, x}, Score{b, y})

def leader(xs: List<&2, Score>, best: Score) -> Score:
  match xs:
    case Nil{}:
      best
    case Con{s, rest}:
      leader(rest, better(s, best))

def score_of(xs: List<&2, Score>, +k: Nat) -> Maybe<&2, Nat>:
  match xs:
    case Nil{}:
      None{}
    case Con{Score{j, x}, rest}:
      Bool.pick(Maybe<&2, Nat>, Nat.is_eq(j, k), Some{x}, score_of(rest, k))

# A new number of groups has to score better by more than a fiftieth.
def margin() -> Nat:
  50n

def steady(one: Nat, best: Nat, prior: Nat) -> Bool:
  Nat.is_le(Nat.mul(margin(), Nat.sub(best, prior)), one)

def smooth(one: Nat, best: Score, k: Nat, prior: Maybe<&2, Nat>) -> Nat:
  match best prior:
    case Score{b, y} None{}:
      b
    case Score{b, y} Some{x}:
      Bool.pick(Nat, steady(one, y, x), k, b)

def number(s: Score) -> Nat:
  match s:
    case Score{k, x}:
      k

def select(+first: Score, +rest: List<&2, Score>, one: Nat, prior: Maybe<&2, Nat>) -> Nat:
  match prior:
    case None{}:
      number(leader(rest, first))
    case Some{+k}:
      smooth(one, leader(rest, first), k, score_of(first <> rest, k))

type Verdict is Data:
  United{}
  Divided{k: Nat}

def choose(xs: List<&2, Score>, one: Nat, prior: Maybe<&2, Nat>) -> Verdict:
  match xs:
    case Nil{}:
      United{}
    case Con{s, rest}:
      Divided{select(s, rest, one, prior)}

# History counts among the splits that hold, and only there.
def settle(splits: List<&2, Split>, +one: Nat, prior: Maybe<&2, Nat>) -> Verdict:
  choose(standing(splits, one), one, prior)

# ---- Whether the votes bear it out. A flat map can turn small, scattered
# differences into perfect groups, so the groups have to explain two thirds of
# all differences between the votes themselves.

# How a group answered one statement: the people in it, and among them the
# agreements, the disagreements and all answers.
type Answers is Data:
  Answers{people: Nat, agrees: Nat, disagrees: Nat, seen: Nat}

def join(a: Answers, b: Answers) -> Answers:
  match a b:
    case Answers{p, x, y, m} Answers{q, u, v, n}:
      Answers{Nat.add(p, q), Nat.add(x, u), Nat.add(y, v), Nat.add(m, n)}

def everybody(row: List<&2, Answers>) -> Answers:
  match row:
    case Nil{}:
      Answers{0n, 0n, 0n, 0n}
    case Con{c, rest}:
      join(c, everybody(rest))

def distance(+x: Nat, +y: Nat) -> Nat:
  Nat.add(Nat.sub(x, y), Nat.sub(y, x))

def square(+x: Nat) -> Nat:
  Nat.mul(x, x)

# Division that rounds up, so that no difference is understated.
def share(a: Nat, +by: Nat) -> Nat:
  match by:
    case 0n:
      0n
    case 1n+p:
      Nat.div(Nat.add(a, p), 1n+p)

# How far a group's balance is from everybody's. Both are over all answers.
def lean(c: Answers, t: Answers) -> Nat:
  match c t:
    case Answers{p, a, d, +n} Answers{q, x, y, +m}:
      distance(Nat.add(Nat.mul(a, m), Nat.mul(n, y)), Nat.add(Nat.mul(d, m), Nat.mul(n, x)))

# The square of that distance, spread over the people in the group. A person
# who gave no answer counts as average.
def apart(c: Answers, t: Answers, fine: Nat) -> Nat:
  match c t:
    case Answers{+p, a, d, n} Answers{q, x, y, +m}:
      share(square(share(Nat.mul(lean(Answers{p, a, d, n}, Answers{q, x, y, m}), fine), m)), p)

def between(row: List<&2, Answers>, +t: Answers, +fine: Nat) -> Nat:
  match row:
    case Nil{}:
      0n
    case Con{c, rest}:
      Nat.add(apart(c, t, fine), between(rest, t, fine))

# All differences between the answers to a statement, rounded down.
def spread(t: Answers, fine: Nat) -> Nat:
  match t:
    case Answers{p, +x, +y, +m}:
      Nat.div(Nat.mul(Nat.sub(Nat.mul(Nat.add(x, y), m), square(distance(x, y))), square(fine)), m)

type Shares is Data:
  Shares{groups: Nat, all: Nat}

def statement(+row: List<&2, Answers>, +fine: Nat, acc: Shares) -> Shares:
  match acc:
    case Shares{g, a}:
      +t = everybody(row)
      Shares{Nat.add(between(row, t, fine), g), Nat.add(spread(t, fine), a)}

def shares(rows: List<&2, List<&2, Answers>>, +fine: Nat, acc: Shares) -> Shares:
  match rows:
    case Nil{}:
      acc
    case Con{row, rest}:
      shares(rest, fine, statement(row, fine, acc))

# Exactly two thirds suffice. Without any difference there is nothing to explain.
def enough(s: Shares) -> Bool:
  match s:
    case Shares{g, +a}:
      Nat.is_lt(0n, a) && Nat.is_le(Nat.mul(2n, a), Nat.mul(3n, g))

# `fine` steps make a one.
def explained(rows: List<&2, List<&2, Answers>>, fine: Nat) -> Bool:
  enough(shares(rows, fine, Shares{0n, 0n}))
