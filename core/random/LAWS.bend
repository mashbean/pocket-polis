import Base
import ./kernel.bend as K

# Words the laws use. The Worker never calls these.

def state_of(d: K.Draw) -> U32:
  match d:
    case K.Drawn{s, v}:
      s

# Every map so far was seeded by exactly this hash. A text starts from the offset
# basis, and each unit is mixed in before the multiplication, from left to right.
# Any other constant or order could draw the same votes as another map.
law an_empty_text_has_the_offset_basis:
  {K.hash([]) == 2166136261 : U32}

law a_unit_is_mixed_in_before_the_product:
  for u: U32
  for rest: List<U32>
  for h: U32
  {K.fold(u <> rest, h) == K.fold(rest, U32.mul(U32.xor(h, u), 16777619)) : U32}

# Reading a text in two parts gives the hash of the whole text.
law a_hash_can_be_read_in_parts:
  for a: List<U32>
  for b: List<U32>
  for h: U32
  {K.fold(List.append(&1, U32, a, b), h) == K.fold(b, K.fold(a, h)) : U32}

# The generator only counts. What it drew never feeds back into its state.
law the_state_is_a_counter:
  for s: U32
  {state_of(K.step(s)) == U32.add(s, 1831565813) : U32}
