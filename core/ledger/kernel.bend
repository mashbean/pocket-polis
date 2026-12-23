import Base

# The neuron ledger. Every amount is a whole number of millionths of a neuron.
# A price is tokens times a rate per million tokens, so it is exact in this unit
# and nothing here is ever rounded.

# What the coordinator finds stored for one ledger: nothing, something it cannot
# read, or the amount reserved on a day. Days are counted, not written.
type Row is Data:
  Absent{}
  Broken{}
  Held{day: Nat, reserved: Nat}

# The answer to one request. A grant carries the new amount reserved.
type Grant is Data:
  Refused{}
  Granted{reserved: Nat}

def grant(ok: Bool, held: Nat, ask: Nat) -> Grant:
  match ok:
    case True{}:
      Granted{Nat.add(held, ask)}
    case False{}:
      Refused{}

# The request is compared with the room left, so the sum is only formed once it
# is known to stay under the ceiling.
def fits(+held: Nat, +ceiling: Nat, ask: Nat) -> Bool:
  Bool.and(Nat.is_le(held, ceiling), Nat.is_le(ask, Nat.sub(ceiling, held)))

# One generation's own ledger: reserve ask on top of held, under ceiling.
def spend(+held: Nat, ceiling: Nat, +ask: Nat) -> Grant:
  grant(fits(held, ceiling, ask), held, ask)

def left(ceiling: Nat, held: Nat) -> Nat:
  Nat.sub(ceiling, held)

# An amount stored for another day counts for nothing today.
def carried(same_day: Bool, reserved: Nat) -> Nat:
  match same_day:
    case True{}:
      reserved
    case False{}:
      0n

# A ceiling of zero is no budget at all: it refuses even a request for nothing.
def open(ceiling: Nat, held: Nat, ask: Nat) -> Grant:
  match ceiling:
    case 0n:
      Refused{}
    case 1n+c:
      spend(held, 1n+c, ask)

# The daily ledger: reserve ask for today under ceiling.
def reserve(row: Row, today: Nat, ceiling: Nat, ask: Nat) -> Grant:
  match row:
    case Absent{}:
      open(ceiling, 0n, ask)
    case Broken{}:
      Refused{}
    case Held{day, reserved}:
      open(ceiling, carried(Nat.is_eq(day, today), reserved), ask)

# Rates are neurons per million tokens. The fee is whole neurons per call.
type Rate is Data:
  Tier{input: Nat, output: Nat, fee: Nat}

# A price in millionths, or more than this ledger counts.
type Price is Data:
  Priced{micro: Nat}
  Beyond{}

# Every byte of a prompt may be a token, and the chat template adds its own.
def tokens(parts: +List<Nat>, overhead: Nat) -> Nat:
  match parts:
    case Nil{}:
      overhead
    case Con{bytes, rest}:
      Nat.add(bytes, tokens(rest, overhead))

def sum(rate: Rate, input: Nat, output: Nat) -> Nat:
  match rate:
    case Tier{i, o, f}:
      Nat.add(Nat.mul(f, 1000000n), Nat.add(Nat.mul(input, i), Nat.mul(output, o)))

# A hundred million tokens a side, at a million neurons per million tokens and
# a fee of a million neurons, is the most that is counted. It stays under 2^48.
def countable(n: Nat) -> Bool:
  Nat.is_le(n, 100000000n)

def payable(rate: Rate) -> Bool:
  match rate:
    case Tier{i, o, f}:
      Bool.and(Nat.is_le(i, 1000000n), Bool.and(Nat.is_le(o, 1000000n), Nat.is_le(f, 1000000n)))

def priced(ok: Bool, rate: Rate, input: Nat, output: Nat) -> Price:
  match ok:
    case True{}:
      Priced{sum(rate, input, output)}
    case False{}:
      Beyond{}

def cost(+rate: Rate, +input: Nat, +output: Nat) -> Price:
  priced(Bool.and(payable(rate), Bool.and(countable(output), countable(input))), rate, input, output)

# How a list of statements is cut to a byte cap. The ids are always sent whole.
type Plan is Data:
  Unfit{}
  Bare{}
  Texts{each: Nat}

def shared(ok: Bool, count: Nat, headers: Nat, cap: Nat) -> Plan:
  match ok:
    case True{}:
      Texts{Nat.div(Nat.sub(cap, headers), count)}
    case False{}:
      Bare{}

def cut(ok: Bool, count: Nat, +headers: Nat, +cap: Nat) -> Plan:
  match ok:
    case True{}:
      shared(Nat.is_le(headers, cap), count, headers, cap)
    case False{}:
      Unfit{}

# bare is the size of the ids alone, headers their size once each is followed
# by a space for its text. Every statement gets the same share of what is left.
def plan(count: Nat, bare: Nat, +headers: Nat, +cap: Nat) -> Plan:
  cut(Nat.is_le(bare, cap), count, headers, cap)
