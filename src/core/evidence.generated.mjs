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

function $reports(_k_0, _size_0) {
  return $Bool_not((_size_0 < _k_0));
}

function $visible(_k_0, _size_0, _cell_0) {
  return $Bool_pick($$reports(_k_0, _size_0), _cell_0, {$: "Hidden"});
}

function $names(_a_0, _b_0) {
  return $Bool_and(_a_0, _b_0);
}

function $theme(_named_0, _public_0) {
  const _x_0 = $$Bool_not(_named_0);
  return (_x_0 || _public_0);
}

function $rotated(_current_0, _revision_0, _same_0) {
  return $Bool_and($$Bool_and(_current_0, _revision_0), $$Bool_not(_same_0));
}

function $stance(_rep_0, _stale_0, _known_0, _listed_0) {
  const _x_0 = $$Bool_not(_known_0);
  const _x_1 = $$Bool_and(_stale_0, (_x_0 || _listed_0));
  return (_rep_0 || _x_1);
}

function $agreement(_c_0) {
  if (_c_0.$ === "Hidden") {
    return {$: "Rate", "votes": 0, "total": 0};
  } else {
    const _a_0 = _c_0["agrees"];
    const _n_0 = _c_0["seen"];
    return {$: "Rate", "votes": _a_0, "total": _n_0};
  }
}

function $observed(_r_0) {
  const _n_0 = _r_0["total"];
  return $Nat_is_gt(_n_0, 0);
}

function $distance(_x_0, _y_0) {
  const _x_1 = (_x_0 < _y_0 ? 0 : _x_0 - _y_0);
  const _x_2 = (_y_0 < _x_0 ? 0 : _y_0 - _x_0);
  return nat_chk(_x_1 + _x_2);
}

function $gap(_x_0, _y_0) {
  const _a_0 = _x_0["votes"];
  const _m_0 = _x_0["total"];
  const _b_0 = _y_0["votes"];
  const _n_0 = _y_0["total"];
  return {$: "Rate", "votes": $$distance(nat_chk(_a_0 * _n_0), nat_chk(_b_0 * _m_0)), "total": nat_chk(_m_0 * _n_0)};
}

function $points() {
  return 35;
}

function $wide(_r_0) {
  const _a_0 = _r_0["votes"];
  const _n_0 = _r_0["total"];
  const _x_0 = $$points();
  return $Nat_is_ge(nat_chk(100 * _a_0), nat_chk(_x_0 * _n_0));
}

function $divides(_r_0, _groups_0, _rep_0) {
  const _x_0 = $$wide(_r_0);
  const _x_1 = $$Bool_and($$Nat_is_eq(_groups_0, 2), _rep_0);
  return $Bool_and($$observed(_r_0), (_x_0 || _x_1));
}

function $side(_k_0, _size_0, _cell_0, _rep_0) {
  return {$: "Side", "rate": $$agreement($$visible(_k_0, _size_0, _cell_0)), "rep": _rep_0};
}

function $distinguishes(_groups_0, _a_0, _b_0) {
  const _x_0 = _a_0["rate"];
  const _p_0 = _a_0["rep"];
  const _y_0 = _b_0["rate"];
  const _q_0 = _b_0["rep"];
  return $divides($$gap(_x_0, _y_0), _groups_0, (_p_0 || _q_0));
}

function $retain(_known_0, _stale_0, _both_0, _divided_0) {
  const _x_0 = $$Bool_not(_known_0);
  const _x_1 = $$Bool_and(_both_0, (_stale_0 || _divided_0));
  return (_x_0 || _x_1);
}

function $multiple(_groups_0) {
  return $Nat_is_ge(_groups_0, 2);
}

function $enough(_success_0, _seen_0) {
  const _x_0 = nat_chk(_success_0 + 1);
  const _x_1 = nat_chk(_seen_0 + 2);
  return $Nat_is_ge(nat_chk(5 * _x_0), nat_chk(3 * _x_1));
}

function $supports(_c_0, _agree_0, _floor_0) {
  if (_c_0.$ === "Hidden") {
    return $Nat_is_ge(_floor_0, 60);
  } else {
    const _a_0 = _c_0["agrees"];
    const _d_0 = _c_0["disagrees"];
    const _n_0 = _c_0["seen"];
    return $enough($$Bool_pick(_agree_0, _a_0, _d_0), _n_0);
  }
}

function $consensus(_cells_0, _agree_0, _floor_0) {
  if (_cells_0.$ === "Nil") {
    return true;
  } else {
    const _c_0 = _cells_0["head"];
    const _rest_0 = _cells_0["tail"];
    return $Bool_and($$supports(_c_0, _agree_0, _floor_0), $$consensus(_rest_0, _agree_0, _floor_0));
  }
}

function $lower(_x_0, _y_0) {
  const _a_0 = _x_0["votes"];
  const _m_0 = _x_0["total"];
  const _b_0 = _y_0["votes"];
  const _n_0 = _y_0["total"];
  const _x_1 = nat_chk(_a_0 * _n_0);
  const _x_2 = nat_chk(_b_0 * _m_0);
  return (_x_1 < _x_2);
}

function $lesser(_x_0, _y_0) {
  return $Bool_pick($$lower(_x_0, _y_0), _x_0, _y_0);
}

function $include(_r_0, _bounds_0) {
  const _lo_0 = _bounds_0["low"];
  const _hi_0 = _bounds_0["high"];
  const _n_0 = _bounds_0["count"];
  const _high_0 = $$Bool_pick($$lower(_hi_0, _r_0), _r_0, _hi_0);
  return $Bool_pick($$observed(_r_0), {$: "Bounds", "low": $$lesser(_lo_0, _r_0), "high": _high_0, "count": nat_chk(_n_0 + 1)}, {$: "Bounds", "low": _lo_0, "high": _hi_0, "count": _n_0});
}

function $spread($0, $1) {
  for (;;) {
    {
      const _cells_0 = $0;
      const _bounds_0 = $1;
      if (_cells_0.$ === "Nil") {
        const _lo_0 = _bounds_0["low"];
        const _hi_0 = _bounds_0["high"];
        const _n_0 = _bounds_0["count"];
        return $Bool_pick($$multiple(_n_0), $$gap(_lo_0, _hi_0), {$: "Rate", "votes": 0, "total": 0});
      } else {
        const _c_0 = _cells_0["head"];
        const _rest_0 = _cells_0["tail"];
        $0 = _rest_0;
        $1 = $$include($$agreement(_c_0), _bounds_0);
        continue;
      }
    }
  }
}

function $across(_cells_0) {
  return $spread(_cells_0, {$: "Bounds", "low": {$: "Rate", "votes": 1, "total": 1}, "high": {$: "Rate", "votes": 0, "total": 1}, "count": 0});
}

function $candidate(_rep_0, _r_0) {
  const _x_0 = $$Bool_and($$observed(_r_0), $$wide(_r_0));
  return (_rep_0 || _x_0);
}

function $missing(_floor_0, _weakest_0) {
  if (_floor_0.$ === "None") {
    return $lesser(_weakest_0, {$: "Rate", "votes": 1, "total": 2});
  } else {
    const _r_0 = _floor_0["value"];
    return _r_0;
  }
}

function $strength($0, $1, $2, $3) {
  for (;;) {
    {
      const _cells_0 = $0;
      const _floor_0 = $1;
      const _weakest_0 = $2;
      const _absent_0 = $3;
      if (_cells_0.$ === "Nil") {
        return $Bool_pick(_absent_0, $$missing(_floor_0, _weakest_0), _weakest_0);
      } else {
        const _t_0 = _cells_0["head"];
        if (_t_0.$ === "None") {
          const _rest_0 = _cells_0["tail"];
          $0 = _rest_0;
          $1 = _floor_0;
          $2 = _weakest_0;
          $3 = _absent_0;
          continue;
        } else {
          const _t_1 = _t_0["value"];
          if (_t_1.$ === "Hidden") {
            const _rest_1 = _cells_0["tail"];
            $0 = _rest_1;
            $1 = _floor_0;
            $2 = _weakest_0;
            $3 = true;
            continue;
          } else {
            const _a_0 = _t_1["agrees"];
            const _d_0 = _t_1["disagrees"];
            const _n_0 = _t_1["seen"];
            const _rest_2 = _cells_0["tail"];
            $0 = _rest_2;
            $1 = _floor_0;
            $2 = $$lesser(_weakest_0, {$: "Rate", "votes": nat_chk((_a_0 > _d_0 ? _a_0 : _d_0) + 1), "total": nat_chk(_n_0 + 2)});
            $3 = _absent_0;
            continue;
          }
        }
      }
    }
  }
}

function $digits(_n_0) {
  return {$: "Con", "head": $$Nat_mod(_n_0, (10000000 )), "tail": {$: "Con", "head": $$Nat_div(_n_0, (10000000 )), "tail": {$: "Nil"}}};
}

function $scale(_xs_0, _m_0, _carry_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Con", "head": _carry_0, "tail": {$: "Nil"}};
  } else {
    const _x_0 = _xs_0["head"];
    const _rest_0 = _xs_0["tail"];
    const _x_1 = nat_chk(_x_0 * _m_0);
    const _v_0 = nat_chk(_x_1 + _carry_0);
    return {$: "Con", "head": $$Nat_mod(_v_0, (10000000 )), "tail": $$scale(_rest_0, _m_0, $$Nat_div(_v_0, (10000000 )))};
  }
}

function $plus(_xs_0, _ys_0, _carry_0) {
  if (_xs_0.$ === "Nil") {
    return $scale(_ys_0, 1, _carry_0);
  } else {
    const _x_0 = _xs_0["head"];
    const _xt_0 = _xs_0["tail"];
    if (_ys_0.$ === "Nil") {
      return $scale({$: "Con", "head": _x_0, "tail": _xt_0}, 1, _carry_0);
    } else {
      const _y_0 = _ys_0["head"];
      const _yt_0 = _ys_0["tail"];
      const _x_1 = nat_chk(_x_0 + _y_0);
      const _v_0 = nat_chk(_x_1 + _carry_0);
      return {$: "Con", "head": $$Nat_mod(_v_0, (10000000 )), "tail": $$plus(_xt_0, _yt_0, $$Nat_div(_v_0, (10000000 )))};
    }
  }
}

function $times(_xs_0, _ys_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _x_0 = _xs_0["head"];
    const _xt_0 = _xs_0["tail"];
    return $plus($$scale(_ys_0, _x_0, 0), {$: "Con", "head": 0, "tail": $$times(_xt_0, _ys_0)}, 0);
  }
}

function $higher($0, $1, $2) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _ys_0 = $1;
      const _ahead_0 = $2;
      if (_xs_0.$ === "Nil") {
        if (_ys_0.$ === "Nil") {
          return _ahead_0;
        } else {
          const _y_0 = _ys_0["head"];
          const _yt_0 = _ys_0["tail"];
          $0 = {$: "Nil"};
          $1 = _yt_0;
          $2 = $$Bool_and($$Nat_is_eq(_y_0, 0), _ahead_0);
          continue;
        }
      } else {
        const _x_0 = _xs_0["head"];
        const _xt_0 = _xs_0["tail"];
        if (_ys_0.$ === "Nil") {
          const _x_1 = $$Nat_is_gt(_x_0, 0);
          $0 = _xt_0;
          $1 = {$: "Nil"};
          $2 = (_x_1 || _ahead_0);
          continue;
        } else {
          const _y_1 = _ys_0["head"];
          const _yt_1 = _ys_0["tail"];
          const _x_2 = $$Nat_is_gt(_x_0, _y_1);
          const _x_3 = $$Bool_and($$Nat_is_eq(_x_0, _y_1), _ahead_0);
          $0 = _xt_0;
          $1 = _yt_1;
          $2 = (_x_2 || _x_3);
          continue;
        }
      }
    }
  }
}

function $fraction(_r_0) {
  const _a_0 = _r_0["votes"];
  const _n_0 = _r_0["total"];
  return {$: "Total", "num": $$digits(_a_0), "den": $$digits((_n_0 > 1 ? _n_0 : 1))};
}

function $combine(_x_0, _y_0) {
  const _a_0 = _x_0["num"];
  const _m_0 = _x_0["den"];
  const _b_0 = _y_0["num"];
  const _n_0 = _y_0["den"];
  return {$: "Total", "num": $$plus($$times(_a_0, _n_0), $$times(_b_0, _m_0), 0), "den": $$times(_m_0, _n_0)};
}

function $exceeds(_x_0, _y_0, _unit_0) {
  const _a_0 = _x_0["num"];
  const _m_0 = _x_0["den"];
  const _b_0 = _y_0["num"];
  const _n_0 = _y_0["den"];
  const _u_0 = $$digits(_unit_0);
  return $higher($$times(_u_0, $$times(_a_0, _n_0)), $$plus($$times(_u_0, $$times(_b_0, _m_0)), $$times(_m_0, _n_0), 0), false);
}

function $citations() {
  return 4;
}

function $total(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Total", "num": {$: "Con", "head": 0, "tail": {$: "Nil"}}, "den": {$: "Con", "head": 1, "tail": {$: "Nil"}}};
  } else {
    const _t_0 = _xs_0["head"];
    const _r_0 = _t_0["score"];
    const _rest_0 = _xs_0["tail"];
    return $combine($$fraction(_r_0), $$total(_rest_0));
  }
}

function $matches(_who_0, _e_0) {
  if (_who_0.$ === "None") {
    return true;
  } else {
    const _id_0 = _who_0["value"];
    const _s_0 = _e_0["sid"];
    return $Nat_is_eq(_id_0, _s_0);
  }
}

function $count(_xs_0, _who_0) {
  if (_xs_0.$ === "Nil") {
    return 0;
  } else {
    const _x_0 = _xs_0["head"];
    const _rest_0 = _xs_0["tail"];
    const _x_1 = $$Bool_pick($$matches(_who_0, _x_0), 1, 0);
    const _x_2 = $$count(_rest_0, _who_0);
    return nat_chk(_x_1 + _x_2);
  }
}

function $prefer(_equal_0, _more_0, _next_0, _best_0) {
  if (!_equal_0) {
    return _more_0;
  } else {
    return $exceeds($$total(_next_0), $$total(_best_0), (1000000000 ));
  }
}

function $better(_next_0, _best_0) {
  const _n_0 = $$count(_next_0, {$: "None"});
  const _m_0 = $$count(_best_0, {$: "None"});
  return $prefer($$Nat_is_eq(_n_0, _m_0), $$Nat_is_gt(_n_0, _m_0), _next_0, _best_0);
}

function $ahead_within(_tie_0, _x_0, _y_0, _unit_0) {
  if (_tie_0) {
    return $Bool_not($$exceeds($$fraction(_y_0), $$fraction(_x_0), _unit_0));
  } else {
    return $exceeds($$fraction(_x_0), $$fraction(_y_0), _unit_0);
  }
}

function $first(_smooth_0, _x_0, _y_0) {
  if (!_smooth_0) {
    const _i_0 = _x_0["sid"];
    const _t_0 = _x_0["score"];
    const _a_0 = _t_0["votes"];
    const _m_0 = _t_0["total"];
    const _j_0 = _y_0["sid"];
    const _t_1 = _y_0["score"];
    const _b_0 = _t_1["votes"];
    const _n_0 = _t_1["total"];
    return $higher($$times($$digits(_a_0), $$digits(_n_0)), $$times($$digits(_b_0), $$digits(_m_0)), $$Nat_is_le(_i_0, _j_0));
  } else {
    const _i_1 = _x_0["sid"];
    const _a_1 = _x_0["score"];
    const _j_1 = _y_0["sid"];
    const _b_1 = _y_0["score"];
    return $ahead_within($$Nat_is_le(_i_1, _j_1), _a_1, _b_1, (1000000000 ));
  }
}

function $insert(_xs_0, _x_0, _smooth_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Con", "head": _x_0, "tail": {$: "Nil"}};
  } else {
    const _y_0 = _xs_0["head"];
    const _rest_0 = _xs_0["tail"];
    const _wins_0 = $$first(_smooth_0, _x_0, _y_0);
    return {$: "Con", "head": $$Bool_pick(_wins_0, _x_0, _y_0), "tail": $$insert(_rest_0, $$Bool_pick(_wins_0, _y_0, _x_0), _smooth_0)};
  }
}

function $rank(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _x_0 = _xs_0["head"];
    const _rest_0 = _xs_0["tail"];
    return $insert($$rank(_rest_0), _x_0, true);
  }
}

function $consider(_known_0, _groups_0, _a_0, _b_0, _sid_0, _best_0) {
  const _x_0 = _a_0["rate"];
  const _p_0 = _a_0["rep"];
  const _y_0 = _b_0["rate"];
  const _q_0 = _b_0["rep"];
  const _r_0 = $$gap(_x_0, _y_0);
  return $Bool_pick($$Bool_and(_known_0, $$divides(_r_0, _groups_0, (_p_0 || _q_0))), $$List_take($$insert(_best_0, {$: "Item", "sid": _sid_0, "score": _r_0}, false), $$citations()), _best_0);
}

function $prompt_first(_left_0, _right_0, _ar_0, _br_0, _x_0, _y_0, _tie_0) {
  const _rep_0 = $$Bool_pick($$Nat_is_gt($$distance(_x_0, _y_0), (1000 )), $$Nat_is_gt(_x_0, _y_0), _tie_0);
  const _x_1 = $$Bool_not(_br_0);
  const _priority_0 = $$Bool_pick(_ar_0, (_x_1 || _rep_0), $$Bool_and($$Bool_not(_br_0), _rep_0));
  return $ahead_within(_priority_0, _left_0, _right_0, (1000000 ));
}

function $grounded($0, $1) {
  for (;;) {
    {
      const _offsets_0 = $0;
      const _found_0 = $1;
      if (_offsets_0.$ === "Nil") {
        return _found_0;
      } else {
        const _x_0 = _offsets_0["head"];
        const _rest_0 = _offsets_0["tail"];
        const _x_1 = $$Nat_is_le(_x_0, 2);
        $0 = _rest_0;
        $1 = (_x_1 || _found_0);
        continue;
      }
    }
  }
}

function $fabricated(_value_0, _offsets_0) {
  const _x_0 = $$Nat_is_gt(_value_0, 100);
  const _x_1 = $$Bool_not($$grounded(_offsets_0, false));
  return (_x_0 || _x_1);
}

function $participants() {
  return 4;
}

function $sufficient(_people_0, _groups_0, _statements_0) {
  return $Bool_and($$Bool_and($$Nat_is_ge(_people_0, $$participants()), $$multiple(_groups_0)), $$Nat_is_ge(_statements_0, 3));
}

function $chinese(_counted_0) {
  return $Nat_is_ge(_counted_0, 3);
}

function $limits() {
  return {$: "Limits", "points": 5, "tensions": 6, "fallback": 3, "examples": 8};
}

function $topics(_n_0) {
  const _x_0 = (3 > _n_0 ? 3 : _n_0);
  return {$: "Topics", "low": (3 < _n_0 ? 3 : _n_0), "high": (7 < _x_0 ? 7 : _x_0)};
}

function $valid_count(_raw_0, _valid_0, _overview_0) {
  return $Bool_and($$Bool_and($$Nat_is_gt(_raw_0, 0), $$Nat_is_le(_raw_0, $$Bool_pick(_overview_0, 5, $$citations()))), $$Nat_is_eq(_raw_0, _valid_0));
}

function $inline_sid(_source_0, _allowed_0) {
  return (_source_0 || _allowed_0);
}

function $Bool_not(_b_0) {
  if (!_b_0) {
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

function $Bool_and(_a_0, _b_0) {
  if (!_a_0) {
    return false;
  } else {
    return _b_0;
  }
}

function $Nat_is_gt(_a_0, _b_0) {
  return $Cmp_is_gt(cmp_new(_a_0, _b_0));
}

function $Nat_is_ge(_a_0, _b_0) {
  return $Cmp_is_ge(cmp_new(_a_0, _b_0));
}

function $Nat_is_eq(_a_0, _b_0) {
  return $Cmp_is_eq(cmp_new(_a_0, _b_0));
}

function $Nat_mod(_a_0, _b_0) {
  return $Nat_mod_go(nat_divmod(_a_0, _b_0));
}

function $Nat_div(_a_0, _b_0) {
  return $Nat_div_go(nat_divmod(_a_0, _b_0));
}

function $Nat_is_le(_a_0, _b_0) {
  return $Cmp_is_le(cmp_new(_a_0, _b_0));
}

function $List_take(_xs_0, _n_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    if (_n_0 == 0) {
      return {$: "Nil"};
    } else {
      const _p_0 = (_n_0 - 1);
      return {$: "Con", "head": _h_0, "tail": $$List_take(_t_0, _p_0)};
    }
  }
}

function $Cmp_is_gt(_c_0) {
  if (_c_0.$ === "GT") {
    return true;
  } else {
    return false;
  }
}

function $Cmp_is_ge(_c_0) {
  if (_c_0.$ === "LT") {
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

function $Nat_mod_go(_p_0) {
  const _r_0 = _p_0["snd"];
  return _r_0;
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

const $$reports = $reports;
const $$Bool_not = $Bool_not;
const $$Bool_and = $Bool_and;
const $$distance = $distance;
const $$points = $points;
const $$observed = $observed;
const $$wide = $wide;
const $$Nat_is_eq = $Nat_is_eq;
const $$visible = $visible;
const $$agreement = $agreement;
const $$gap = $gap;
const $$Bool_pick = $Bool_pick;
const $$supports = $supports;
const $$consensus = $consensus;
const $$lower = $lower;
const $$lesser = $lesser;
const $$multiple = $multiple;
const $$include = $include;
const $$missing = $missing;
const $$Nat_mod = $Nat_mod;
const $$Nat_div = $Nat_div;
const $$scale = $scale;
const $$plus = $plus;
const $$times = $times;
const $$Nat_is_gt = $Nat_is_gt;
const $$digits = $digits;
const $$fraction = $fraction;
const $$total = $total;
const $$matches = $matches;
const $$count = $count;
const $$exceeds = $exceeds;
const $$Nat_is_le = $Nat_is_le;
const $$first = $first;
const $$insert = $insert;
const $$rank = $rank;
const $$divides = $divides;
const $$citations = $citations;
const $$List_take = $List_take;
const $$grounded = $grounded;
const $$participants = $participants;
const $$Nat_is_ge = $Nat_is_ge;export default {
  "reports": run_lib((a0,a1) => run_loop($reports(nat_in(a0),nat_in(a1))), 2),
  "visible": run_lib((a0,a1,a2) => run_loop($visible(nat_in(a0),nat_in(a1),a2)), 3),
  "names": run_lib((a0,a1) => run_loop($names(a0,a1)), 2),
  "theme": run_lib((a0,a1) => run_loop($theme(a0,a1)), 2),
  "rotated": run_lib((a0,a1,a2) => run_loop($rotated(a0,a1,a2)), 3),
  "stance": run_lib((a0,a1,a2,a3) => run_loop($stance(a0,a1,a2,a3)), 4),
  "agreement": run_lib((a0) => run_loop($agreement(a0)), 1),
  "observed": run_lib((a0) => run_loop($observed(a0)), 1),
  "distance": run_lib((a0,a1) => run_loop($distance(nat_in(a0),nat_in(a1))), 2),
  "gap": run_lib((a0,a1) => run_loop($gap(a0,a1)), 2),
  "points": run_lib(() => run_loop($points()), 0),
  "wide": run_lib((a0) => run_loop($wide(a0)), 1),
  "divides": run_lib((a0,a1,a2) => run_loop($divides(a0,nat_in(a1),a2)), 3),
  "side": run_lib((a0,a1,a2,a3) => run_loop($side(nat_in(a0),nat_in(a1),a2,a3)), 4),
  "distinguishes": run_lib((a0,a1,a2) => run_loop($distinguishes(nat_in(a0),a1,a2)), 3),
  "retain": run_lib((a0,a1,a2,a3) => run_loop($retain(a0,a1,a2,a3)), 4),
  "multiple": run_lib((a0) => run_loop($multiple(nat_in(a0))), 1),
  "enough": run_lib((a0,a1) => run_loop($enough(nat_in(a0),nat_in(a1))), 2),
  "supports": run_lib((a0,a1,a2) => run_loop($supports(a0,a1,nat_in(a2))), 3),
  "consensus": run_lib((a0,a1,a2) => run_loop($consensus(a0,a1,nat_in(a2))), 3),
  "lower": run_lib((a0,a1) => run_loop($lower(a0,a1)), 2),
  "lesser": run_lib((a0,a1) => run_loop($lesser(a0,a1)), 2),
  "include": run_lib((a0,a1) => run_loop($include(a0,a1)), 2),
  "spread": run_lib((a0,a1) => run_loop($spread(a0,a1)), 2),
  "across": run_lib((a0) => run_loop($across(a0)), 1),
  "candidate": run_lib((a0,a1) => run_loop($candidate(a0,a1)), 2),
  "missing": run_lib((a0,a1) => run_loop($missing(a0,a1)), 2),
  "strength": run_lib((a0,a1,a2,a3) => run_loop($strength(a0,a1,a2,a3)), 4),
  "digits": run_lib((a0) => run_loop($digits(nat_in(a0))), 1),
  "scale": run_lib((a0,a1,a2) => run_loop($scale(a0,nat_in(a1),nat_in(a2))), 3),
  "plus": run_lib((a0,a1,a2) => run_loop($plus(a0,a1,nat_in(a2))), 3),
  "times": run_lib((a0,a1) => run_loop($times(a0,a1)), 2),
  "higher": run_lib((a0,a1,a2) => run_loop($higher(a0,a1,a2)), 3),
  "fraction": run_lib((a0) => run_loop($fraction(a0)), 1),
  "combine": run_lib((a0,a1) => run_loop($combine(a0,a1)), 2),
  "exceeds": run_lib((a0,a1,a2) => run_loop($exceeds(a0,a1,nat_in(a2))), 3),
  "citations": run_lib(() => run_loop($citations()), 0),
  "total": run_lib((a0) => run_loop($total(a0)), 1),
  "matches": run_lib((a0,a1) => run_loop($matches(a0,a1)), 2),
  "count": run_lib((a0,a1) => run_loop($count(a0,a1)), 2),
  "prefer": run_lib((a0,a1,a2,a3) => run_loop($prefer(a0,a1,a2,a3)), 4),
  "better": run_lib((a0,a1) => run_loop($better(a0,a1)), 2),
  "ahead_within": run_lib((a0,a1,a2,a3) => run_loop($ahead_within(a0,a1,a2,nat_in(a3))), 4),
  "first": run_lib((a0,a1,a2) => run_loop($first(a0,a1,a2)), 3),
  "insert": run_lib((a0,a1,a2) => run_loop($insert(a0,a1,a2)), 3),
  "rank": run_lib((a0) => run_loop($rank(a0)), 1),
  "consider": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($consider(a0,nat_in(a1),a2,a3,nat_in(a4),a5)), 6),
  "prompt_first": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($prompt_first(a0,a1,a2,a3,nat_in(a4),nat_in(a5),a6)), 7),
  "grounded": run_lib((a0,a1) => run_loop($grounded(a0,a1)), 2),
  "fabricated": run_lib((a0,a1) => run_loop($fabricated(nat_in(a0),a1)), 2),
  "participants": run_lib(() => run_loop($participants()), 0),
  "sufficient": run_lib((a0,a1,a2) => run_loop($sufficient(nat_in(a0),nat_in(a1),nat_in(a2))), 3),
  "chinese": run_lib((a0) => run_loop($chinese(nat_in(a0))), 1),
  "limits": run_lib(() => run_loop($limits()), 0),
  "topics": run_lib((a0) => run_loop($topics(nat_in(a0))), 1),
  "valid_count": run_lib((a0,a1,a2) => run_loop($valid_count(nat_in(a0),nat_in(a1),a2)), 3),
  "inline_sid": run_lib((a0,a1) => run_loop($inline_sid(a0,a1)), 2),
};
