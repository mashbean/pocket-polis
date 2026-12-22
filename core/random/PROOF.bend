import Base
import ./LAWS.bend as L
import ./kernel.bend as K

def L.an_empty_text_has_the_offset_basis():
  {==}

def L.a_unit_is_mixed_in_before_the_product(u, rest, h):
  {==}

def L.a_hash_can_be_read_in_parts(a, b, h):
  match a:
    case Nil{}:
      {==}
    case Con{u, rest}:
      L.a_hash_can_be_read_in_parts(rest, b, U32.mul(U32.xor(h, u), 16777619))

def L.the_state_is_a_counter(s):
  {==}
