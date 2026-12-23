# What the opinion map promises about counts.
#
# Each law is a claim about kernel.bend that holds for every input. k is the
# smallest number of people a published figure may stand for. A cell is one
# group's count for one statement. The public total of a statement is always
# published, so a reader can subtract anything else from it.
#
# NOT promised here: that the caller builds a statement's cells from the right
# groups, that it hides what these laws tell it to hide, or that scores made of
# fractions leak nothing. Tests cover the caller. The largest-remainder order
# of the display budget is only tested, against the previous code.

import Base
import ./kernel.bend as K

# ---------------------------------------------------------------------------

def batch(front: +List<K.Ballot>, back: +List<K.Ballot>) -> +List<K.Ballot>:
  match front:
    case Nil{}:
      back
    case Con{b, rest}:
      b <> batch(rest, back)

def row(front: +List<K.Cell>, back: +List<K.Cell>) -> +List<K.Cell>:
  match front:
    case Nil{}:
      back
    case Con{c, rest}:
      c <> row(rest, back)

def line(front: +List<K.Stance>, back: +List<K.Stance>) -> +List<K.Stance>:
  match front:
    case Nil{}:
      back
    case Con{s, rest}:
      s <> line(rest, back)

# ---------------------------------------------------------------------------

# Every ballot is seen exactly once, whatever it says and whatever else is in
# the batch.
law every_vote_is_seen_once:
  for +b: K.Ballot
  for +rest: +List<K.Ballot>
  for +t: K.Tally
  {K.seen(K.count(b <> rest, t)) == 1n+K.seen(K.count(rest, t)) : Nat}

# An empty batch changes nothing.
law no_votes_no_change:
  for +t: K.Tally
  {K.count([], t) == t : K.Tally}

# Votes are counted a batch at a time. That gives what one count of all of
# them gives.
law batches_count_like_one_list:
  for +xs: +List<K.Ballot>
  for +ys: +List<K.Ballot>
  for +t: K.Tally
  {K.count(batch(xs, ys), t) == K.count(ys, K.count(xs, t)) : K.Tally}

# Nobody gains weight by voting early or late.
law the_order_of_votes_does_not_matter:
  for +x: K.Ballot
  for +y: K.Ballot
  for +rest: +List<K.Ballot>
  for +t: K.Tally
  {K.count(x <> y <> rest, t) == K.count(y <> x <> rest, t) : K.Tally}

# A pass is seen and takes no side. Whoever saw a statement and neither agreed
# nor disagreed passed, and nobody else did.
law the_rest_of_the_viewers_passed:
  for +a: Nat
  for +d: Nat
  for +p: Nat
  {K.passes(K.seen(K.Votes{a, d, p}), a, d) == p : Nat}

# ---------------------------------------------------------------------------

law consensus_needs_three_viewers:
  for +people: Nat
  {Nat.is_le(3n, K.coverage_floor(people)) == True{} : Bool}

law up_to_thirty_people_need_three:
  for +people: Nat
  for small: {Nat.is_le(people, 30n) == True{} : Bool}
  {K.coverage_floor(people) == 3n : Nat}

law thirty_one_to_forty_need_four:
  for +extra: Nat
  for few: {Nat.is_lt(extra, 10n) == True{} : Bool}
  {K.coverage_floor(31n+extra) == 4n : Nat}

law ten_more_people_need_one_more_viewer:
  for +people: Nat
  {K.coverage_floor(41n+people) == 1n+K.coverage_floor(31n+people) : Nat}

# Two viewers are never enough, however small the conversation.
law two_viewers_are_not_consensus:
  for +people: Nat
  {K.reaches(K.coverage_floor(people), 2n) == False{} : Bool}

# The floor itself is enough, and so is anything above it.
law the_floor_is_enough:
  for +people: Nat
  for +more: Nat
  {K.reaches(K.coverage_floor(people), Nat.add(K.coverage_floor(people), more)) == True{} : Bool}

# ---------------------------------------------------------------------------

# Unless a caller names another k, it is three.
law the_usual_k_is_three:
  {K.minimum() == 3n : Nat}

law nobody_is_not_isolated:
  for +k: Nat
  {K.isolates(k, 0n) == False{} : Bool}

law k_people_hide_each_other:
  for +k: Nat
  for +more: Nat
  {K.isolates(k, Nat.add(k, more)) == False{} : Bool}

# One person, or any number short of k, is isolated.
law fewer_than_k_are_isolated:
  for +few: Nat
  for +more: Nat
  {K.isolates(Nat.add(2n+few, more), 1n+few) == True{} : Bool}

# Subtracting a part from a public whole leaves exactly the rest. The
# subtraction is harmless when that rest is not isolated, and only then.
law subtraction_leaves_the_rest:
  for +k: Nat
  for +part: Nat
  for +rest: Nat
  {K.hides(k, Nat.add(part, rest), part) == Bool.not(K.isolates(k, rest)) : Bool}

# Counts that add up to more than the public total are not believed.
law a_part_larger_than_the_whole_is_refused:
  for +k: Nat
  for +whole: Nat
  for +extra: Nat
  {K.hides(k, whole, Nat.add(1n+whole, extra)) == False{} : Bool}

# ---------------------------------------------------------------------------

# A group smaller than k publishes no counts at all, for any statement.
law a_small_group_reports_nothing:
  for +k: Nat
  for +size: Nat
  for +listed: Bool
  for +seen: Nat
  for small: {K.reaches(k, size) == False{} : Bool}
  {K.reports(k, K.Cell{size, listed, seen}) == False{} : Bool}

# A group that does not report is not shown, and it does not decide for the
# others: the statement fares as if that group were not there.
law an_unreported_group_neither_shows_nor_blocks:
  for +k: Nat
  for +before: +List<K.Cell>
  for +cell: K.Cell
  for +after: +List<K.Cell>
  for silent: {K.reports(k, cell) == False{} : Bool}
  {K.shown(k, row(before, cell <> after)) == K.shown(k, row(before, after)) : +List<Nat>}

# A reported cell that fewer than k people stand behind is noticed, wherever
# it stands.
law a_thin_cell_is_noticed:
  for +k: Nat
  for +before: +List<K.Cell>
  for +cell: K.Cell
  for +after: +List<K.Cell>
  for reported: {K.reports(k, cell) == True{} : Bool}
  for thin: {K.reaches(k, K.viewers(cell)) == False{} : Bool}
  {K.all_reach(k, K.shown(k, row(before, cell <> after))) == False{} : Bool}

# Every published cell stands for at least k people who saw the statement.
law every_published_cell_stands_for_k_people:
  for +k: Nat
  for +total: Nat
  for +before: +List<K.Cell>
  for +cell: K.Cell
  for +after: +List<K.Cell>
  for published: {K.publishable(k, total, row(before, cell <> after)) == True{} : Bool}
  for +reported: {K.reports(k, cell) == True{} : Bool}
  {K.reaches(k, K.viewers(cell)) == True{} : Bool}

# Suppressing one cell suppresses the statement for every group. Otherwise the
# public total minus the cells that remain would give the hidden one away.
law a_thin_cell_withholds_the_statement_from_every_group:
  for +k: Nat
  for +total: Nat
  for +before: +List<K.Cell>
  for +cell: K.Cell
  for +after: +List<K.Cell>
  for reported: {K.reports(k, cell) == True{} : Bool}
  for thin: {K.reaches(k, K.viewers(cell)) == False{} : Bool}
  {K.publishable(k, total, row(before, cell <> after)) == False{} : Bool}

# For a published statement, the public total minus all published cells is
# nobody or at least k people. That rest holds the people outside every group
# and the members of groups that do not report.
law subtraction_never_isolates_a_small_pool:
  for +k: Nat
  for +total: Nat
  for +cells: +List<K.Cell>
  for published: {K.publishable(k, total, cells) == True{} : Bool}
  {K.hides(k, total, K.sum(K.shown(k, cells))) == True{} : Bool}

# With no group to report, no cell is published.
law no_group_no_cells:
  for +k: Nat
  for +total: Nat
  {K.publishable(k, total, []) == False{} : Bool}

# The rules do not hide everything. A statement that all of one large enough
# group saw, and nobody else, is published.
law a_statement_seen_by_a_whole_group_is_published:
  for +k: Nat
  for +more: Nat
  for +bigger: Nat
  {K.publishable(k, Nat.add(k, more), [K.Cell{Nat.add(k, bigger), True{}, Nat.add(k, more)}]) == True{} : Bool}

# ---------------------------------------------------------------------------

# The people outside every group are judged by the rule that judges what a
# statement's published cells leave over.
law one_rule_for_every_remainder:
  for +k: Nat
  for +total: Nat
  for +part: Nat
  {K.settled(k, Some{total}, part) == K.hides(k, total, part) : Bool}

# A statement without a public total is never settled.
law no_public_total_is_not_settled:
  for +k: Nat
  for +part: Nat
  {K.settled(k, None{}, part) == False{} : Bool}

# If the people outside every group would be isolated, a consensus entry gives
# its share of agreement from the public totals.
law an_isolated_remainder_switches_to_public_totals:
  for +k: Nat
  for +part: Nat
  for +rest: Nat
  for exposed: {K.isolates(k, rest) == True{} : Bool}
  {K.source(k, Some{Nat.add(part, rest)}, part) == K.Totals{} : K.Source}

# If they would not, the entry keeps the counts over the clustered people.
law a_hidden_remainder_keeps_clustered_counts:
  for +k: Nat
  for +part: Nat
  for +rest: Nat
  for safe: {K.isolates(k, rest) == False{} : Bool}
  {K.source(k, Some{Nat.add(part, rest)}, part) == K.Clustered{} : K.Source}

# One group below k is enough to count as suppression, wherever it stands.
law one_small_group_is_suppression:
  for +k: Nat
  for +before: +List<K.Cell>
  for +size: Nat
  for +listed: Bool
  for +seen: Nat
  for +after: +List<K.Cell>
  for small: {K.reaches(k, size) == False{} : Bool}
  {K.suppresses(k, row(before, K.Cell{size, listed, seen} <> after)) == True{} : Bool}

# Under suppression a consensus entry is rebuilt from published cells. One
# whose statement has none is dropped, so that consensus minus the published
# cells never equals the suppressed group.
law suppression_drops_entries_without_published_cells:
  {K.survives(True{}, False{}) == False{} : Bool}

# Without suppression no entry is dropped.
law no_suppression_drops_nothing:
  for +published: Bool
  {K.survives(False{}, published) == True{} : Bool}

# The smallest group-level share is a figure about one group. With a single
# reported group it would be that group's own figure.
law one_group_has_no_smallest_share:
  for +k: Nat
  for +people: Nat
  for +published: Bool
  {K.keeps_floor(k, people, 1n, published) == False{} : Bool}

# It was computed for k = 3. Under any other k it is kept only where the
# statement's cells are published.
law another_k_needs_published_cells:
  for +k: Nat
  for +people: Nat
  for +reporting: Nat
  for other: {Nat.is_eq(k, K.minimum()) == False{} : Bool}
  {K.keeps_floor(k, people, reporting, False{}) == False{} : Bool}

# Agreement across groups needs two groups to speak.
law one_group_is_no_corroboration:
  for +k: Nat
  for +cell: K.Cell
  {K.corroborated(k, [cell]) == False{} : Bool}

# A reported group in which fewer than k saw the statement voids it.
law a_thin_cell_is_no_corroboration:
  for +k: Nat
  for +before: +List<K.Cell>
  for +cell: K.Cell
  for +after: +List<K.Cell>
  for reported: {K.reports(k, cell) == True{} : Bool}
  for thin: {K.reaches(k, K.viewers(cell)) == False{} : Bool}
  {K.corroborated(k, row(before, cell <> after)) == False{} : Bool}

# ---------------------------------------------------------------------------

law too_few_clustered_people_publish_no_tensions:
  for +k: Nat
  for +people: Nat
  for +participants: Nat
  for +ss: +List<K.Stance>
  for small: {K.reaches(k, people) == False{} : Bool}
  {K.tensions(k, people, participants, ss) == K.Withheld{} : K.Tensions}

law no_stances_no_tensions:
  for +k: Nat
  for +people: Nat
  for +participants: Nat
  {K.tensions(k, people, participants, []) == K.Withheld{} : K.Tensions}

# A thin stance is noticed wherever it stands.
law a_thin_stance_is_noticed:
  for +k: Nat
  for +before: +List<K.Stance>
  for +s: K.Stance
  for +after: +List<K.Stance>
  for thin: {K.thick(k, s) == False{} : Bool}
  {K.all_thick(k, line(before, s <> after)) == False{} : Bool}

# One stance seen or supported by fewer than k people withholds them all.
law one_thin_stance_withholds_every_stance:
  for +k: Nat
  for +people: Nat
  for +participants: Nat
  for +before: +List<K.Stance>
  for +s: K.Stance
  for +after: +List<K.Stance>
  for thin: {K.thick(k, s) == False{} : Bool}
  {K.tensions(k, people, participants, line(before, s <> after)) == K.Withheld{} : K.Tensions}

# A stance stays only where the people outside every group are settled.
law a_stance_stays_by_the_remainder_rule:
  for +k: Nat
  for +seen: Nat
  for +support: Nat
  for +newly: Nat
  for +total: +Maybe<Nat>
  for +part: Nat
  {K.stays(k, K.Stance{seen, support, newly, total, part}) == K.settled(k, total, part) : Bool}

# A stance that does not stay is dropped, and the others keep their order.
law an_unsettled_stance_is_dropped:
  for +k: Nat
  for +before: +List<K.Stance>
  for +s: K.Stance
  for +after: +List<K.Stance>
  for loose: {K.stays(k, s) == False{} : Bool}
  {K.kept(k, line(before, s <> after)) == K.kept(k, line(before, after)) : +List<K.Stance>}

law a_settled_stance_is_kept:
  for +k: Nat
  for +s: K.Stance
  for +rest: +List<K.Stance>
  for firm: {K.stays(k, s) == True{} : Bool}
  {K.kept(k, s <> rest) == s <> K.kept(k, rest) : +List<K.Stance>}

# After a stance is dropped the coverage is counted again. It never claims
# more people than took part.
law the_recount_stays_within_the_participants:
  for +participants: Nat
  for +ss: +List<K.Stance>
  {Nat.is_le(K.covered_by(participants, ss), participants) == True{} : Bool}

# ---------------------------------------------------------------------------

def queue(front: +List<Nat>, back: +List<Nat>) -> +List<Nat>:
  match front:
    case Nil{}:
      back
    case Con{p, rest}:
      p <> queue(rest, back)

def all_before(places: +List<Nat>, +mine: Nat) -> Bool:
  match places:
    case Nil{}:
      True{}
    case Con{p, rest}:
      Bool.and(Nat.is_lt(p, mine), all_before(rest, mine))

# Whoever stands before somebody in one part of the queue does so in the whole.
# Rattle proves the next law by way of this one.
law a_queue_counts_both_parts:
  for +front: +List<Nat>
  for +back: +List<Nat>
  for +mine: Nat
  {K.before(queue(front, back), mine) == Nat.add(K.before(front, mine), K.before(back, mine)) : Nat}

# Cutting the queue anywhere and swapping the two parts changes nobody's answer.
law rotating_the_queue_changes_nothing:
  for +front: +List<Nat>
  for +back: +List<Nat>
  for +mine: Nat
  for +room: Nat
  {K.admitted(queue(front, back), mine, room) == K.admitted(queue(back, front), mine, room) : Bool}

# Nor does it matter which of two neighbours came first. With the law above
# this covers every order.
law swapping_neighbours_changes_nothing:
  for +x: Nat
  for +y: Nat
  for +rest: +List<Nat>
  for +mine: Nat
  for +room: Nat
  {K.admitted(x <> y <> rest, mine, room) == K.admitted(y <> x <> rest, mine, room) : Bool}

# At most everybody in the queue stands before somebody. Rattle proves the next
# law by way of this one.
law no_more_stand_before_than_there_are:
  for +places: +List<Nat>
  for +mine: Nat
  {Nat.is_lt(K.before(places, mine), 1n+List.length(&2, Nat, places)) == True{} : Bool}

# When there is room for the whole queue, nobody in it is left out.
law with_room_for_all_nobody_is_left_out:
  for +front: +List<Nat>
  for +back: +List<Nat>
  for +mine: Nat
  {K.admitted(queue(front, mine <> back), mine, 1n+Nat.add(List.length(&2, Nat, front), List.length(&2, Nat, back))) == True{} : Bool}

# Somebody with an equal or lower score takes no room away.
law only_better_scores_count:
  for +places: +List<Nat>
  for +other: Nat
  for +mine: Nat
  for +room: Nat
  for +no_better: {Nat.is_lt(other, mine) == False{} : Bool}
  {K.admitted(other <> places, mine, room) == K.admitted(places, mine, room) : Bool}

# A list that is full of better scores is closed.
law a_full_list_of_better_scores_is_closed:
  for +places: +List<Nat>
  for +mine: Nat
  for +better: {all_before(places, mine) == True{} : Bool}
  {K.admitted(places, mine, List.length(&2, Nat, places)) == False{} : Bool}

# Once closed it stays closed, whoever else is in the queue. The Worker may
# therefore ask about the first few alone.
law more_people_never_open_a_place:
  for +places: +List<Nat>
  for +more: +List<Nat>
  for +mine: Nat
  for +room: Nat
  for +closed: {K.admitted(places, mine, room) == False{} : Bool}
  {K.admitted(queue(places, more), mine, room) == False{} : Bool}

# Eight equals and five places: each of the eight is in.
law eight_equals_share_five_places:
  {K.admitted([0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n], 0n, 5n) == True{} : Bool}

# A tie with the fifth is in, one step below the fifth is out.
law the_fifth_place_is_the_limit:
  {Bool.and(K.admitted([0n, 1n, 2n, 3n, 4n], 4n, 5n), Bool.not(K.admitted([0n, 1n, 2n, 3n, 4n], 5n, 5n))) == True{} : Bool}
