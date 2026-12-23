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

function $cast(_t_0, _b_0) {
  const _a_0 = _t_0["agrees"];
  const _d_0 = _t_0["disagrees"];
  const _p_0 = _t_0["passes"];
  if (_b_0.$ === "Agree") {
    return {$: "Votes", "agrees": nat_chk(_a_0 + 1), "disagrees": _d_0, "passes": _p_0};
  } else if (_b_0.$ === "Disagree") {
    return {$: "Votes", "agrees": _a_0, "disagrees": nat_chk(_d_0 + 1), "passes": _p_0};
  } else {
    return {$: "Votes", "agrees": _a_0, "disagrees": _d_0, "passes": nat_chk(_p_0 + 1)};
  }
}

function $count($0, $1) {
  for (;;) {
    {
      const _bs_0 = $0;
      const _t_0 = $1;
      if (_bs_0.$ === "Nil") {
        return _t_0;
      } else {
        const _b_0 = _bs_0["head"];
        const _rest_0 = _bs_0["tail"];
        $0 = _rest_0;
        $1 = $$cast(_t_0, _b_0);
        continue;
      }
    }
  }
}

function $seen(_t_0) {
  const _a_0 = _t_0["agrees"];
  const _d_0 = _t_0["disagrees"];
  const _p_0 = _t_0["passes"];
  const _x_0 = nat_chk(_d_0 + _p_0);
  return nat_chk(_a_0 + _x_0);
}

function $passes(_seen_0, _agrees_0, _disagrees_0) {
  const _x_0 = (_seen_0 < _agrees_0 ? 0 : _seen_0 - _agrees_0);
  return (_x_0 < _disagrees_0 ? 0 : _x_0 - _disagrees_0);
}

function $coverage_floor(_people_0) {
  return nat_chk($$Nat_div(nat_chk((_people_0 < 30 ? 0 : _people_0 - 30) + 9), 10) + 3);
}

function $minimum() {
  return 3;
}

function $reaches(_k_0, _n_0) {
  return $Nat_is_le(_k_0, _n_0);
}

function $isolates(_k_0, _pool_0) {
  return $Bool_and((0 < _pool_0), (_pool_0 < _k_0));
}

function $hides(_k_0, _whole_0, _part_0) {
  return $Bool_and($$Nat_is_le(_part_0, _whole_0), $$Bool_not($$isolates(_k_0, (_whole_0 < _part_0 ? 0 : _whole_0 - _part_0))));
}

function $viewers(_c_0) {
  const _seen_0 = _c_0["seen"];
  return _seen_0;
}

function $reports(_k_0, _c_0) {
  const _size_0 = _c_0["size"];
  const _listed_0 = _c_0["listed"];
  return $Bool_and(_listed_0, $$reaches(_k_0, _size_0));
}

function $keep(_reported_0, _n_0, _rest_0) {
  if (_reported_0) {
    return {$: "Con", "head": _n_0, "tail": _rest_0};
  } else {
    return _rest_0;
  }
}

function $shown(_k_0, _cells_0) {
  if (_cells_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _c_0 = _cells_0["head"];
    const _rest_0 = _cells_0["tail"];
    return $keep($$reports(_k_0, _c_0), $$viewers(_c_0), $$shown(_k_0, _rest_0));
  }
}

function $all_reach(_k_0, _ns_0) {
  if (_ns_0.$ === "Nil") {
    return true;
  } else {
    const _n_0 = _ns_0["head"];
    const _rest_0 = _ns_0["tail"];
    return $Bool_and($$reaches(_k_0, _n_0), $$all_reach(_k_0, _rest_0));
  }
}

function $sum(_ns_0) {
  if (_ns_0.$ === "Nil") {
    return 0;
  } else {
    const _n_0 = _ns_0["head"];
    const _rest_0 = _ns_0["tail"];
    const _x_0 = $$sum(_rest_0);
    return nat_chk(_n_0 + _x_0);
  }
}

function $verdict(_k_0, _total_0, _ns_0) {
  return $Bool_and($$Bool_not($$List_is_empty(_ns_0)), $$Bool_and($$all_reach(_k_0, _ns_0), $$hides(_k_0, _total_0, $$sum(_ns_0))));
}

function $publishable(_k_0, _total_0, _cells_0) {
  return $verdict(_k_0, _total_0, $$shown(_k_0, _cells_0));
}

function $clustered(_cells_0) {
  if (_cells_0.$ === "Nil") {
    return 0;
  } else {
    const _c_0 = _cells_0["head"];
    const _rest_0 = _cells_0["tail"];
    const _x_0 = $$viewers(_c_0);
    const _x_1 = $$clustered(_rest_0);
    return nat_chk(_x_0 + _x_1);
  }
}

function $settled(_k_0, _total_0, _part_0) {
  if (_total_0.$ === "None") {
    return false;
  } else {
    const _t_0 = _total_0["value"];
    return $hides(_k_0, _t_0, _part_0);
  }
}

function $suppresses(_k_0, _cells_0) {
  if (_cells_0.$ === "Nil") {
    return false;
  } else {
    const _t_0 = _cells_0["head"];
    const _size_0 = _t_0["size"];
    const _rest_0 = _cells_0["tail"];
    const _x_0 = $$Bool_not($$reaches(_k_0, _size_0));
    const _x_1 = $$suppresses(_k_0, _rest_0);
    return (_x_0 || _x_1);
  }
}

function $survives(_suppressed_0, _published_0) {
  const _x_0 = $$Bool_not(_suppressed_0);
  return (_x_0 || _published_0);
}

function $source(_k_0, _total_0, _part_0) {
  if (_total_0.$ === "None") {
    return {$: "Clustered"};
  } else {
    const _t_0 = _total_0["value"];
    return $Bool_pick($$hides(_k_0, _t_0, _part_0), {$: "Clustered"}, {$: "Totals"});
  }
}

function $keeps_floor(_k_0, _people_0, _reporting_0, _published_0) {
  const _x_0 = $$Nat_is_eq(_k_0, $$minimum());
  return $Bool_and($$reaches(_k_0, _people_0), $$Bool_and($$Nat_is_le(2, _reporting_0), (_x_0 || _published_0)));
}

function $reporting(_k_0, _cells_0) {
  return $List_length($$shown(_k_0, _cells_0));
}

function $backed(_k_0, _ns_0) {
  return $Bool_and($$Nat_is_le(2, $$List_length(_ns_0)), $$all_reach(_k_0, _ns_0));
}

function $corroborated(_k_0, _cells_0) {
  return $backed(_k_0, $$shown(_k_0, _cells_0));
}

function $thick(_k_0, _s_0) {
  const _seen_0 = _s_0["seen"];
  const _support_0 = _s_0["support"];
  return $Bool_and($$reaches(_k_0, _seen_0), $$reaches(_k_0, _support_0));
}

function $stays(_k_0, _s_0) {
  const _total_0 = _s_0["total"];
  const _part_0 = _s_0["part"];
  return $settled(_k_0, _total_0, _part_0);
}

function $all_thick(_k_0, _ss_0) {
  if (_ss_0.$ === "Nil") {
    return true;
  } else {
    const _s_0 = _ss_0["head"];
    const _rest_0 = _ss_0["tail"];
    return $Bool_and($$thick(_k_0, _s_0), $$all_thick(_k_0, _rest_0));
  }
}

function $hold(_staying_0, _s_0, _rest_0) {
  if (_staying_0) {
    return {$: "Con", "head": _s_0, "tail": _rest_0};
  } else {
    return _rest_0;
  }
}

function $kept(_k_0, _ss_0) {
  if (_ss_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _s_0 = _ss_0["head"];
    const _rest_0 = _ss_0["tail"];
    return $hold($$stays(_k_0, _s_0), _s_0, $$kept(_k_0, _rest_0));
  }
}

function $fresh(_ss_0) {
  if (_ss_0.$ === "Nil") {
    return 0;
  } else {
    const _t_0 = _ss_0["head"];
    const _newly_0 = _t_0["newly"];
    const _rest_0 = _ss_0["tail"];
    const _x_0 = $$fresh(_rest_0);
    return nat_chk(_newly_0 + _x_0);
  }
}

function $widest(_ss_0) {
  if (_ss_0.$ === "Nil") {
    return 0;
  } else {
    const _t_0 = _ss_0["head"];
    const _support_0 = _t_0["support"];
    const _rest_0 = _ss_0["tail"];
    const _x_0 = $$widest(_rest_0);
    return (_support_0 > _x_0 ? _support_0 : _x_0);
  }
}

function $covered_by(_participants_0, _ss_0) {
  const _x_0 = $$fresh(_ss_0);
  const _x_1 = $$widest(_ss_0);
  const _x_2 = (_x_0 > _x_1 ? _x_0 : _x_1);
  return (_participants_0 < _x_2 ? _participants_0 : _x_2);
}

function $trim(_all_0, _participants_0, _ss_0) {
  if (_ss_0.$ === "Nil") {
    return {$: "Withheld"};
  } else {
    const _s_0 = _ss_0["head"];
    const _rest_0 = _ss_0["tail"];
    return $Bool_pick($$Nat_is_eq(_all_0, nat_chk($$List_length(_rest_0) + 1)), {$: "Whole"}, {$: "Trimmed", "covered": $$covered_by(_participants_0, {$: "Con", "head": _s_0, "tail": _rest_0}), "apart": $$Bool_not($$List_is_empty(_rest_0))});
  }
}

function $gate(_open_0, _k_0, _participants_0, _ss_0) {
  if (!_open_0) {
    return {$: "Withheld"};
  } else {
    return $trim($$List_length(_ss_0), _participants_0, $$kept(_k_0, _ss_0));
  }
}

function $tensions(_k_0, _people_0, _participants_0, _ss_0) {
  return $gate($$Bool_and($$reaches(_k_0, _people_0), $$all_thick(_k_0, _ss_0)), _k_0, _participants_0, _ss_0);
}

function $unit(_b_0) {
  if (_b_0) {
    return 1;
  } else {
    return 0;
  }
}

function $before(_places_0, _mine_0) {
  if (_places_0.$ === "Nil") {
    return 0;
  } else {
    const _p_0 = _places_0["head"];
    const _rest_0 = _places_0["tail"];
    const _x_0 = $$unit((_p_0 < _mine_0));
    const _x_1 = $$before(_rest_0, _mine_0);
    return nat_chk(_x_0 + _x_1);
  }
}

function $admitted(_places_0, _mine_0, _room_0) {
  const _x_0 = $$before(_places_0, _mine_0);
  return (_x_0 < _room_0);
}

function $Nat_div(_a_0, _b_0) {
  return $Nat_div_go(nat_divmod(_a_0, _b_0));
}

function $Nat_is_le(_a_0, _b_0) {
  return $Cmp_is_le(cmp_new(_a_0, _b_0));
}

function $Bool_and(_a_0, _b_0) {
  if (!_a_0) {
    return false;
  } else {
    return _b_0;
  }
}

function $Bool_not(_b_0) {
  if (!_b_0) {
    return true;
  } else {
    return false;
  }
}

function $List_is_empty(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return true;
  } else {
    return false;
  }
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

function $List_length(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return 0;
  } else {
    const _t_0 = _xs_0["tail"];
    return nat_chk($$List_length(_t_0) + 1);
  }
}

function $Nat_div_go(_p_0) {
  const _q_0 = _p_0["fst"];
  return _q_0;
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

const $$cast = $cast;
const $$Nat_div = $Nat_div;
const $$Nat_is_le = $Nat_is_le;
const $$isolates = $isolates;
const $$Bool_not = $Bool_not;
const $$reaches = $reaches;
const $$reports = $reports;
const $$viewers = $viewers;
const $$shown = $shown;
const $$all_reach = $all_reach;
const $$sum = $sum;
const $$List_is_empty = $List_is_empty;
const $$hides = $hides;
const $$Bool_and = $Bool_and;
const $$clustered = $clustered;
const $$suppresses = $suppresses;
const $$minimum = $minimum;
const $$Nat_is_eq = $Nat_is_eq;
const $$List_length = $List_length;
const $$thick = $thick;
const $$all_thick = $all_thick;
const $$stays = $stays;
const $$kept = $kept;
const $$fresh = $fresh;
const $$widest = $widest;
const $$covered_by = $covered_by;
const $$unit = $unit;
const $$before = $before;export default {
  "cast": run_lib((a0,a1) => run_loop($cast(a0,a1)), 2),
  "count": run_lib((a0,a1) => run_loop($count(a0,a1)), 2),
  "seen": run_lib((a0) => run_loop($seen(a0)), 1),
  "passes": run_lib((a0,a1,a2) => run_loop($passes(nat_in(a0),nat_in(a1),nat_in(a2))), 3),
  "coverage_floor": run_lib((a0) => run_loop($coverage_floor(nat_in(a0))), 1),
  "minimum": run_lib(() => run_loop($minimum()), 0),
  "reaches": run_lib((a0,a1) => run_loop($reaches(nat_in(a0),nat_in(a1))), 2),
  "isolates": run_lib((a0,a1) => run_loop($isolates(nat_in(a0),nat_in(a1))), 2),
  "hides": run_lib((a0,a1,a2) => run_loop($hides(nat_in(a0),nat_in(a1),nat_in(a2))), 3),
  "viewers": run_lib((a0) => run_loop($viewers(a0)), 1),
  "reports": run_lib((a0,a1) => run_loop($reports(nat_in(a0),a1)), 2),
  "keep": run_lib((a0,a1,a2) => run_loop($keep(a0,nat_in(a1),a2)), 3),
  "shown": run_lib((a0,a1) => run_loop($shown(nat_in(a0),a1)), 2),
  "all_reach": run_lib((a0,a1) => run_loop($all_reach(nat_in(a0),a1)), 2),
  "sum": run_lib((a0) => run_loop($sum(a0)), 1),
  "verdict": run_lib((a0,a1,a2) => run_loop($verdict(nat_in(a0),nat_in(a1),a2)), 3),
  "publishable": run_lib((a0,a1,a2) => run_loop($publishable(nat_in(a0),nat_in(a1),a2)), 3),
  "clustered": run_lib((a0) => run_loop($clustered(a0)), 1),
  "settled": run_lib((a0,a1,a2) => run_loop($settled(nat_in(a0),a1,nat_in(a2))), 3),
  "suppresses": run_lib((a0,a1) => run_loop($suppresses(nat_in(a0),a1)), 2),
  "survives": run_lib((a0,a1) => run_loop($survives(a0,a1)), 2),
  "source": run_lib((a0,a1,a2) => run_loop($source(nat_in(a0),a1,nat_in(a2))), 3),
  "keeps_floor": run_lib((a0,a1,a2,a3) => run_loop($keeps_floor(nat_in(a0),nat_in(a1),nat_in(a2),a3)), 4),
  "reporting": run_lib((a0,a1) => run_loop($reporting(nat_in(a0),a1)), 2),
  "backed": run_lib((a0,a1) => run_loop($backed(nat_in(a0),a1)), 2),
  "corroborated": run_lib((a0,a1) => run_loop($corroborated(nat_in(a0),a1)), 2),
  "thick": run_lib((a0,a1) => run_loop($thick(nat_in(a0),a1)), 2),
  "stays": run_lib((a0,a1) => run_loop($stays(nat_in(a0),a1)), 2),
  "all_thick": run_lib((a0,a1) => run_loop($all_thick(nat_in(a0),a1)), 2),
  "hold": run_lib((a0,a1,a2) => run_loop($hold(a0,a1,a2)), 3),
  "kept": run_lib((a0,a1) => run_loop($kept(nat_in(a0),a1)), 2),
  "fresh": run_lib((a0) => run_loop($fresh(a0)), 1),
  "widest": run_lib((a0) => run_loop($widest(a0)), 1),
  "covered_by": run_lib((a0,a1) => run_loop($covered_by(nat_in(a0),a1)), 2),
  "trim": run_lib((a0,a1,a2) => run_loop($trim(nat_in(a0),nat_in(a1),a2)), 3),
  "gate": run_lib((a0,a1,a2,a3) => run_loop($gate(a0,nat_in(a1),nat_in(a2),a3)), 4),
  "tensions": run_lib((a0,a1,a2,a3) => run_loop($tensions(nat_in(a0),nat_in(a1),nat_in(a2),a3)), 4),
  "unit": run_lib((a0) => run_loop($unit(a0)), 1),
  "before": run_lib((a0,a1) => run_loop($before(a0,nat_in(a1))), 2),
  "admitted": run_lib((a0,a1,a2) => run_loop($admitted(a0,nat_in(a1),nat_in(a2))), 3),
};
