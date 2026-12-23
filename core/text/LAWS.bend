import Base
import ./kernel.bend as K

# Reading
# -------
# What a CSV reader takes from the start of a line: the text of the first
# field, and what follows it. The Worker never calls it. It is
# here so that the laws can say what a reader gets back.

type Field is Data:
  Field{text: String, rest: String}

def put(c: Char, f: Field) -> Field:
  match f:
    case Field{text, rest}:
      Field{SCon{c, text}, rest}

# What a character between the quotes turns out to be.
type Role is Data:
  Kept{}
  Held{}
  Past{}

# The role of a character, from the role of the one before it. A quote is
# held until the next character shows what it was: a second quote is kept as
# one quote of the text, and anything else is past the field.
def turn(before: Role, quote: Bool) -> Role:
  match before quote:
    case Kept{} False{}:
      Kept{}
    case Kept{} True{}:
      Held{}
    case Held{} True{}:
      Kept{}
    case Held{} False{}:
      Past{}
    case Past{} _:
      Past{}

# h is the character being read and t is what follows it.
def inside(t: String, h: Char, role: Role) -> Field:
  match t role:
    case t Past{}:
      Field{SNil{}, SCon{h, t}}
    case SNil{} Kept{}:
      Field{SCon{h, SNil{}}, SNil{}}
    case SNil{} Held{}:
      Field{SNil{}, SNil{}}
    case SCon{+n, r} Kept{}:
      put(h, inside(r, n, turn(Kept{}, K.is_quote(n))))
    case SCon{+n, r} Held{}:
      inside(r, n, turn(Held{}, K.is_quote(n)))

# The field after its opening quote.
def quoted(s: String) -> Field:
  match s:
    case SNil{}:
      Field{SNil{}, SNil{}}
    case SCon{+h, t}:
      inside(t, h, turn(Kept{}, K.is_quote(h)))

# A field without quotes runs up to the next comma or line break. stop says
# that h is one.
def unquoted(t: String, h: Char, stop: Bool) -> Field:
  match t stop:
    case t True{}:
      Field{SNil{}, SCon{h, t}}
    case SNil{} False{}:
      Field{SCon{h, SNil{}}, SNil{}}
    case SCon{+n, r} False{}:
      put(h, unquoted(r, n, K.is_break(n)))

def read.at(t: String, +h: Char, quote: Bool) -> Field:
  match quote:
    case True{}:
      quoted(t)
    case False{}:
      unquoted(t, h, K.is_break(h))

def read(s: String) -> Field:
  match s:
    case SNil{}:
      Field{SNil{}, SNil{}}
    case SCon{+h, t}:
      read.at(t, h, K.is_quote(h))

# Steps
# -----
# Rattle proves the laws about quoting by way of these.

law nothing_joined_behind_changes_nothing:
  for s: String
  {String.append(s, SNil{}) == s : String}

law joining_groups_as_you_like:
  for a: String
  for b: String
  for c: String
  {String.append(String.append(a, b), c) == String.append(a, String.append(b, c)) : String}

# Escaping after what is already written is the same as escaping on its own
# and joining the two.
law escaping_writes_behind_what_is_there:
  for +s: String
  for +out: String
  {K.escape(s, out) == String.append(out, K.escape(s, SNil{})) : String}

# A whole field is its opening quote, the escaped text and the closing quote.
law a_quoted_text_is_the_escaped_text_between_quotes:
  for +s: String
  for +tail: String
  {String.append(K.quote(s), tail) == SCon{'"', String.append(K.escape(s, SNil{}), SCon{'"', tail})} : String}

# A quoted text opens and closes with a quote.
law a_quoted_text_opens_and_closes_with_a_quote:
  for +s: String
  {K.quote(s) == SCon{'"', String.append(K.escape(s, SNil{}), "\"")} : String}

# A closing quote closes the field if the text ends behind it, or if anything
# but a second quote follows.
def closes(tail: String) -> Bool:
  match tail:
    case SNil{}:
      True{}
    case SCon{c, more}:
      Bool.not(K.is_quote(c))

law the_end_of_the_text_closes_a_field:
  {closes(SNil{}) == True{} : Bool}

law anything_but_a_quote_closes_a_field:
  for +c: Char
  for more: String
  for apart: {K.is_quote(c) == False{} : Bool}
  {closes(SCon{c, more}) == True{} : Bool}

# Holding such a quote, the reader stops and takes nothing more.
law a_reader_at_the_closing_quote_stops:
  for +tail: String
  for end: {closes(tail) == True{} : Bool}
  {inside(tail, '"', Held{}) == Field{SNil{}, tail} : Field}

# With h kept, the escaped text t and its closing quote read as h and t.
law a_character_and_an_escaped_text_read_back:
  for +t: String
  for +h: Char
  for +tail: String
  for end: {closes(tail) == True{} : Bool}
  {inside(String.append(K.escape(t, SNil{}), SCon{'"', tail}), h, Kept{}) == Field{SCon{h, t}, tail} : Field}

# After the opening quote, an escaped text and its closing quote read as the
# text.
law an_escaped_text_reads_back:
  for +s: String
  for +tail: String
  for end: {closes(tail) == True{} : Bool}
  {quoted(String.append(K.escape(s, SNil{}), SCon{'"', tail})) == Field{s, tail} : Field}

# Once a character needs quotes, the text needs them, whatever follows.
law one_character_can_call_for_quotes:
  for s: String
  {K.needs_quotes.go(s, True{}) == True{} : Bool}

law a_comma_ends_a_plain_field:
  for more: String
  {unquoted(more, ',', True{}) == Field{SNil{}, SCon{',', more}} : Field}

# A text that needs no quotes holds nothing that ends it early.
law a_character_and_a_plain_text_read_back:
  for +t: String
  for +h: Char
  for +more: String
  for plain: {K.needs_quotes.go(t, False{}) == False{} : Bool}
  {unquoted(String.append(t, SCon{',', more}), h, False{}) == Field{SCon{h, t}, SCon{',', more}} : Field}

law a_plain_text_reads_back:
  for +s: String
  for +more: String
  for plain: {K.needs_quotes(s) == False{} : Bool}
  {read(String.append(s, SCon{',', more})) == Field{s, SCon{',', more}} : Field}

# Quoting
# -------

# Reading a quoted text back gives that text, for every text: quotes, commas
# and line breaks included. Nothing is left over.
law a_quoted_text_reads_back:
  for +s: String
  {read(K.quote(s)) == Field{s, ""} : Field}

# A quoted field never ends early. Whatever the text holds, a reader stops at
# the closing quote and is left with exactly what was written after it. The
# one thing that may not follow is another quote, which a reader would take as
# part of the text. The exports write a comma or a line feed there.
law a_quoted_field_ends_at_its_closing_quote:
  for +s: String
  for +next: Char
  for +more: String
  for apart: {K.is_quote(next) == False{} : Bool}
  {read(String.append(K.quote(s), SCon{next, more})) == Field{s, SCon{next, more}} : Field}

# statements.csv quotes a text only where it has to, and a comma follows it.
# Either way the text reads back whole: one left without quotes holds nothing
# that could end it early.
law a_text_reads_back_with_or_without_quotes:
  for +s: String
  for +more: String
  {read(String.append(K.field(s), SCon{',', more})) == Field{s, SCon{',', more}} : Field}

# These four characters are what forces quotes. Nothing else does.
law only_a_quote_a_comma_or_a_line_break_needs_quotes:
  {[K.field("a\"b"), K.field("a,b"), K.field("a\nb"), K.field("a\rb"), K.field("a b;c"), K.field("")] == ["\"a\"\"b\"", "\"a,b\"", "\"a\nb\"", "\"a\rb\"", "a b;c", ""] : List<String>}

# Formulas
# --------

# A spreadsheet runs a cell that opens with one of the four signs, a tab or a
# carriage return.
law the_signs_open_a_formula:
  {[K.starts("=1+1"), K.starts("+1+1"), K.starts("-2+3"), K.starts("@SUM(A1)"), K.starts("\tx"), K.starts("\rx")] == [True{}, True{}, True{}, True{}, True{}, True{}] : List<Bool>}

# So do their look-alikes: full-width = + - @, the minus sign, and the small
# + - = @.
law the_lookalike_signs_open_a_formula:
  {[K.is_starter(Chr{65309}), K.is_starter(Chr{65291}), K.is_starter(Chr{65293}), K.is_starter(Chr{65312}), K.is_starter(Chr{8722}), K.is_starter(Chr{65122}), K.is_starter(Chr{65123}), K.is_starter(Chr{65126}), K.is_starter(Chr{65131})] == [True{}, True{}, True{}, True{}, True{}, True{}, True{}, True{}, True{}] : List<Bool>}

# A letter, a digit, a quote, the apostrophe and an empty text do not. A sign
# further in does not count.
law ordinary_text_opens_no_formula:
  {[K.starts("a=b"), K.starts("1+1"), K.starts("\"=1"), K.starts("'=1"), K.starts("")] == [False{}, False{}, False{}, False{}, False{}] : List<Bool>}

# A text that opens with a trigger always gets an apostrophe in front and
# keeps every character it had. The other two views cannot take that away.
law a_formula_is_always_neutralised:
  for +c: Char
  for +rest: String
  for bare: String
  for folded: String
  for opens: {K.is_starter(c) == True{} : Bool}
  {K.neutral(SCon{c, rest}, bare, folded) == SCon{'\'', SCon{c, rest}} : String}

# A trigger behind invisible characters counts as well.
law a_hidden_formula_is_neutralised:
  for +shown: String
  for bare: String
  for folded: String
  for opens: {K.starts(bare) == True{} : Bool}
  {K.neutral(shown, bare, folded) == SCon{'\'', shown} : String}

# So does one that only appears once a spreadsheet folds the text.
law a_folded_formula_is_neutralised:
  for +shown: String
  for bare: String
  for folded: String
  for opens: {K.starts(folded) == True{} : Bool}
  {K.neutral(shown, bare, folded) == SCon{'\'', shown} : String}

# A text that opens no formula in any of the three views is written as it is.
law other_text_is_left_alone:
  for +shown: String
  for bare: String
  for folded: String
  for first: {K.starts(shown) == False{} : Bool}
  for second: {K.starts(bare) == False{} : Bool}
  for third: {K.starts(folded) == False{} : Bool}
  {K.neutral(shown, bare, folded) == shown : String}

# Moderation
# ----------

# Only the stored words approved and rejected are a decision.
law approved_and_rejected_are_decisions:
  {[K.moderation("approved"), K.moderation("rejected")] == [K.Approved{}, K.Rejected{}] : List<K.Moderation>}

# Nothing else is: a comment still pending, an empty status, another case, a
# stray space. None of them is shown as approved.
law nothing_else_is_a_decision:
  {[K.moderation("pending"), K.moderation(""), K.moderation("Approved"), K.moderation("approved "), K.moderation("REJECTED")] == [K.Unmoderated{}, K.Unmoderated{}, K.Unmoderated{}, K.Unmoderated{}, K.Unmoderated{}] : List<K.Moderation>}

# Vote times
# --------

# The clock never shows a time that does not exist.
law an_hour_is_below_24:
  for +s: Nat
  {Nat.is_lt(K.hour(s), 24n) == True{} : Bool}

law a_minute_is_below_60:
  for +s: Nat
  {Nat.is_lt(K.minute(s), 60n) == True{} : Bool}

law a_second_is_below_60:
  for +s: Nat
  {Nat.is_lt(K.second(s), 60n) == True{} : Bool}

law a_weekday_is_below_7:
  for +days: Nat
  {Nat.is_lt(K.weekday(days), 7n) == True{} : Bool}

# Milliseconds are dropped, never rounded up, and both time cells of a comment
# show the same whole second.
law the_timestamp_drops_the_milliseconds:
  for +s: Nat
  for +ms: Nat
  for within: {Nat.is_lt(ms, 1000n) == True{} : Bool}
  {K.seconds(Nat.add(Nat.mul(s, 1000n), ms)) == s : Nat}

law the_datetime_shows_the_same_second:
  for ms: Nat
  {K.datetime(ms) == K.stamp(K.seconds(ms)) : String}

# The clock reads what went in: the seconds past a whole minute, the minutes
# past a whole hour, the hours past a whole day.
law seconds_past_the_minute_are_shown:
  for +q: Nat
  for +s: Nat
  for within: {Nat.is_lt(s, 60n) == True{} : Bool}
  {K.second(Nat.add(Nat.mul(q, 60n), s)) == s : Nat}

law minutes_past_the_hour_are_shown:
  for +q: Nat
  for +m: Nat
  for +s: Nat
  for minutes: {Nat.is_lt(m, 60n) == True{} : Bool}
  for seconds: {Nat.is_lt(s, 60n) == True{} : Bool}
  {K.minute(Nat.add(Nat.mul(Nat.add(Nat.mul(q, 60n), m), 60n), s)) == m : Nat}

law hours_past_midnight_are_shown:
  for +q: Nat
  for +h: Nat
  for +rest: Nat
  for hours: {Nat.is_lt(h, 24n) == True{} : Bool}
  for within: {Nat.is_lt(rest, 3600n) == True{} : Bool}
  {K.hour(Nat.add(Nat.mul(Nat.add(Nat.mul(q, 24n), h), 3600n), rest)) == h : Nat}

# 1 January 1970 was a Thursday, and the same weekday comes back every seven
# days. That fixes the weekday of every day.
law the_first_week_reads_right:
  {[K.day_name(K.weekday(0n)), K.day_name(K.weekday(1n)), K.day_name(K.weekday(2n)), K.day_name(K.weekday(3n)), K.day_name(K.weekday(4n)), K.day_name(K.weekday(5n)), K.day_name(K.weekday(6n))] == ["Thu", "Fri", "Sat", "Sun", "Mon", "Tue", "Wed"] : List<String>}

law a_week_later_is_the_same_weekday:
  for +days: Nat
  {K.weekday(7n+days) == K.weekday(days) : Nat}

# A year's days are counted from 1 March, so that a leap day comes last. In
# the year that began in March 1999: its first day, the last of April, the
# turn of the year, and the end of February 2000. Which years have a leap day
# is left open here: it was compared with JavaScript's calendar day by day.
law the_days_of_a_year_read_right:
  {[K.date_text(K.date.at(4n, 399n, 0n)), K.date_text(K.date.at(4n, 399n, 60n)), K.date_text(K.date.at(4n, 399n, 305n)), K.date_text(K.date.at(4n, 399n, 306n)), K.date_text(K.date.at(4n, 399n, 364n)), K.date_text(K.date.at(4n, 399n, 365n))] == ["Mar 01 1999", "Apr 30 1999", "Dec 31 1999", "Jan 01 2000", "Feb 28 2000", "Feb 29 2000"] : List<String>}

# The first second of 1970, a Thursday, as pol.is writes it. January is
# month 10 counted from March.
law the_first_second_reads_right:
  {K.moment(4n, K.Date{1970n, 10n, 1n}, 0n) == "Thu Jan 01 1970 00:00:00 GMT+0000 (Coordinated Universal Time)" : String}

# Rows
# ----

# A seed statement is the host's, whatever author number it carries.
law a_seed_is_the_hosts:
  for author: Nat
  {K.is_host(True{}, author) == True{} : Bool}

# So is one with author number 0.
law author_zero_is_the_host:
  {K.is_host(False{}, 0n) == True{} : Bool}

# A participant's statement is never passed off as the host's. It carries the
# participant's number, as votes.csv does.
law a_participant_is_not_the_host:
  for p: Nat
  {K.is_host(False{}, 1n+p) == False{} : Bool}

law a_participant_keeps_their_number:
  for +p: Nat
  {K.interview(False{}, 1n+p) == String.append("p", Nat.show(1n+p)) : String}

# The text is the last cell of its row in comments.csv and tttc.csv. A line
# break inside the text never starts a new row: a reader takes the whole text
# and is left with the row's own line feed.
law the_text_cell_ends_its_row:
  for +body: String
  {read(K.last_cell(body)) == Field{body, "\n"} : Field}
