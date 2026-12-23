import Base

# Text for the three CSV exports: quoting, the guard against spreadsheet
# formulas, the moderation mark, published vote times and the row layouts.

# Quoting
# -------

def is_quote(c: Char) -> Bool:
  Char.is_eq(c, '"')

# A character as it stands between quotes: a quote stands twice.
def written(+c: Char, quote: Bool) -> String:
  match quote:
    case True{}:
      SCon{c, SCon{c, SNil{}}}
    case False{}:
      SCon{c, SNil{}}

# s between quotes, written behind out. No call stays open per character, so
# a long comment cannot exhaust the stack.
def escape(s: String, out: String) -> String:
  match s:
    case SNil{}:
      out
    case SCon{+h, t}:
      escape(t, String.append(out, written(h, is_quote(h))))

def quote(s: String) -> String:
  String.append(escape(s, "\""), "\"")

# A comma or a line break ends a field that has no quotes around it.
def is_break(+c: Char) -> Bool:
  Bool.or(Char.is_eq(c, ','), Bool.or(Char.is_eq(c, '\n'), Char.is_eq(c, '\r')))

# found says that a character before s needs quotes.
def needs_quotes.go(s: String, found: Bool) -> Bool:
  match s found:
    case s True{}:
      True{}
    case SNil{} False{}:
      False{}
    case SCon{+h, t} False{}:
      needs_quotes.go(t, Bool.or(is_quote(h), is_break(h)))

def needs_quotes(s: String) -> Bool:
  needs_quotes.go(s, False{})

def field.if(s: String, quoted: Bool) -> String:
  match quoted:
    case True{}:
      quote(s)
    case False{}:
      s

# Quotes only where the text could otherwise be split or misread.
def field(+s: String) -> String:
  field.if(s, needs_quotes(s))

# Formulas
# --------
# A spreadsheet runs a cell that opens with one of these: = + - @, a tab, a
# carriage return, and the full-width, minus-sign and small forms of the four
# signs.

def among(+x: U32, codes: List<U32>) -> Bool:
  match codes:
    case Nil{}:
      False{}
    case Con{c, rest}:
      Bool.or(U32.is_eq(x, c), among(x, rest))

def is_starter(c: Char) -> Bool:
  among(Char.to_u32(c), [61, 43, 45, 64, 9, 13, 65309, 65291, 65293, 65312, 8722, 65122, 65123, 65126, 65131])

def starts(s: String) -> Bool:
  match s:
    case SNil{}:
      False{}
    case SCon{h, t}:
      is_starter(h)

def armed(text: String, risky: Bool) -> String:
  match risky:
    case True{}:
      SCon{'\'', text}
    case False{}:
      text

# The same text seen three ways: as it is written, without the invisible
# characters in front of it, and as a spreadsheet may fold it (compatibility
# form, past its leading space). An apostrophe goes in front if any of the
# three opens a formula.
def neutral(+shown: String, bare: String, folded: String) -> String:
  armed(shown, Bool.or(starts(shown), Bool.or(starts(bare), starts(folded))))

# Moderation
# ----------

type Moderation is Data:
  Approved{}
  Rejected{}
  Unmoderated{}

def moderation.if(approved: Bool, rejected: Bool) -> Moderation:
  match approved rejected:
    case True{} _:
      Approved{}
    case False{} True{}:
      Rejected{}
    case False{} False{}:
      Unmoderated{}

# Only the stored words "approved" and "rejected" count as a decision.
def moderation(+status: String) -> Moderation:
  moderation.if(String.eq(status, "approved"), String.eq(status, "rejected"))

# Vote times
# --------

def seconds(ms: Nat) -> Nat:
  Nat.div(ms, 1000n)

def hour(s: Nat) -> Nat:
  Nat.mod(Nat.div(s, 3600n), 24n)

def minute(s: Nat) -> Nat:
  Nat.mod(Nat.div(s, 60n), 60n)

def second(s: Nat) -> Nat:
  Nat.mod(s, 60n)

# 1 January 1970 was a Thursday. Sunday is 0.
def weekday(days: Nat) -> Nat:
  Nat.mod(Nat.add(days, 4n), 7n)

# A date of the Gregorian calendar. Months count from March, so that the leap
# day is the last day of its year.
type Date is Data:
  Date{year: Nat, month: Nat, day: Nat}

def year.if(y: Nat, late: Bool) -> Nat:
  match late:
    case True{}:
      1n+y
    case False{}:
      y

def date.at(+era: Nat, +yoe: Nat, +doy: Nat) -> Date:
  +mp = Nat.div(Nat.add(Nat.mul(5n, doy), 2n), 153n)
  Date{
    year.if(Nat.add(yoe, Nat.mul(era, 400n)), Nat.is_ge(mp, 10n)),
    mp,
    1n+Nat.sub(doy, Nat.div(Nat.add(Nat.mul(153n, mp), 2n), 5n))}

def date.in(+era: Nat, +doe: Nat, +yoe: Nat) -> Date:
  date.at(era, yoe, Nat.sub(doe, Nat.sub(Nat.add(Nat.mul(365n, yoe), Nat.div(yoe, 4n)), Nat.div(yoe, 100n))))

def date.of(+era: Nat, +doe: Nat) -> Date:
  date.in(era, doe, Nat.div(Nat.sub(Nat.sub(Nat.add(doe, Nat.div(doe, 36524n)), Nat.div(doe, 1460n)), Nat.div(doe, 146096n)), 365n))

# The date of a day counted from 1970, by 400-year eras that start on 1 March.
def date(days: Nat) -> Date:
  +z = Nat.add(days, 719468n)
  date.of(Nat.div(z, 146097n), Nat.mod(z, 146097n))

def day_name(n: Nat) -> String:
  String.take(String.drop("SunMonTueWedThuFriSat", Nat.mul(3n, n)), 3n)

def month_name(n: Nat) -> String:
  String.take(String.drop("MarAprMayJunJulAugSepOctNovDecJanFeb", Nat.mul(3n, n)), 3n)

def two.if(text: String, short: Bool) -> String:
  match short:
    case True{}:
      SCon{'0', text}
    case False{}:
      text

def two(+n: Nat) -> String:
  two.if(Nat.show(n), Nat.is_lt(n, 10n))

def date_text(d: Date) -> String:
  match d:
    case Date{y, m, d}:
      month_name(m) ++ " " ++ two(d) ++ " " ++ Nat.show(y)

def clock_text(+s: Nat) -> String:
  two(hour(s)) ++ ":" ++ two(minute(s)) ++ ":" ++ two(second(s))

# A whole second, as JavaScript prints a date in UTC.
def moment(weekday: Nat, d: Date, s: Nat) -> String:
  day_name(weekday) ++ " " ++ date_text(d) ++ " " ++ clock_text(s) ++ " GMT+0000 (Coordinated Universal Time)"

def stamp(+s: Nat) -> String:
  +days = Nat.div(s, 86400n)
  moment(weekday(days), date(days), s)

def datetime(ms: Nat) -> String:
  stamp(seconds(ms))

# Rows
# ----
# Each line ends with a line feed. The cells that hold numbers arrive as text.
# Every text is its own argument: the JavaScript boundary only makes a text
# well formed when it is one.

def is_host(seed: Bool, author: Nat) -> Bool:
  match seed author:
    case True{} _:
      True{}
    case False{} 0n:
      True{}
    case False{} 1n+p:
      False{}

def interview.if(author: Nat, host: Bool) -> String:
  match host:
    case True{}:
      "host"
    case False{}:
      "p" ++ Nat.show(author)

# Who a statement came from: the host for a seed, else the participant's
# number in votes.csv.
def interview(seed: Bool, +author: Nat) -> String:
  interview.if(author, is_host(seed, author))

# The text cell comes last in comments.csv and tttc.csv, then the line feed.
def last_cell(body: String) -> String:
  String.append(quote(body), "\n")

# timestamp,datetime,comment-id,author-id,agrees,disagrees,moderated,comment-body
def comment_line(+at: Nat, id: String, author: String, agrees: String, disagrees: String, moderated: String, body: String) -> String:
  Nat.show(seconds(at)) ++ "," ++ datetime(at) ++ "," ++ id ++ "," ++ author ++ "," ++ agrees ++ "," ++ disagrees ++ "," ++ moderated ++ "," ++ last_cell(body)

# id,interview,comment
def statement_line(id: String, seed: Bool, author: Nat, body: String) -> String:
  "statement-" ++ id ++ "," ++ interview(seed, author) ++ "," ++ last_cell(body)
