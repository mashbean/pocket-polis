import Base

# 32-bit FNV-1a over UTF-16 code units. It seeds the opinion map, so the same
# votes always give the same map.
def fold(units: List<U32>, h: U32) -> U32:
  match units:
    case Nil{}:
      h
    case Con{u, rest}:
      fold(rest, U32.mul(U32.xor(h, u), 16777619))

def hash(units: List<U32>) -> U32:
  fold(units, 2166136261)

type Draw is Data:
  Drawn{state: U32, value: U32}

# One step of mulberry32. The caller keeps the state and divides the value by 2^32.
def step(state: U32) -> Draw:
  +a = U32.add(state, 1831565813)
  +t = U32.mul(U32.xor(a, U32.shrn(a, 15n)), U32.or(1, a))
  +u = U32.xor(U32.add(t, U32.mul(U32.xor(t, U32.shrn(t, 7n)), U32.or(61, t))), t)
  Drawn{a, U32.xor(u, U32.shrn(u, 14n))}
