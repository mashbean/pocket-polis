function word_to_u32(w) {
  let x = 0;
  for (let i = 0; w.$ === "WCon"; i++) {
    x |= Number(w.head) << i;
    w = w.tail;
  }
  return x >>> 0;
}

function u32_to_word(x) {
  let w = {$: "WNil"};
  for (let i = 31; i >= 0; i--) {
    w = {$: "WCon", head: ((x >>> i) & 1) === 1, tail: w};
  }
  return w;
}

function cmp_new(a, b) {
  return {$: a < b ? "LT" : a === b ? "EQ" : "GT"};
}

function tup_new(a, b) {
  return {$: "Tuple", fst: a, snd: b};
}

function nat_divmod(a, b) {
  return tup_new(b && Math.trunc(a / b), b ? a % b : a);
}

function nat_chk(n) {
  if (n > 281474976710655) {
    throw "bend: a Nat past the largest immediate 2^48-1";
  }
  return n;
}

function nat_in(n) {
  if (!Number.isInteger(n) || n < 0 || n > 2 ** 53) {
    throw "bend: expected a Nat host number: an integer from 0 to 2^53";
  }
  return n;
}

function f32_show(x) {
  let s = "nan";
  for (let p = 1; x === x && p <= 9 && f32_round(s) !== x; p += 1) {
    s = String(Number(x.toExponential(p - 1)));
  }
  return (Object.is(x, -0) ? "-0" : s).replace("Infinity", "inf");
}

function f32_bits(x) {
  return new Uint32Array(new Float32Array([x]).buffer)[0];
}

function f32_from_bits(u) {
  return new Float32Array(new Uint32Array([u]).buffer)[0];
}

function f32_read(s) {
  const re = /^[\t\n\v\f\r ]*[+-]?((\d+(?:\.\d*)?|\.\d+)(e[+-]?\d+)?|inf(inity)?|nan)$/i;
  return re.test(s) ? {$: "Some", value: f32_round(
    s.replace(/inf\w*/i, "Infinity"))} : {$: "None"};
}

const f32_round = function f32_round(s) {
  const d = Number(s);
  const a = Math.abs(d);
  const f = Math.fround(a);
  const g = 2 * a - Math.min(f, 2 ** 128);
  if (g === f || Math.fround(g) !== g || g === Infinity) {
    return Math.sign(d) * f;
  }
  let k = 0;
  while (a * 2 ** k % 1 !== 0) {
    k += 1;
  }
  const [, i, r, e] = /(\d*)\.?(\d*)(?:e([+-]?\d+))?$/i.exec(s);
  const n = Number(e ?? 0) - r.length;
  const x = BigInt(i + r) * 2n ** BigInt(k) * 10n ** BigInt(Math.max(n, 0));
  const y = BigInt(a * 2 ** k) * 10n ** BigInt(Math.max(-n, 0));
  return Math.sign(d) * (x === y || x > y !== g > f ? f : g);
};

const char_new = function char_new(c) {
  return c < 55296 ? String.fromCharCode(c) : c >= 57344 && c <= 1114111 ? String.fromCodePoint(c) : String.fromCharCode(56320, c >>> 22, c >>> 11 & 2047, c & 2047);
};

function char_len(s, at = 0) {
  const c = s.codePointAt(at);
  return c === 0xDC00 ? 4 : c > 0xFFFF ? 2 : 1;
}

function char_code(s) {
  return s.length < 4 ? s.codePointAt(0)
    : (s.charCodeAt(1) << 22 | s.charCodeAt(2) << 11 | s.charCodeAt(3)) >>> 0;
}

function string_contains(s, p) {
  // A match starts at a Char, not inside a packed U32 code.
  for (let at = 0; at <= s.length; at += char_len(s, at)) {
    if (s.startsWith(p, at)) {
      return true;
    }
  }
  return false;
}

function str_out(s) {
  return s.replace(/\uDC00[^]{3}/gu, "\uFFFD");
}

function str_in(s) {
  return s.replace(/\p{Cs}/gu, "\uFFFD");
}

// Array
// =====

function array_new(d, v, lgs) {
  if (d > 31 - lgs) {
    throw "bend: an array past the deepest block class 31 (depth + log2 words per cell)";
  }
  return Array(2 ** d).fill(v);
}

function array_node(a, b) {
  if (a.length !== b.length) {
    throw "bend: runtime fail-stop";
  }
  return a.concat(b);
}

function array_swap(a, i, v) {
  const old = a[i &= a.length - 1];
  a[i] = v;
  return tup_new(a, old);
}

// Run
// ===

function run_tail(f, x) {
  return {$: "$JMP", f: f.j?.f === f ? f.j : f, x};
}

function run_clo(j) {
  const f = (x) => run_loop(j(x));
  f.j = j;
  j.f = f;
  return f;
}

function run_loop(r) {
  while (r !== null && typeof r === "object" && r.$ === "$JMP") {
    r = r.f(r.x);
  }
  return r;
}

function run_lib(f, n) {
  return (...a) => a.length < n ? run_lib((...b) => f(...a, ...b), n - a.length)
    : run_loop(f(...a));
}

// Effect
// ======

const $0eff = Object.create(null);
const io_file_append = new Set();

function io_eff(k, run) {
  if (arguments.length > 2) {
    throw new Error("bend: " + k + " takes no need: an effect that waits parks itself");
  }
  if (k in $0eff) {
    throw new Error("bend: two effects register " + k);
  }
  $0eff[k] = run;
}
// Program
// =======

function $grant(_ok_0, _held_0, _ask_0) {
  if (_ok_0) {
    return {$: "Granted", "reserved": nat_chk(_held_0 + _ask_0)};
  } else {
    return {$: "Refused"};
  }
}

function $fits(_held_0, _ceiling_0, _ask_0) {
  return $Bool_and($$Nat_is_le(_held_0, _ceiling_0), $$Nat_is_le(_ask_0, (_ceiling_0 < _held_0 ? 0 : _ceiling_0 - _held_0)));
}

function $spend(_held_0, _ceiling_0, _ask_0) {
  return $grant($$fits(_held_0, _ceiling_0, _ask_0), _held_0, _ask_0);
}

function $left(_ceiling_0, _held_0) {
  return (_ceiling_0 < _held_0 ? 0 : _ceiling_0 - _held_0);
}

function $carried(_same_day_0, _reserved_0) {
  if (_same_day_0) {
    return _reserved_0;
  } else {
    return 0;
  }
}

function $open(_ceiling_0, _held_0, _ask_0) {
  if (_ceiling_0 == 0) {
    return {$: "Refused"};
  } else {
    return $spend(_held_0, _ceiling_0, _ask_0);
  }
}

function $reserve(_row_0, _today_0, _ceiling_0, _ask_0) {
  if (_row_0.$ === "Absent") {
    return $open(_ceiling_0, 0, _ask_0);
  } else if (_row_0.$ === "Broken") {
    return {$: "Refused"};
  } else {
    const _day_0 = _row_0["day"];
    const _reserved_0 = _row_0["reserved"];
    return $open(_ceiling_0, $$carried($$Nat_is_eq(_day_0, _today_0), _reserved_0), _ask_0);
  }
}

function $tokens(_parts_0, _overhead_0) {
  if (_parts_0.$ === "Nil") {
    return _overhead_0;
  } else {
    const _bytes_0 = _parts_0["head"];
    const _rest_0 = _parts_0["tail"];
    const _x_0 = $$tokens(_rest_0, _overhead_0);
    return nat_chk(_bytes_0 + _x_0);
  }
}

function $sum(_rate_0, _input_0, _output_0) {
  const _i_0 = _rate_0["input"];
  const _o_0 = _rate_0["output"];
  const _f_0 = _rate_0["fee"];
  const _x_0 = (1000000 );
  const _x_1 = nat_chk(_input_0 * _i_0);
  const _x_2 = nat_chk(_output_0 * _o_0);
  const _x_3 = nat_chk(_f_0 * _x_0);
  const _x_4 = nat_chk(_x_1 + _x_2);
  return nat_chk(_x_3 + _x_4);
}

function $countable(_n_0) {
  return $Nat_is_le(_n_0, (100000000 ));
}

function $payable(_rate_0) {
  const _i_0 = _rate_0["input"];
  const _o_0 = _rate_0["output"];
  const _f_0 = _rate_0["fee"];
  return $Bool_and($$Nat_is_le(_i_0, (1000000 )), $$Bool_and($$Nat_is_le(_o_0, (1000000 )), $$Nat_is_le(_f_0, (1000000 ))));
}

function $priced(_ok_0, _rate_0, _input_0, _output_0) {
  if (_ok_0) {
    return {$: "Priced", "micro": $$sum(_rate_0, _input_0, _output_0)};
  } else {
    return {$: "Beyond"};
  }
}

function $cost(_rate_0, _input_0, _output_0) {
  return $priced($$Bool_and($$payable(_rate_0), $$Bool_and($$countable(_output_0), $$countable(_input_0))), _rate_0, _input_0, _output_0);
}

function $shared(_ok_0, _count_0, _headers_0, _cap_0) {
  if (_ok_0) {
    return {$: "Texts", "each": $$Nat_div((_cap_0 < _headers_0 ? 0 : _cap_0 - _headers_0), _count_0)};
  } else {
    return {$: "Bare"};
  }
}

function $cut(_ok_0, _count_0, _headers_0, _cap_0) {
  if (_ok_0) {
    return $shared($$Nat_is_le(_headers_0, _cap_0), _count_0, _headers_0, _cap_0);
  } else {
    return {$: "Unfit"};
  }
}

function $plan(_count_0, _bare_0, _headers_0, _cap_0) {
  return $cut($$Nat_is_le(_bare_0, _cap_0), _count_0, _headers_0, _cap_0);
}

function $Bool_and(_a_0, _b_0) {
  if (!_a_0) {
    return false;
  } else {
    return _b_0;
  }
}

function $Nat_is_le(_a_0, _b_0) {
  return $Cmp_is_le(cmp_new(_a_0, _b_0));
}

function $Nat_is_eq(_a_0, _b_0) {
  return $Cmp_is_eq(cmp_new(_a_0, _b_0));
}

function $Nat_div(_a_0, _b_0) {
  return $Nat_div_go(nat_divmod(_a_0, _b_0));
}

function $Cmp_is_le(_c_0) {
  if (_c_0.$ === "GT") {
    return false;
  } else {
    return true;
  }
}

function $Cmp_is_eq(_c_0) {
  if (_c_0.$ === "EQ") {
    return true;
  } else {
    return false;
  }
}

function $Nat_div_go(_p_0) {
  const _q_0 = _p_0["fst"];
  return _q_0;
}

const $$Nat_is_le = $Nat_is_le;
const $$fits = $fits;
const $$Nat_is_eq = $Nat_is_eq;
const $$carried = $carried;
const $$tokens = $tokens;
const $$Bool_and = $Bool_and;
const $$sum = $sum;
const $$payable = $payable;
const $$countable = $countable;
const $$Nat_div = $Nat_div;export default {
  "grant": run_lib((a0,a1,a2) => run_loop($grant(a0,nat_in(a1),nat_in(a2))), 3),
  "fits": run_lib((a0,a1,a2) => run_loop($fits(nat_in(a0),nat_in(a1),nat_in(a2))), 3),
  "spend": run_lib((a0,a1,a2) => run_loop($spend(nat_in(a0),nat_in(a1),nat_in(a2))), 3),
  "left": run_lib((a0,a1) => run_loop($left(nat_in(a0),nat_in(a1))), 2),
  "carried": run_lib((a0,a1) => run_loop($carried(a0,nat_in(a1))), 2),
  "open": run_lib((a0,a1,a2) => run_loop($open(nat_in(a0),nat_in(a1),nat_in(a2))), 3),
  "reserve": run_lib((a0,a1,a2,a3) => run_loop($reserve(a0,nat_in(a1),nat_in(a2),nat_in(a3))), 4),
  "tokens": run_lib((a0,a1) => run_loop($tokens(a0,nat_in(a1))), 2),
  "sum": run_lib((a0,a1,a2) => run_loop($sum(a0,nat_in(a1),nat_in(a2))), 3),
  "countable": run_lib((a0) => run_loop($countable(nat_in(a0))), 1),
  "payable": run_lib((a0) => run_loop($payable(a0)), 1),
  "priced": run_lib((a0,a1,a2,a3) => run_loop($priced(a0,a1,nat_in(a2),nat_in(a3))), 4),
  "cost": run_lib((a0,a1,a2) => run_loop($cost(a0,nat_in(a1),nat_in(a2))), 3),
  "shared": run_lib((a0,a1,a2,a3) => run_loop($shared(a0,nat_in(a1),nat_in(a2),nat_in(a3))), 4),
  "cut": run_lib((a0,a1,a2,a3) => run_loop($cut(a0,nat_in(a1),nat_in(a2),nat_in(a3))), 4),
  "plan": run_lib((a0,a1,a2,a3) => run_loop($plan(nat_in(a0),nat_in(a1),nat_in(a2),nat_in(a3))), 4),
};
