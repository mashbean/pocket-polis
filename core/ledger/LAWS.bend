import Base
import ./kernel.bend as K

# WORDS THE LAWS USE
# The Worker never calls these. They only say what a law means.

# What a grant promises about a ceiling, and about the amount held before it.
# A refusal reserves nothing, so it keeps both promises.
def within(g: K.Grant, ceiling: Nat) -> Bool:
  match g:
    case K.Refused{}:
      True{}
    case K.Granted{r}:
      Nat.is_le(r, ceiling)

def keeps(g: K.Grant, held: Nat) -> Bool:
  match g:
    case K.Refused{}:
      True{}
    case K.Granted{r}:
      Nat.is_le(held, r)

# The bytes a plan sends when every text fills its share.
def sent(plan: K.Plan, count: Nat, bare: Nat, headers: Nat) -> Nat:
  match plan:
    case K.Unfit{}:
      0n
    case K.Bare{}:
      bare
    case K.Texts{each}:
      Nat.add(headers, Nat.mul(each, count))

def no_cheaper(low: K.Price, high: K.Price) -> Bool:
  match low high:
    case K.Priced{x} K.Priced{y}:
      Nat.is_le(x, y)
    case K.Priced{x} K.Beyond{}:
      True{}
    case K.Beyond{} K.Priced{y}:
      False{}
    case K.Beyond{} K.Beyond{}:
      True{}

# THE CEILING

# What one generation's own ledger grants never passes its ceiling.
law a_grant_never_passes_the_ceiling:
  for +held: Nat
  for +ceiling: Nat
  for +ask: Nat
  {within(K.spend(held, ceiling, ask), ceiling) == True{} : Bool}

# Nor does the daily ledger, whatever is stored and whatever day it is.
law a_day_never_passes_the_ceiling:
  for +row: K.Row
  for +today: Nat
  for +ceiling: Nat
  for +ask: Nat
  {within(K.reserve(row, today, ceiling, ask), ceiling) == True{} : Bool}

# The request that fills the ceiling to the last millionth is granted. One
# millionth more is refused.
law the_last_millionth_is_granted:
  for +held: Nat
  for +room: Nat
  {K.spend(held, Nat.add(held, room), room) == K.Granted{Nat.add(held, room)} : K.Grant}

law one_millionth_more_is_refused:
  for +held: Nat
  for +room: Nat
  {K.spend(held, Nat.add(held, room), 1n+room) == K.Refused{} : K.Grant}

# What is left is exactly what can still be granted.
law what_is_left_is_the_room:
  for +held: Nat
  for +room: Nat
  {K.left(Nat.add(held, room), held) == room : Nat}

# A ledger already past its ceiling, as after the ceiling was lowered, grants
# nothing, not even a request for nothing.
law a_ledger_past_its_ceiling_grants_nothing:
  for +ceiling: Nat
  for +over: Nat
  for +ask: Nat
  {K.spend(1n+Nat.add(ceiling, over), ceiling, ask) == K.Refused{} : K.Grant}

# A ceiling of zero grants nothing either.
law a_zero_ceiling_grants_nothing:
  for +row: K.Row
  for +today: Nat
  for +ask: Nat
  {K.reserve(row, today, 0n, ask) == K.Refused{} : K.Grant}

# TOGETHER OR NOT AT ALL

# THE STORED ROW

# A row that cannot be read reserves nothing, for the deployment or for a scope,
# and takes the other side down with it.
law an_unreadable_row_grants_nothing:
  for +today: Nat
  for +ceiling: Nat
  for +ask: Nat
  {K.reserve(K.Broken{}, today, ceiling, ask) == K.Refused{} : K.Grant}

# A new UTC day starts from zero: yesterday's row counts like no row at all.
law a_new_day_starts_from_zero:
  for +day: Nat
  for +later: Nat
  for +reserved: Nat
  for +ceiling: Nat
  for +ask: Nat
  {K.reserve(K.Held{day, reserved}, 1n+Nat.add(day, later), ceiling, ask) == K.reserve(K.Absent{}, 1n+Nat.add(day, later), ceiling, ask) : K.Grant}

# So does a row dated after today, which a clock set back would leave behind.
law a_row_dated_ahead_counts_for_nothing:
  for +today: Nat
  for +ahead: Nat
  for +reserved: Nat
  for +ceiling: Nat
  for +ask: Nat
  {K.reserve(K.Held{1n+Nat.add(today, ahead), reserved}, today, ceiling, ask) == K.reserve(K.Absent{}, today, ceiling, ask) : K.Grant}

# On the same day everything stored is counted,
law the_same_day_counts_what_is_stored:
  for +day: Nat
  for +reserved: Nat
  for +ceiling: Nat
  for +ask: Nat
  {K.reserve(K.Held{day, reserved}, day, 1n+ceiling, ask) == K.spend(reserved, 1n+ceiling, ask) : K.Grant}

# and the reserved amount never goes down. There are no refunds.
law within_a_day_the_reserved_amount_never_goes_down:
  for +day: Nat
  for +reserved: Nat
  for +ceiling: Nat
  for +ask: Nat
  {keeps(K.reserve(K.Held{day, reserved}, day, ceiling, ask), reserved) == True{} : Bool}

# THE CEILINGS

# THE PRICE

# A bigger prompt or a longer answer never costs less.
law a_bigger_prompt_never_costs_less:
  for +rate: K.Rate
  for +input: Nat
  for +more: Nat
  for +output: Nat
  {no_cheaper(K.cost(rate, input, output), K.cost(rate, Nat.add(input, more), output)) == True{} : Bool}

law a_longer_answer_never_costs_less:
  for +rate: K.Rate
  for +input: Nat
  for +output: Nat
  for +more: Nat
  {no_cheaper(K.cost(rate, input, output), K.cost(rate, input, Nat.add(output, more))) == True{} : Bool}

# One more prompt token costs exactly the input rate, one more answer token
# exactly the output rate, and a call with no tokens and no fee costs nothing.
law a_prompt_token_costs_the_input_rate:
  for +i: Nat
  for +o: Nat
  for +f: Nat
  for +input: Nat
  for +output: Nat
  {K.sum(K.Tier{i, o, f}, 1n+input, output) == Nat.add(i, K.sum(K.Tier{i, o, f}, input, output)) : Nat}

law an_answer_token_costs_the_output_rate:
  for +i: Nat
  for +o: Nat
  for +f: Nat
  for +input: Nat
  for +output: Nat
  {K.sum(K.Tier{i, o, f}, input, 1n+output) == Nat.add(o, K.sum(K.Tier{i, o, f}, input, output)) : Nat}

law no_tokens_and_no_fee_cost_nothing:
  for +i: Nat
  for +o: Nat
  {K.sum(K.Tier{i, o, 0n}, 0n, 0n) == 0n : Nat}

# A prompt past a hundred million tokens has no price, and what has no price is
# dearer than anything that has one. It can never be reserved.
law a_prompt_past_counting_has_no_price:
  for +rate: K.Rate
  for +over: Nat
  for +output: Nat
  {K.cost(rate, 1n+Nat.add(over, 100000000n), output) == K.Beyond{} : K.Price}

law no_price_is_the_dearest:
  for +price: K.Price
  {no_cheaper(price, K.Beyond{}) == True{} : Bool}

# THE PROMPT

# The template overhead is always counted, every byte may be one more token,
# and the order of the parts does not matter.
law the_template_is_always_counted:
  for +parts: +List<Nat>
  for +overhead: Nat
  {Nat.is_le(overhead, K.tokens(parts, overhead)) == True{} : Bool}

law one_more_byte_is_one_more_token:
  for +bytes: Nat
  for +rest: +List<Nat>
  for +overhead: Nat
  {K.tokens(Con{1n+bytes, rest}, overhead) == 1n+K.tokens(Con{bytes, rest}, overhead) : Nat}

law the_order_of_the_parts_does_not_matter:
  for +a: Nat
  for +b: Nat
  for +rest: +List<Nat>
  for +overhead: Nat
  {K.tokens(a <> b <> rest, overhead) == K.tokens(b <> a <> rest, overhead) : Nat}

# THE STATEMENT LIST

# Ids that pass the cap are never sent. Headers that pass it send the bare ids.
# Otherwise what the headers leave is shared equally between the texts.
law ids_over_the_cap_are_never_sent:
  for +count: Nat
  for +headers: Nat
  for +cap: Nat
  for +over: Nat
  {K.plan(count, 1n+Nat.add(cap, over), headers, cap) == K.Unfit{} : K.Plan}

law headers_over_the_cap_send_bare_ids:
  for +count: Nat
  for +cap: Nat
  for +over: Nat
  {K.plan(count, cap, 1n+Nat.add(cap, over), cap) == K.Bare{} : K.Plan}

law the_room_is_shared_equally:
  for +count: Nat
  for +headers: Nat
  for +room: Nat
  {K.plan(count, headers, headers, Nat.add(headers, room)) == K.Texts{Nat.div(room, count)} : K.Plan}

# So whatever the plan, what is sent fits under the cap.
law what_is_sent_fits_the_cap:
  for +count: Nat
  for +bare: Nat
  for +headers: Nat
  for +cap: Nat
  {Nat.is_le(sent(K.plan(count, bare, headers, cap), count, bare, headers), cap) == True{} : Bool}
