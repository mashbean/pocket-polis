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

function $divisible(_people_0, _spots_0) {
  return $Bool_and($$Nat_is_le(4, _people_0), $$Nat_is_le(2, _spots_0));
}

function $upward(_left_0, _k_0) {
  if (_left_0 == 0) {
    return {$: "Nil"};
  } else {
    const _p_0 = (_left_0 - 1);
    return {$: "Con", "head": _k_0, "tail": $$upward(_p_0, nat_chk(_k_0 + 1))};
  }
}

function $attempts(_spots_0, _points_0) {
  const _x_0 = (_points_0 < 1 ? 0 : _points_0 - 1);
  const _x_1 = (_spots_0 < _x_0 ? _spots_0 : _x_0);
  const _x_2 = (5 < _x_1 ? 5 : _x_1);
  return $upward((_x_2 < 1 ? 0 : _x_2 - 1), 2);
}

function $headcount(_dots_0, _g_0) {
  if (_dots_0.$ === "Nil") {
    return 0;
  } else {
    const _t_0 = _dots_0["head"];
    const _h_0 = _t_0["group"];
    const _w_0 = _t_0["people"];
    const _rest_0 = _dots_0["tail"];
    const _x_0 = $$Bool_pick($$Nat_is_eq(_h_0, _g_0), _w_0, 0);
    const _x_1 = $$headcount(_rest_0, _g_0);
    return nat_chk(_x_0 + _x_1);
  }
}

function $peopled(_k_0, _dots_0) {
  if (_k_0 == 0) {
    return true;
  } else {
    const _p_0 = (_k_0 - 1);
    return $Bool_and($$Nat_is_le(2, $$headcount(_dots_0, _p_0)), $$peopled(_p_0, _dots_0));
  }
}

function $clear(_one_0, _score_0) {
  return $Nat_is_le(_one_0, nat_chk(_score_0 + _score_0));
}

function $holds(_s_0, _one_0) {
  const _k_0 = _s_0["k"];
  const _score_0 = _s_0["score"];
  const _dots_0 = _s_0["dots"];
  return $Bool_and($$clear(_one_0, _score_0), $$peopled(_k_0, _dots_0));
}

function $scored(_s_0) {
  const _k_0 = _s_0["k"];
  const _score_0 = _s_0["score"];
  return {$: "Score", "k": _k_0, "score": _score_0};
}

function $keep(_ok_0, _s_0, _rest_0) {
  if (_ok_0) {
    return {$: "Con", "head": _s_0, "tail": _rest_0};
  } else {
    return _rest_0;
  }
}

function $standing(_splits_0, _one_0) {
  if (_splits_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _s_0 = _splits_0["head"];
    const _rest_0 = _splits_0["tail"];
    return $keep($$holds(_s_0, _one_0), $$scored(_s_0), $$standing(_rest_0, _one_0));
  }
}

function $better(_s_0, _best_0) {
  const _a_0 = _s_0["k"];
  const _x_0 = _s_0["score"];
  const _b_0 = _best_0["k"];
  const _y_0 = _best_0["score"];
  return $Bool_pick((_y_0 < _x_0), {$: "Score", "k": _a_0, "score": _x_0}, {$: "Score", "k": _b_0, "score": _y_0});
}

function $leader($0, $1) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _best_0 = $1;
      if (_xs_0.$ === "Nil") {
        return _best_0;
      } else {
        const _s_0 = _xs_0["head"];
        const _rest_0 = _xs_0["tail"];
        $0 = _rest_0;
        $1 = $$better(_s_0, _best_0);
        continue;
      }
    }
  }
}

function $score_of(_xs_0, _k_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _t_0 = _xs_0["head"];
    const _j_0 = _t_0["k"];
    const _x_0 = _t_0["score"];
    const _rest_0 = _xs_0["tail"];
    return $Bool_pick($$Nat_is_eq(_j_0, _k_0), {$: "Some", "value": _x_0}, $$score_of(_rest_0, _k_0));
  }
}

function $margin() {
  return 50;
}

function $steady(_one_0, _best_0, _prior_0) {
  const _x_0 = $$margin();
  const _x_1 = (_best_0 < _prior_0 ? 0 : _best_0 - _prior_0);
  return $Nat_is_le(nat_chk(_x_0 * _x_1), _one_0);
}

function $smooth(_one_0, _best_0, _k_0, _prior_0) {
  const _b_0 = _best_0["k"];
  const _y_0 = _best_0["score"];
  if (_prior_0.$ === "None") {
    return _b_0;
  } else {
    const _x_0 = _prior_0["value"];
    return $Bool_pick($$steady(_one_0, _y_0, _x_0), _k_0, _b_0);
  }
}

function $number(_s_0) {
  const _k_0 = _s_0["k"];
  return _k_0;
}

function $select(_first_0, _rest_0, _one_0, _prior_0) {
  if (_prior_0.$ === "None") {
    return $number($$leader(_rest_0, _first_0));
  } else {
    const _k_0 = _prior_0["value"];
    return $smooth(_one_0, $$leader(_rest_0, _first_0), _k_0, $$score_of({$: "Con", "head": _first_0, "tail": _rest_0}, _k_0));
  }
}

function $choose(_xs_0, _one_0, _prior_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "United"};
  } else {
    const _s_0 = _xs_0["head"];
    const _rest_0 = _xs_0["tail"];
    return {$: "Divided", "k": $$select(_s_0, _rest_0, _one_0, _prior_0)};
  }
}

function $settle(_splits_0, _one_0, _prior_0) {
  return $choose($$standing(_splits_0, _one_0), _one_0, _prior_0);
}

function $join(_a_0, _b_0) {
  const _p_0 = _a_0["people"];
  const _x_0 = _a_0["agrees"];
  const _y_0 = _a_0["disagrees"];
  const _m_0 = _a_0["seen"];
  const _q_0 = _b_0["people"];
  const _u_0 = _b_0["agrees"];
  const _v_0 = _b_0["disagrees"];
  const _n_0 = _b_0["seen"];
  return {$: "Answers", "people": nat_chk(_p_0 + _q_0), "agrees": nat_chk(_x_0 + _u_0), "disagrees": nat_chk(_y_0 + _v_0), "seen": nat_chk(_m_0 + _n_0)};
}

function $everybody(_row_0) {
  if (_row_0.$ === "Nil") {
    return {$: "Answers", "people": 0, "agrees": 0, "disagrees": 0, "seen": 0};
  } else {
    const _c_0 = _row_0["head"];
    const _rest_0 = _row_0["tail"];
    return $join(_c_0, $$everybody(_rest_0));
  }
}

function $distance(_x_0, _y_0) {
  const _x_1 = (_x_0 < _y_0 ? 0 : _x_0 - _y_0);
  const _x_2 = (_y_0 < _x_0 ? 0 : _y_0 - _x_0);
  return nat_chk(_x_1 + _x_2);
}

function $square(_x_0) {
  return nat_chk(_x_0 * _x_0);
}

function $share(_a_0, _by_0) {
  if (_by_0 == 0) {
    return 0;
  } else {
    const _p_0 = (_by_0 - 1);
    return $Nat_div(nat_chk(_a_0 + _p_0), _by_0);
  }
}

function $lean(_c_0, _t_0) {
  const _a_0 = _c_0["agrees"];
  const _d_0 = _c_0["disagrees"];
  const _n_0 = _c_0["seen"];
  const _x_0 = _t_0["agrees"];
  const _y_0 = _t_0["disagrees"];
  const _m_0 = _t_0["seen"];
  const _x_1 = nat_chk(_a_0 * _m_0);
  const _x_2 = nat_chk(_n_0 * _y_0);
  const _x_3 = nat_chk(_d_0 * _m_0);
  const _x_4 = nat_chk(_n_0 * _x_0);
  return $distance(nat_chk(_x_1 + _x_2), nat_chk(_x_3 + _x_4));
}

function $apart(_c_0, _t_0, _fine_0) {
  const _p_0 = _c_0["people"];
  const _a_0 = _c_0["agrees"];
  const _d_0 = _c_0["disagrees"];
  const _n_0 = _c_0["seen"];
  const _q_0 = _t_0["people"];
  const _x_0 = _t_0["agrees"];
  const _y_0 = _t_0["disagrees"];
  const _m_0 = _t_0["seen"];
  const _x_1 = $$lean({$: "Answers", "people": _p_0, "agrees": _a_0, "disagrees": _d_0, "seen": _n_0}, {$: "Answers", "people": _q_0, "agrees": _x_0, "disagrees": _y_0, "seen": _m_0});
  return $share($$square($$share(nat_chk(_x_1 * _fine_0), _m_0)), _p_0);
}

function $between(_row_0, _t_0, _fine_0) {
  if (_row_0.$ === "Nil") {
    return 0;
  } else {
    const _c_0 = _row_0["head"];
    const _rest_0 = _row_0["tail"];
    const _x_0 = $$apart(_c_0, _t_0, _fine_0);
    const _x_1 = $$between(_rest_0, _t_0, _fine_0);
    return nat_chk(_x_0 + _x_1);
  }
}

function $spread(_t_0, _fine_0) {
  const _x_0 = _t_0["agrees"];
  const _y_0 = _t_0["disagrees"];
  const _m_0 = _t_0["seen"];
  const _x_1 = nat_chk(_x_0 + _y_0);
  const _x_2 = nat_chk(_x_1 * _m_0);
  const _x_3 = $$square($$distance(_x_0, _y_0));
  const _x_4 = (_x_2 < _x_3 ? 0 : _x_2 - _x_3);
  const _x_5 = $$square(_fine_0);
  return $Nat_div(nat_chk(_x_4 * _x_5), _m_0);
}

function $statement(_row_0, _fine_0, _acc_0) {
  const _g_0 = _acc_0["groups"];
  const _a_0 = _acc_0["all"];
  const _t_0 = $$everybody(_row_0);
  const _x_0 = $$between(_row_0, _t_0, _fine_0);
  const _x_1 = $$spread(_t_0, _fine_0);
  return {$: "Shares", "groups": nat_chk(_x_0 + _g_0), "all": nat_chk(_x_1 + _a_0)};
}

function $shares($0, $1, $2) {
  for (;;) {
    {
      const _rows_0 = $0;
      const _fine_0 = $1;
      const _acc_0 = $2;
      if (_rows_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _row_0 = _rows_0["head"];
        const _rest_0 = _rows_0["tail"];
        $0 = _rest_0;
        $1 = _fine_0;
        $2 = $$statement(_row_0, _fine_0, _acc_0);
        continue;
      }
    }
  }
}

function $enough(_s_0) {
  const _g_0 = _s_0["groups"];
  const _a_0 = _s_0["all"];
  return $Bool_and((0 < _a_0), $$Nat_is_le(nat_chk(2 * _a_0), nat_chk(3 * _g_0)));
}

function $explained(_rows_0, _fine_0) {
  return $enough($$shares(_rows_0, _fine_0, {$: "Shares", "groups": 0, "all": 0}));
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

function $Bool_pick(_c_0, _a_0, _b_0) {
  if (!_c_0) {
    return _b_0;
  } else {
    return _a_0;
  }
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
const $$upward = $upward;
const $$Nat_is_eq = $Nat_is_eq;
const $$Bool_pick = $Bool_pick;
const $$headcount = $headcount;
const $$peopled = $peopled;
const $$clear = $clear;
const $$holds = $holds;
const $$scored = $scored;
const $$standing = $standing;
const $$better = $better;
const $$score_of = $score_of;
const $$margin = $margin;
const $$steady = $steady;
const $$leader = $leader;
const $$select = $select;
const $$everybody = $everybody;
const $$lean = $lean;
const $$share = $share;
const $$square = $square;
const $$apart = $apart;
const $$between = $between;
const $$distance = $distance;
const $$spread = $spread;
const $$statement = $statement;
const $$shares = $shares;export default {
  "divisible": run_lib((a0,a1) => run_loop($divisible(nat_in(a0),nat_in(a1))), 2),
  "upward": run_lib((a0,a1) => run_loop($upward(nat_in(a0),nat_in(a1))), 2),
  "attempts": run_lib((a0,a1) => run_loop($attempts(nat_in(a0),nat_in(a1))), 2),
  "headcount": run_lib((a0,a1) => run_loop($headcount(a0,nat_in(a1))), 2),
  "peopled": run_lib((a0,a1) => run_loop($peopled(nat_in(a0),a1)), 2),
  "clear": run_lib((a0,a1) => run_loop($clear(nat_in(a0),nat_in(a1))), 2),
  "holds": run_lib((a0,a1) => run_loop($holds(a0,nat_in(a1))), 2),
  "scored": run_lib((a0) => run_loop($scored(a0)), 1),
  "keep": run_lib((a0,a1,a2) => run_loop($keep(a0,a1,a2)), 3),
  "standing": run_lib((a0,a1) => run_loop($standing(a0,nat_in(a1))), 2),
  "better": run_lib((a0,a1) => run_loop($better(a0,a1)), 2),
  "leader": run_lib((a0,a1) => run_loop($leader(a0,a1)), 2),
  "score_of": run_lib((a0,a1) => run_loop($score_of(a0,nat_in(a1))), 2),
  "margin": run_lib(() => run_loop($margin()), 0),
  "steady": run_lib((a0,a1,a2) => run_loop($steady(nat_in(a0),nat_in(a1),nat_in(a2))), 3),
  "smooth": run_lib((a0,a1,a2,a3) => run_loop($smooth(nat_in(a0),a1,nat_in(a2),a3)), 4),
  "number": run_lib((a0) => run_loop($number(a0)), 1),
  "select": run_lib((a0,a1,a2,a3) => run_loop($select(a0,a1,nat_in(a2),a3)), 4),
  "choose": run_lib((a0,a1,a2) => run_loop($choose(a0,nat_in(a1),a2)), 3),
  "settle": run_lib((a0,a1,a2) => run_loop($settle(a0,nat_in(a1),a2)), 3),
  "join": run_lib((a0,a1) => run_loop($join(a0,a1)), 2),
  "everybody": run_lib((a0) => run_loop($everybody(a0)), 1),
  "distance": run_lib((a0,a1) => run_loop($distance(nat_in(a0),nat_in(a1))), 2),
  "square": run_lib((a0) => run_loop($square(nat_in(a0))), 1),
  "share": run_lib((a0,a1) => run_loop($share(nat_in(a0),nat_in(a1))), 2),
  "lean": run_lib((a0,a1) => run_loop($lean(a0,a1)), 2),
  "apart": run_lib((a0,a1,a2) => run_loop($apart(a0,a1,nat_in(a2))), 3),
  "between": run_lib((a0,a1,a2) => run_loop($between(a0,a1,nat_in(a2))), 3),
  "spread": run_lib((a0,a1) => run_loop($spread(a0,nat_in(a1))), 2),
  "statement": run_lib((a0,a1,a2) => run_loop($statement(a0,nat_in(a1),a2)), 3),
  "shares": run_lib((a0,a1,a2) => run_loop($shares(a0,nat_in(a1),a2)), 3),
  "enough": run_lib((a0) => run_loop($enough(a0)), 1),
  "explained": run_lib((a0,a1) => run_loop($explained(a0,nat_in(a1))), 2),
};
