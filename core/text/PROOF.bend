import Base
import ./LAWS.bend as L
import ./kernel.bend as K

# Texts
# -----

def L.nothing_joined_behind_changes_nothing(s):
  match s:
    case SNil{}:
      {==}
    case SCon{h, t}:
      %L.nothing_joined_behind_changes_nothing(t) : {SCon{h, String.append(t, SNil{})} == SCon{h, _} : String}
      {==}

def L.joining_groups_as_you_like(a, b, c):
  match a:
    case SNil{}:
      {==}
    case SCon{h, t}:
      %L.joining_groups_as_you_like(t, b, c) : {SCon{h, String.append(String.append(t, b), c)} == SCon{h, _} : String}
      {==}

def L.escaping_writes_behind_what_is_there(s, out):
  match s:
    case SNil{}:
      %L.nothing_joined_behind_changes_nothing(out) : {_ == String.append(out, SNil{}) : String}
      {==}
    case SCon{+h, +t}:
      %Equal.sym(String, K.escape(t, K.written(h, K.is_quote(h))), String.append(K.written(h, K.is_quote(h)), K.escape(t, SNil{})), L.escaping_writes_behind_what_is_there(t, K.written(h, K.is_quote(h)))) : {K.escape(t, String.append(out, K.written(h, K.is_quote(h)))) == String.append(out, _) : String}
      %L.joining_groups_as_you_like(out, K.written(h, K.is_quote(h)), K.escape(t, SNil{})) : {K.escape(t, String.append(out, K.written(h, K.is_quote(h)))) == _ : String}
      L.escaping_writes_behind_what_is_there(t, String.append(out, K.written(h, K.is_quote(h))))

# Numbers
# -------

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

law add_assoc:
  for a: Nat
  for b: Nat
  for c: Nat
  {Nat.add(Nat.add(a, b), c) == Nat.add(a, Nat.add(b, c)) : Nat}
def add_assoc(a, b, c):
  match a:
    case 0n:
      {==}
    case 1n+p:
      %add_assoc(p, b, c) : {1n+Nat.add(Nat.add(p, b), c) == 1n+_ : Nat}
      {==}

law below_sum:
  for +m: Nat
  for +r: Nat
  {Nat.is_lt(r, 1n+Nat.add(m, r)) == True{} : Bool}
def below_sum(m, r):
  match r:
    case 0n:
      {==}
    case 1n+q:
      %Equal.sym(Nat, Nat.add(m, 1n+q), 1n+Nat.add(m, q), add_succ(m, q)) : {Nat.is_lt(q, _) == True{} : Bool}
      below_sum(m, q)

# A claim that false is true proves anything.
def holds(b: Bool) -> Type:
  match b:
    case True{}:
      Unit
    case False{}:
      Empty

law no:
  for e: {False{} == True{} : Bool}
  Empty
def no(e):
  %Equal.sym(Bool, False{}, True{}, e) : holds(_)
  Unit{}

def gone(-A: Type, x: Empty) -> A:
  match x:

# Division
# --------
# Long division counts n down. m is what is left of the current divisor, d
# the quotient so far and r the remainder so far.

# The remainder never passes what is left to count.
law remainder_is_small:
  for +n: Nat
  for +m: Nat
  for +d: Nat
  for +r: Nat
  {Nat.is_lt(Nat.mod.go(Nat.divmod.go(n, m, d, r)), 1n+Nat.add(m, r)) == True{} : Bool}
def remainder_is_small(n, m, d, r):
  match n:
    case 0n:
      below_sum(m, r)
    case 1n+np:
      match m:
        case 0n:
          %add_zero(r) : {Nat.is_lt(Nat.mod.go(Nat.divmod.go(np, r, 1n+d, 0n)), 1n+_) == True{} : Bool}
          remainder_is_small(np, r, 1n+d, 0n)
        case 1n+mp:
          %add_succ(mp, r) : {Nat.is_lt(Nat.mod.go(Nat.divmod.go(np, mp, d, 1n+r)), 1n+_) == True{} : Bool}
          remainder_is_small(np, mp, d, 1n+r)

law mod_is_small:
  for +n: Nat
  for +p: Nat
  {Nat.is_lt(Nat.mod(n, 1n+p), 1n+p) == True{} : Bool}
def mod_is_small(n, p):
  %add_zero(p) : {Nat.is_lt(Nat.mod.go(Nat.divmod.go(n, p, 0n, 0n)), 1n+_) == True{} : Bool}
  remainder_is_small(n, p, 0n, 0n)

# Fewer steps than the divisor has left only add to the remainder.
law go_rest:
  for +a: Nat
  for +m: Nat
  for +d: Nat
  for +r: Nat
  for within: {Nat.is_lt(a, 1n+m) == True{} : Bool}
  {Nat.divmod.go(a, m, d, r) == (d, Nat.add(a, r)) : Nat & Nat}
def go_rest(a, m, d, r, within):
  match a m:
    case 0n m:
      {==}
    case 1n 0n:
      gone({Nat.divmod.go(1n, 0n, d, r) == (d, 1n+r) : Nat & Nat}, no(within))
    case 2n+x 0n:
      gone({Nat.divmod.go(2n+x, 0n, d, r) == (d, 2n+Nat.add(x, r)) : Nat & Nat}, no(within))
    case 1n+ap 1n+mp:
      %add_succ(ap, r) : {Nat.divmod.go(ap, mp, d, 1n+r) == (d, _) : Nat & Nat}
      go_rest(ap, mp, d, 1n+r, within)

# What is left of the divisor, taken off n, adds one to the quotient.
law go_block:
  for +m: Nat
  for +n: Nat
  for +d: Nat
  for +r: Nat
  {Nat.divmod.go(Nat.add(1n+m, n), m, d, r) == Nat.divmod.go(n, Nat.add(m, r), 1n+d, 0n) : Nat & Nat}
def go_block(m, n, d, r):
  match m:
    case 0n:
      {==}
    case 1n+mp:
      %add_succ(mp, r) : {Nat.divmod.go(Nat.add(1n+mp, n), mp, d, 1n+r) == Nat.divmod.go(n, _, 1n+d, 0n) : Nat & Nat}
      go_block(mp, n, d, 1n+r)

# q whole divisors, taken off n, add q to the quotient.
law go_whole:
  for +q: Nat
  for +m: Nat
  for +n: Nat
  for +d: Nat
  {Nat.divmod.go(Nat.add(Nat.mul(q, 1n+m), n), m, d, 0n) == Nat.divmod.go(n, m, Nat.add(q, d), 0n) : Nat & Nat}
def go_whole(q, m, n, d):
  match q:
    case 0n:
      {==}
    case 1n+p:
      %Equal.sym(Nat, Nat.add(Nat.add(m, Nat.mul(p, 1n+m)), n), Nat.add(m, Nat.add(Nat.mul(p, 1n+m), n)), add_assoc(m, Nat.mul(p, 1n+m), n)) : {Nat.divmod.go(1n+_, m, d, 0n) == Nat.divmod.go(n, m, 1n+Nat.add(p, d), 0n) : Nat & Nat}
      %add_succ(p, d) : {Nat.divmod.go(1n+Nat.add(m, Nat.add(Nat.mul(p, 1n+m), n)), m, d, 0n) == Nat.divmod.go(n, m, _, 0n) : Nat & Nat}
      %go_whole(p, m, n, 1n+d) : {Nat.divmod.go(1n+Nat.add(m, Nat.add(Nat.mul(p, 1n+m), n)), m, d, 0n) == _ : Nat & Nat}
      %add_zero(m) : {Nat.divmod.go(1n+Nat.add(m, Nat.add(Nat.mul(p, 1n+m), n)), m, d, 0n) == Nat.divmod.go(Nat.add(Nat.mul(p, 1n+m), n), _, 1n+d, 0n) : Nat & Nat}
      go_block(m, Nat.add(Nat.mul(p, 1n+m), n), d, 0n)

# Dividing q divisors and a smaller rest gives back q and the rest.
law divmod_of_parts:
  for +q: Nat
  for +m: Nat
  for +a: Nat
  for within: {Nat.is_lt(a, 1n+m) == True{} : Bool}
  {Nat.divmod(Nat.add(Nat.mul(q, 1n+m), a), 1n+m) == (q, a) : Nat & Nat}
def divmod_of_parts(q, m, a, within):
  %add_zero(a) : {Nat.divmod.go(Nat.add(Nat.mul(q, 1n+m), a), m, 0n, 0n) == (q, _) : Nat & Nat}
  %add_zero(q) : {Nat.divmod.go(Nat.add(Nat.mul(q, 1n+m), a), m, 0n, 0n) == (_, Nat.add(a, 0n)) : Nat & Nat}
  %go_rest(a, m, Nat.add(q, 0n), 0n, within) : {Nat.divmod.go(Nat.add(Nat.mul(q, 1n+m), a), m, 0n, 0n) == _ : Nat & Nat}
  go_whole(q, m, a, 0n)

law div_of_parts:
  for +q: Nat
  for +u: Nat
  for +a: Nat
  for within: {Nat.is_lt(a, u) == True{} : Bool}
  {Nat.div(Nat.add(Nat.mul(q, u), a), u) == q : Nat}
def div_of_parts(q, u, a, within):
  match u a:
    case 0n 0n:
      gone({Nat.div(Nat.add(Nat.mul(q, 0n), 0n), 0n) == q : Nat}, no(within))
    case 0n 1n+x:
      gone({Nat.div(Nat.add(Nat.mul(q, 0n), 1n+x), 0n) == q : Nat}, no(within))
    case 1n+m a:
      %Equal.sym(Nat & Nat, Nat.divmod(Nat.add(Nat.mul(q, 1n+m), a), 1n+m), (q, a), divmod_of_parts(q, m, a, within)) : {Nat.div.go(_) == q : Nat}
      {==}

law mod_of_parts:
  for +q: Nat
  for +u: Nat
  for +a: Nat
  for within: {Nat.is_lt(a, u) == True{} : Bool}
  {Nat.mod(Nat.add(Nat.mul(q, u), a), u) == a : Nat}
def mod_of_parts(q, u, a, within):
  match u a:
    case 0n 0n:
      gone({Nat.mod(Nat.add(Nat.mul(q, 0n), 0n), 0n) == 0n : Nat}, no(within))
    case 0n 1n+x:
      gone({Nat.mod(Nat.add(Nat.mul(q, 0n), 1n+x), 0n) == 1n+x : Nat}, no(within))
    case 1n+m a:
      %Equal.sym(Nat & Nat, Nat.divmod(Nat.add(Nat.mul(q, 1n+m), a), 1n+m), (q, a), divmod_of_parts(q, m, a, within)) : {Nat.mod.go(_) == a : Nat}
      {==}

# The remainder does not depend on the quotient so far.
law remainder_ignores_quotient:
  for +n: Nat
  for +m: Nat
  for +d: Nat
  for +e: Nat
  for +r: Nat
  {Nat.mod.go(Nat.divmod.go(n, m, d, r)) == Nat.mod.go(Nat.divmod.go(n, m, e, r)) : Nat}
def remainder_ignores_quotient(n, m, d, e, r):
  match n:
    case 0n:
      {==}
    case 1n+np:
      match m:
        case 0n:
          remainder_ignores_quotient(np, r, 1n+d, 1n+e, 0n)
        case 1n+mp:
          remainder_ignores_quotient(np, mp, d, e, 1n+r)

# Quoting
# -------
# close says that the reader, holding the closing quote, stops in front of
# what follows it.

law kept_step:
  for +t: String
  for +g: Char
  for +h: Char
  for +tail: String
  for q: Bool
  for +e: {q == K.is_quote(g) : Bool}
  for ih: {L.inside(String.append(K.escape(t, SNil{}), SCon{'"', tail}), g, L.Kept{}) == L.Field{SCon{g, t}, tail} : L.Field}
  {L.inside(String.append(K.escape(t, K.written(g, q)), SCon{'"', tail}), h, L.Kept{}) == L.Field{SCon{h, SCon{g, t}}, tail} : L.Field}
def kept_step(t, g, h, tail, q, e, ih):
  match q:
    case True{}:
      %Equal.sym(String, K.escape(t, SCon{g, SCon{g, SNil{}}}), SCon{g, SCon{g, K.escape(t, SNil{})}}, L.escaping_writes_behind_what_is_there(t, SCon{g, SCon{g, SNil{}}})) : {L.inside(String.append(_, SCon{'"', tail}), h, L.Kept{}) == L.Field{SCon{h, SCon{g, t}}, tail} : L.Field}
      %e : {L.put(h, L.inside(SCon{g, String.append(K.escape(t, SNil{}), SCon{'"', tail})}, g, L.turn(L.Kept{}, _))) == L.Field{SCon{h, SCon{g, t}}, tail} : L.Field}
      %e : {L.put(h, L.inside(String.append(K.escape(t, SNil{}), SCon{'"', tail}), g, L.turn(L.Held{}, _))) == L.Field{SCon{h, SCon{g, t}}, tail} : L.Field}
      %Equal.sym(L.Field, L.inside(String.append(K.escape(t, SNil{}), SCon{'"', tail}), g, L.Kept{}), L.Field{SCon{g, t}, tail}, ih) : {L.put(h, _) == L.Field{SCon{h, SCon{g, t}}, tail} : L.Field}
      {==}
    case False{}:
      %Equal.sym(String, K.escape(t, SCon{g, SNil{}}), SCon{g, K.escape(t, SNil{})}, L.escaping_writes_behind_what_is_there(t, SCon{g, SNil{}})) : {L.inside(String.append(_, SCon{'"', tail}), h, L.Kept{}) == L.Field{SCon{h, SCon{g, t}}, tail} : L.Field}
      %e : {L.put(h, L.inside(String.append(K.escape(t, SNil{}), SCon{'"', tail}), g, L.turn(L.Kept{}, _))) == L.Field{SCon{h, SCon{g, t}}, tail} : L.Field}
      %Equal.sym(L.Field, L.inside(String.append(K.escape(t, SNil{}), SCon{'"', tail}), g, L.Kept{}), L.Field{SCon{g, t}, tail}, ih) : {L.put(h, _) == L.Field{SCon{h, SCon{g, t}}, tail} : L.Field}
      {==}

# With h kept, the escaped text t and its closing quote read as h and t.
law kept_reads:
  for +t: String
  for +h: Char
  for +tail: String
  for +close: {L.inside(tail, '"', L.Held{}) == L.Field{SNil{}, tail} : L.Field}
  {L.inside(String.append(K.escape(t, SNil{}), SCon{'"', tail}), h, L.Kept{}) == L.Field{SCon{h, t}, tail} : L.Field}
def kept_reads(t, h, tail, close):
  match t:
    case SNil{}:
      %Equal.sym(L.Field, L.inside(tail, '"', L.Held{}), L.Field{SNil{}, tail}, close) : {L.put(h, _) == L.Field{SCon{h, SNil{}}, tail} : L.Field}
      {==}
    case SCon{+g, +r}:
      kept_step(r, g, h, tail, K.is_quote(g), {==}, kept_reads(r, g, tail, close))

law quoted_step:
  for +t: String
  for +h: Char
  for +tail: String
  for q: Bool
  for +e: {q == K.is_quote(h) : Bool}
  for ih: {L.inside(String.append(K.escape(t, SNil{}), SCon{'"', tail}), h, L.Kept{}) == L.Field{SCon{h, t}, tail} : L.Field}
  {L.quoted(String.append(K.escape(t, K.written(h, q)), SCon{'"', tail})) == L.Field{SCon{h, t}, tail} : L.Field}
def quoted_step(t, h, tail, q, e, ih):
  match q:
    case True{}:
      %Equal.sym(String, K.escape(t, SCon{h, SCon{h, SNil{}}}), SCon{h, SCon{h, K.escape(t, SNil{})}}, L.escaping_writes_behind_what_is_there(t, SCon{h, SCon{h, SNil{}}})) : {L.quoted(String.append(_, SCon{'"', tail})) == L.Field{SCon{h, t}, tail} : L.Field}
      %e : {L.inside(SCon{h, String.append(K.escape(t, SNil{}), SCon{'"', tail})}, h, L.turn(L.Kept{}, _)) == L.Field{SCon{h, t}, tail} : L.Field}
      %e : {L.inside(String.append(K.escape(t, SNil{}), SCon{'"', tail}), h, L.turn(L.Held{}, _)) == L.Field{SCon{h, t}, tail} : L.Field}
      ih
    case False{}:
      %Equal.sym(String, K.escape(t, SCon{h, SNil{}}), SCon{h, K.escape(t, SNil{})}, L.escaping_writes_behind_what_is_there(t, SCon{h, SNil{}})) : {L.quoted(String.append(_, SCon{'"', tail})) == L.Field{SCon{h, t}, tail} : L.Field}
      %e : {L.inside(String.append(K.escape(t, SNil{}), SCon{'"', tail}), h, L.turn(L.Kept{}, _)) == L.Field{SCon{h, t}, tail} : L.Field}
      ih

# After the opening quote, an escaped text and its closing quote read as the text.
law quoted_reads:
  for +s: String
  for +tail: String
  for +close: {L.inside(tail, '"', L.Held{}) == L.Field{SNil{}, tail} : L.Field}
  {L.quoted(String.append(K.escape(s, SNil{}), SCon{'"', tail})) == L.Field{s, tail} : L.Field}
def quoted_reads(s, tail, close):
  match s:
    case SNil{}:
      close
    case SCon{+h, +t}:
      quoted_step(t, h, tail, K.is_quote(h), {==}, kept_reads(t, h, tail, close))

def L.a_quoted_text_is_the_escaped_text_between_quotes(s, tail):
  %Equal.sym(String, K.escape(s, "\""), SCon{'"', K.escape(s, SNil{})}, L.escaping_writes_behind_what_is_there(s, "\"")) : {String.append(String.append(_, "\""), tail) == SCon{'"', String.append(K.escape(s, SNil{}), SCon{'"', tail})} : String}
  %Equal.sym(String, String.append(String.append(K.escape(s, SNil{}), "\""), tail), String.append(K.escape(s, SNil{}), SCon{'"', tail}), L.joining_groups_as_you_like(K.escape(s, SNil{}), "\"", tail)) : {SCon{'"', _} == SCon{'"', String.append(K.escape(s, SNil{}), SCon{'"', tail})} : String}
  {==}

def L.a_quoted_text_opens_and_closes_with_a_quote(s):
  %Equal.sym(String, K.escape(s, "\""), SCon{'"', K.escape(s, SNil{})}, L.escaping_writes_behind_what_is_there(s, "\"")) : {String.append(_, "\"") == SCon{'"', String.append(K.escape(s, SNil{}), "\"")} : String}
  {==}

def L.a_quoted_text_reads_back(s):
  %L.nothing_joined_behind_changes_nothing(K.quote(s)) : {L.read(_) == L.Field{s, SNil{}} : L.Field}
  %Equal.sym(String, String.append(K.quote(s), SNil{}), SCon{'"', String.append(K.escape(s, SNil{}), SCon{'"', SNil{}})}, L.a_quoted_text_is_the_escaped_text_between_quotes(s, SNil{})) : {L.read(_) == L.Field{s, SNil{}} : L.Field}
  quoted_reads(s, SNil{}, {==})

# Holding the closing quote, the reader stops in front of anything but a quote.
law stops:
  for +next: Char
  for +more: String
  for apart: {K.is_quote(next) == False{} : Bool}
  {L.inside(SCon{next, more}, '"', L.Held{}) == L.Field{SNil{}, SCon{next, more}} : L.Field}
def stops(next, more, apart):
  match more:
    case SNil{}:
      %Equal.sym(Bool, K.is_quote(next), False{}, apart) : {L.inside(SNil{}, next, L.turn(L.Held{}, _)) == L.Field{SNil{}, SCon{next, SNil{}}} : L.Field}
      {==}
    case SCon{c, r}:
      %Equal.sym(Bool, K.is_quote(next), False{}, apart) : {L.inside(SCon{c, r}, next, L.turn(L.Held{}, _)) == L.Field{SNil{}, SCon{next, SCon{c, r}}} : L.Field}
      {==}

law not_true:
  for b: Bool
  for e: {Bool.not(b) == True{} : Bool}
  {b == False{} : Bool}
def not_true(b, e):
  match b:
    case True{}:
      gone({True{} == False{} : Bool}, no(e))
    case False{}:
      {==}

def L.the_end_of_the_text_closes_a_field():
  {==}

def L.anything_but_a_quote_closes_a_field(c, more, apart):
  %Equal.sym(Bool, K.is_quote(c), False{}, apart) : {Bool.not(_) == True{} : Bool}
  {==}

def L.a_reader_at_the_closing_quote_stops(tail, end):
  match tail:
    case SNil{}:
      {==}
    case SCon{+c, +more}:
      stops(c, more, not_true(K.is_quote(c), end))

def L.a_character_and_an_escaped_text_read_back(t, h, tail, end):
  kept_reads(t, h, tail, L.a_reader_at_the_closing_quote_stops(tail, end))

def L.an_escaped_text_reads_back(s, tail, end):
  quoted_reads(s, tail, L.a_reader_at_the_closing_quote_stops(tail, end))

def L.a_quoted_field_ends_at_its_closing_quote(s, next, more, apart):
  %Equal.sym(String, String.append(K.quote(s), SCon{next, more}), SCon{'"', String.append(K.escape(s, SNil{}), SCon{'"', SCon{next, more}})}, L.a_quoted_text_is_the_escaped_text_between_quotes(s, SCon{next, more})) : {L.read(_) == L.Field{s, SCon{next, more}} : L.Field}
  quoted_reads(s, SCon{next, more}, stops(next, more, apart))

# Text without quotes
# -------------------
# plain says that nothing in the text needs quotes.

law found_stays:
  for s: String
  {K.needs_quotes.go(s, True{}) == True{} : Bool}
def found_stays(s):
  match s:
    case SNil{}:
      {==}
    case SCon{h, t}:
      {==}

law comma_stops:
  for more: String
  {L.unquoted(more, ',', True{}) == L.Field{SNil{}, SCon{',', more}} : L.Field}
def comma_stops(more):
  match more:
    case SNil{}:
      {==}
    case SCon{c, r}:
      {==}

law bare_step:
  for +r: String
  for +g: Char
  for +h: Char
  for +more: String
  for qa: Bool
  for qb: Bool
  for eb: {qb == K.is_break(g) : Bool}
  for plain: {False{} == K.needs_quotes.go(r, Bool.or(qa, qb)) : Bool}
  for ih: {False{} == K.needs_quotes.go(r, False{}) : Bool} -> {L.unquoted(String.append(r, SCon{',', more}), g, False{}) == L.Field{SCon{g, r}, SCon{',', more}} : L.Field}
  {L.put(h, L.unquoted(String.append(r, SCon{',', more}), g, K.is_break(g))) == L.Field{SCon{h, SCon{g, r}}, SCon{',', more}} : L.Field}
def bare_step(r, g, h, more, qa, qb, eb, plain, ih):
  match qa qb:
    case True{} qb:
      gone({L.put(h, L.unquoted(String.append(r, SCon{',', more}), g, K.is_break(g))) == L.Field{SCon{h, SCon{g, r}}, SCon{',', more}} : L.Field}, no(Equal.trans(Bool, False{}, K.needs_quotes.go(r, True{}), True{}, plain, found_stays(r))))
    case False{} True{}:
      gone({L.put(h, L.unquoted(String.append(r, SCon{',', more}), g, K.is_break(g))) == L.Field{SCon{h, SCon{g, r}}, SCon{',', more}} : L.Field}, no(Equal.trans(Bool, False{}, K.needs_quotes.go(r, True{}), True{}, plain, found_stays(r))))
    case False{} False{}:
      %eb : {L.put(h, L.unquoted(String.append(r, SCon{',', more}), g, _)) == L.Field{SCon{h, SCon{g, r}}, SCon{',', more}} : L.Field}
      %Equal.sym(L.Field, L.unquoted(String.append(r, SCon{',', more}), g, False{}), L.Field{SCon{g, r}, SCon{',', more}}, ih(plain)) : {L.put(h, _) == L.Field{SCon{h, SCon{g, r}}, SCon{',', more}} : L.Field}
      {==}

law bare_reads:
  for +t: String
  for +h: Char
  for +more: String
  for plain: {False{} == K.needs_quotes.go(t, False{}) : Bool}
  {L.unquoted(String.append(t, SCon{',', more}), h, False{}) == L.Field{SCon{h, t}, SCon{',', more}} : L.Field}
def bare_reads(t, h, more, plain):
  match t:
    case SNil{}:
      %Equal.sym(L.Field, L.unquoted(more, ',', True{}), L.Field{SNil{}, SCon{',', more}}, comma_stops(more)) : {L.put(h, _) == L.Field{SCon{h, SNil{}}, SCon{',', more}} : L.Field}
      {==}
    case SCon{+g, +r}:
      bare_step(r, g, h, more, K.is_quote(g), K.is_break(g), {==}, plain, x => bare_reads(r, g, more, x))

law read_step:
  for +t: String
  for +h: Char
  for +more: String
  for qa: Bool
  for qb: Bool
  for ea: {qa == K.is_quote(h) : Bool}
  for eb: {qb == K.is_break(h) : Bool}
  for plain: {False{} == K.needs_quotes.go(t, Bool.or(qa, qb)) : Bool}
  {L.read.at(String.append(t, SCon{',', more}), h, K.is_quote(h)) == L.Field{SCon{h, t}, SCon{',', more}} : L.Field}
def read_step(t, h, more, qa, qb, ea, eb, plain):
  match qa qb:
    case True{} qb:
      gone({L.read.at(String.append(t, SCon{',', more}), h, K.is_quote(h)) == L.Field{SCon{h, t}, SCon{',', more}} : L.Field}, no(Equal.trans(Bool, False{}, K.needs_quotes.go(t, True{}), True{}, plain, found_stays(t))))
    case False{} True{}:
      gone({L.read.at(String.append(t, SCon{',', more}), h, K.is_quote(h)) == L.Field{SCon{h, t}, SCon{',', more}} : L.Field}, no(Equal.trans(Bool, False{}, K.needs_quotes.go(t, True{}), True{}, plain, found_stays(t))))
    case False{} False{}:
      %ea : {L.read.at(String.append(t, SCon{',', more}), h, _) == L.Field{SCon{h, t}, SCon{',', more}} : L.Field}
      %eb : {L.unquoted(String.append(t, SCon{',', more}), h, _) == L.Field{SCon{h, t}, SCon{',', more}} : L.Field}
      bare_reads(t, h, more, plain)

law plain_reads:
  for +s: String
  for +more: String
  for plain: {False{} == K.needs_quotes(s) : Bool}
  {L.read(String.append(s, SCon{',', more})) == L.Field{s, SCon{',', more}} : L.Field}
def plain_reads(s, more, plain):
  match s:
    case SNil{}:
      comma_stops(more)
    case SCon{+h, +t}:
      read_step(t, h, more, K.is_quote(h), K.is_break(h), {==}, {==}, plain)

law field_step:
  for +s: String
  for +more: String
  for q: Bool
  for e: {q == K.needs_quotes(s) : Bool}
  {L.read(String.append(K.field.if(s, q), SCon{',', more})) == L.Field{s, SCon{',', more}} : L.Field}
def field_step(s, more, q, e):
  match q:
    case True{}:
      L.a_quoted_field_ends_at_its_closing_quote(s, ',', more, {==})
    case False{}:
      plain_reads(s, more, e)

def L.one_character_can_call_for_quotes(s):
  found_stays(s)

def L.a_comma_ends_a_plain_field(more):
  comma_stops(more)

def L.a_character_and_a_plain_text_read_back(t, h, more, plain):
  bare_reads(t, h, more, Equal.sym(Bool, K.needs_quotes.go(t, False{}), False{}, plain))

def L.a_plain_text_reads_back(s, more, plain):
  plain_reads(s, more, Equal.sym(Bool, K.needs_quotes(s), False{}, plain))

def L.a_text_reads_back_with_or_without_quotes(s, more):
  field_step(s, more, K.needs_quotes(s), {==})

# Formulas
# --------

def L.the_signs_open_a_formula():
  {==}

def L.the_lookalike_signs_open_a_formula():
  {==}

def L.ordinary_text_opens_no_formula():
  {==}

law or_true:
  for a: Bool
  {Bool.or(a, True{}) == True{} : Bool}
def or_true(a):
  match a:
    case True{}:
      {==}
    case False{}:
      {==}

def L.a_formula_is_always_neutralised(c, rest, bare, folded, opens):
  %Equal.sym(Bool, K.is_starter(c), True{}, opens) : {K.armed(SCon{c, rest}, Bool.or(_, Bool.or(K.starts(bare), K.starts(folded)))) == SCon{'\'', SCon{c, rest}} : String}
  {==}

def L.a_hidden_formula_is_neutralised(shown, bare, folded, opens):
  %Equal.sym(Bool, K.starts(bare), True{}, opens) : {K.armed(shown, Bool.or(K.starts(shown), Bool.or(_, K.starts(folded)))) == SCon{'\'', shown} : String}
  %Equal.sym(Bool, Bool.or(K.starts(shown), True{}), True{}, or_true(K.starts(shown))) : {K.armed(shown, _) == SCon{'\'', shown} : String}
  {==}

def L.a_folded_formula_is_neutralised(shown, bare, folded, opens):
  %Equal.sym(Bool, K.starts(folded), True{}, opens) : {K.armed(shown, Bool.or(K.starts(shown), Bool.or(K.starts(bare), _))) == SCon{'\'', shown} : String}
  %Equal.sym(Bool, Bool.or(K.starts(bare), True{}), True{}, or_true(K.starts(bare))) : {K.armed(shown, Bool.or(K.starts(shown), _)) == SCon{'\'', shown} : String}
  %Equal.sym(Bool, Bool.or(K.starts(shown), True{}), True{}, or_true(K.starts(shown))) : {K.armed(shown, _) == SCon{'\'', shown} : String}
  {==}

def L.other_text_is_left_alone(shown, bare, folded, first, second, third):
  %Equal.sym(Bool, K.starts(shown), False{}, first) : {K.armed(shown, Bool.or(_, Bool.or(K.starts(bare), K.starts(folded)))) == shown : String}
  %Equal.sym(Bool, K.starts(bare), False{}, second) : {K.armed(shown, Bool.or(_, K.starts(folded))) == shown : String}
  %Equal.sym(Bool, K.starts(folded), False{}, third) : {K.armed(shown, _) == shown : String}
  {==}

# Moderation
# ----------

def L.approved_and_rejected_are_decisions():
  {==}

def L.nothing_else_is_a_decision():
  {==}

# Vote times
# --------

def L.an_hour_is_below_24(s):
  mod_is_small(Nat.div(s, 3600n), 23n)

def L.a_minute_is_below_60(s):
  mod_is_small(Nat.div(s, 60n), 59n)

def L.a_second_is_below_60(s):
  mod_is_small(s, 59n)

def L.a_weekday_is_below_7(days):
  mod_is_small(Nat.add(days, 4n), 6n)

def L.seconds_past_the_minute_are_shown(q, s, within):
  mod_of_parts(q, 60n, s, within)

def L.minutes_past_the_hour_are_shown(q, m, s, minutes, seconds):
  %Equal.sym(Nat, Nat.div(Nat.add(Nat.mul(Nat.add(Nat.mul(q, 60n), m), 60n), s), 60n), Nat.add(Nat.mul(q, 60n), m), div_of_parts(Nat.add(Nat.mul(q, 60n), m), 60n, s, seconds)) : {Nat.mod(_, 60n) == m : Nat}
  mod_of_parts(q, 60n, m, minutes)

def L.hours_past_midnight_are_shown(q, h, rest, hours, within):
  %Equal.sym(Nat, Nat.div(Nat.add(Nat.mul(Nat.add(Nat.mul(q, 24n), h), 3600n), rest), 3600n), Nat.add(Nat.mul(q, 24n), h), div_of_parts(Nat.add(Nat.mul(q, 24n), h), 3600n, rest, within)) : {Nat.mod(_, 24n) == h : Nat}
  mod_of_parts(q, 24n, h, hours)

def L.the_timestamp_drops_the_milliseconds(s, ms, within):
  div_of_parts(s, 1000n, ms, within)

def L.the_datetime_shows_the_same_second(ms):
  {==}

def L.the_first_week_reads_right():
  {==}

def L.a_week_later_is_the_same_weekday(days):
  remainder_ignores_quotient(Nat.add(days, 4n), 6n, 1n, 0n, 0n)

def L.the_days_of_a_year_read_right():
  {==}

def L.the_first_second_reads_right():
  {==}

# Rows
# ----

def L.a_seed_is_the_hosts(author):
  {==}

def L.author_zero_is_the_host():
  {==}

def L.a_participant_is_not_the_host(p):
  {==}

def L.a_participant_keeps_their_number(p):
  {==}

def L.the_text_cell_ends_its_row(body):
  L.a_quoted_field_ends_at_its_closing_quote(body, '\n', SNil{}, {==})

def L.only_a_quote_a_comma_or_a_line_break_needs_quotes():
  {==}
