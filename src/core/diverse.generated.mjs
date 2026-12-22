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

function $reaches(_x_0, _y_0, _s_0) {
  const _top_0 = _s_0["top"];
  const _bottom_0 = _s_0["bottom"];
  return $Nat_is_ge(nat_chk(_x_0 * _bottom_0), nat_chk(_top_0 * _y_0));
}

function $one(_k_0) {
  if (_k_0 == 0) {
    return 1;
  } else {
    return _k_0;
  }
}

function $deal(_k_0, _extra_0, _q_0) {
  if (_k_0 == 0) {
    return {$: "Nil"};
  } else {
    const _p_0 = (_k_0 - 1);
    if (_extra_0 == 0) {
      return {$: "Con", "head": _q_0, "tail": $$deal(_p_0, 0, _q_0)};
    } else {
      const _e_0 = (_extra_0 - 1);
      return {$: "Con", "head": nat_chk(_q_0 + 1), "tail": $$deal(_p_0, _e_0, _q_0)};
    }
  }
}

function $budgets(_n_0, _k_0) {
  if (_k_0 == 0) {
    return {$: "Nil"};
  } else {
    return $deal(_k_0, $$Nat_mod(_n_0, _k_0), $$Nat_div(_n_0, _k_0));
  }
}

function $floor(_n_0) {
  const _x_0 = $$Nat_div(nat_chk(_n_0 + 9), 10);
  const _x_1 = (_x_0 < 4 ? 0 : _x_0 - 4);
  return nat_chk((16 < _x_1 ? 16 : _x_1) + 4);
}

function $minority(_c_0) {
  const _agrees_0 = _c_0["agrees"];
  const _disagrees_0 = _c_0["disagrees"];
  return (_agrees_0 < _disagrees_0 ? _agrees_0 : _disagrees_0);
}

function $seen(_c_0) {
  const _seen_0 = _c_0["seen"];
  return _seen_0;
}

function $contested(_r_0, _c_0) {
  const _crowd_0 = _r_0["crowd"];
  const _share_0 = _r_0["share"];
  const _col_0 = _c_0["col"];
  const _sid_0 = _c_0["sid"];
  const _allowed_0 = _c_0["allowed"];
  const _agrees_0 = _c_0["agrees"];
  const _disagrees_0 = _c_0["disagrees"];
  const _n_0 = _c_0["seen"];
  return $Bool_and($$reaches($$minority({$: "Column", "col": _col_0, "sid": _sid_0, "allowed": _allowed_0, "agrees": _agrees_0, "disagrees": _disagrees_0, "seen": _n_0}), _n_0, _share_0), $$Bool_and(_allowed_0, $$Nat_is_ge(_n_0, $$floor(_crowd_0))));
}

function $most(_r_0) {
  const _most_0 = _r_0["most"];
  return $one(_most_0);
}

function $least(_r_0) {
  const _least_0 = _r_0["least"];
  return $one(_least_0);
}

function $then(_c_0, _d_0) {
  if (_c_0.$ === "EQ") {
    return _d_0;
  } else {
    return _c_0;
  }
}

function $rate(_x_0, _y_0) {
  const _x_1 = $$minority(_y_0);
  const _x_2 = $$seen(_x_0);
  const _x_3 = $$minority(_x_0);
  const _x_4 = $$seen(_y_0);
  const _x_5 = nat_chk(_x_1 * _x_2);
  const _x_6 = nat_chk(_x_3 * _x_4);
  return cmp_new(_x_5, _x_6);
}

function $ahead(_x_0, _y_0) {
  const _c1_0 = _x_0["col"];
  const _s1_0 = _x_0["sid"];
  const _o1_0 = _x_0["allowed"];
  const _a1_0 = _x_0["agrees"];
  const _d1_0 = _x_0["disagrees"];
  const _n1_0 = _x_0["seen"];
  const _c2_0 = _y_0["col"];
  const _s2_0 = _y_0["sid"];
  const _o2_0 = _y_0["allowed"];
  const _a2_0 = _y_0["agrees"];
  const _d2_0 = _y_0["disagrees"];
  const _n2_0 = _y_0["seen"];
  return $Cmp_is_lt($$then($$rate({$: "Column", "col": _c1_0, "sid": _s1_0, "allowed": _o1_0, "agrees": _a1_0, "disagrees": _d1_0, "seen": _n1_0}, {$: "Column", "col": _c2_0, "sid": _s2_0, "allowed": _o2_0, "agrees": _a2_0, "disagrees": _d2_0, "seen": _n2_0}), $$then(cmp_new(_n2_0, _n1_0), cmp_new(_s1_0, _s2_0))));
}

function $place(_first_0, _x_0, _y_0, _rest_0, _later_0) {
  if (_first_0) {
    return {$: "Con", "head": _x_0, "tail": {$: "Con", "head": _y_0, "tail": _rest_0}};
  } else {
    return {$: "Con", "head": _y_0, "tail": _later_0};
  }
}

function $insert(_ys_0, _x_0) {
  if (_ys_0.$ === "Nil") {
    return {$: "Con", "head": _x_0, "tail": {$: "Nil"}};
  } else {
    const _y_0 = _ys_0["head"];
    const _rest_0 = _ys_0["tail"];
    return $place($$ahead(_x_0, _y_0), _x_0, _y_0, _rest_0, $$insert(_rest_0, _x_0));
  }
}

function $first(_n_0, _xs_0) {
  if (_n_0 == 0) {
    return {$: "Nil"};
  } else {
    const _p_0 = (_n_0 - 1);
    if (_xs_0.$ === "Nil") {
      return {$: "Nil"};
    } else {
      const _x_0 = _xs_0["head"];
      const _rest_0 = _xs_0["tail"];
      return {$: "Con", "head": _x_0, "tail": $$first(_p_0, _rest_0)};
    }
  }
}

function $keep(_ok_0, _r_0, _c_0, _best_0) {
  if (!_ok_0) {
    return _best_0;
  } else {
    return $first($$most(_r_0), $$insert(_best_0, _c_0));
  }
}

function $scan($0, $1, $2) {
  for (;;) {
    {
      const _cols_0 = $0;
      const _r_0 = $1;
      const _best_0 = $2;
      if (_cols_0.$ === "Nil") {
        return _best_0;
      } else {
        const _c_0 = _cols_0["head"];
        const _rest_0 = _cols_0["tail"];
        $0 = _rest_0;
        $1 = _r_0;
        $2 = $$keep($$contested(_r_0, _c_0), _r_0, _c_0, _best_0);
        continue;
      }
    }
  }
}

function $support(_s_0) {
  const _t_0 = _s_0["of"];
  const _agrees_0 = _t_0["agrees"];
  const _disagrees_0 = _t_0["disagrees"];
  const _t_1 = _s_0["agree"];
  if (_t_1) {
    return _agrees_0;
  } else {
    return _disagrees_0;
  }
}

function $admit(_ok_0, _s_0, _rest_0) {
  if (_ok_0) {
    return {$: "Con", "head": _s_0, "tail": _rest_0};
  } else {
    return _rest_0;
  }
}

function $side(_s_0, _least_0, _rest_0) {
  return $admit($$Nat_is_ge($$support(_s_0), _least_0), _s_0, _rest_0);
}

function $sides(_cs_0, _least_0) {
  if (_cs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _c_0 = _cs_0["head"];
    const _rest_0 = _cs_0["tail"];
    return $side({$: "Stance", "of": _c_0, "agree": true}, _least_0, $$side({$: "Stance", "of": _c_0, "agree": false}, _least_0, $$sides(_rest_0, _least_0)));
  }
}

function $crowd(_r_0) {
  const _crowd_0 = _r_0["crowd"];
  return _crowd_0;
}

function $quorum(_n_0) {
  return $Nat_is_ge(_n_0, 4);
}

function $listed(_ok_0, _r_0, _cols_0) {
  if (!_ok_0) {
    return {$: "Nil"};
  } else {
    return $sides($$scan(_cols_0, _r_0, {$: "Nil"}), $$least(_r_0));
  }
}

function $shortlist(_r_0, _cols_0) {
  return $listed($$quorum($$crowd(_r_0)), _r_0, _cols_0);
}

function $both($0, $1, $2) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _ys_0 = $1;
      const _acc_0 = $2;
      if (_xs_0.$ === "Con") {
        const _x_0 = _xs_0["head"];
        const _xr_0 = _xs_0["tail"];
        if (_ys_0.$ === "Con") {
          const _y_0 = _ys_0["head"];
          const _yr_0 = _ys_0["tail"];
          const _x_1 = $$U32_popcount(((_x_0 & _y_0) >>> 0));
          $0 = _xr_0;
          $1 = _yr_0;
          $2 = nat_chk(_acc_0 + _x_1);
          continue;
        } else {
          return _acc_0;
        }
      } else {
        return _acc_0;
      }
    }
  }
}

function $fresh($0, $1, $2) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _done_0 = $1;
      const _acc_0 = $2;
      if (_xs_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _x_0 = _xs_0["head"];
        const _xr_0 = _xs_0["tail"];
        if (_done_0.$ === "Nil") {
          const _x_1 = $$U32_popcount(_x_0);
          $0 = _xr_0;
          $1 = {$: "Nil"};
          $2 = nat_chk(_acc_0 + _x_1);
          continue;
        } else {
          const _d_0 = _done_0["head"];
          const _dr_0 = _done_0["tail"];
          const _x_2 = (~_d_0 >>> 0);
          const _x_3 = $$U32_popcount(((_x_0 & _x_2) >>> 0));
          $0 = _xr_0;
          $1 = _dr_0;
          $2 = nat_chk(_acc_0 + _x_3);
          continue;
        }
      }
    }
  }
}

function $join($0, $1, $2) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _ys_0 = $1;
      const _acc_0 = $2;
      if (_xs_0.$ === "Nil") {
        return $List_reverse_go(_acc_0, _ys_0);
      } else {
        const _x_0 = _xs_0["head"];
        const _xr_0 = _xs_0["tail"];
        if (_ys_0.$ === "Nil") {
          return $List_reverse_go(_acc_0, {$: "Con", "head": _x_0, "tail": _xr_0});
        } else {
          const _y_0 = _ys_0["head"];
          const _yr_0 = _ys_0["tail"];
          $0 = _xr_0;
          $1 = _yr_0;
          $2 = {$: "Con", "head": ((_x_0 | _y_0) >>> 0), "tail": _acc_0};
          continue;
        }
      }
    }
  }
}

function $low($0, $1, $2) {
  for (;;) {
    {
      const _k_0 = $0;
      const _x_0 = $1;
      const _acc_0 = $2;
      if (_k_0 == 0) {
        return _acc_0;
      } else {
        const _p_0 = (_k_0 - 1);
        const _x_1 = (~_x_0 >>> 0);
        const _x_2 = ((_x_1 + 1) >>> 0);
        const _bit_0 = ((_x_0 & _x_2) >>> 0);
        $0 = _p_0;
        $1 = ((_x_0 ^ _bit_0) >>> 0);
        $2 = ((_acc_0 | _bit_0) >>> 0);
        continue;
      }
    }
  }
}

function $spend($0, $1, $2, $3) {
  for (;;) {
    {
      const _left_0 = $0;
      const _bits_0 = $1;
      const _r_0 = $2;
      const _acc_0 = $3;
      if (_left_0.$ === "Nil") {
        return $List_reverse_go(_acc_0, {$: "Nil"});
      } else {
        const _v_0 = _left_0["head"];
        const _vr_0 = _left_0["tail"];
        if (_bits_0.$ === "Nil") {
          return $List_reverse_go(_acc_0, {$: "Con", "head": _v_0, "tail": _vr_0});
        } else {
          const _b_0 = _bits_0["head"];
          const _br_0 = _bits_0["tail"];
          const _hit_0 = ((_v_0 & _b_0) >>> 0);
          const _x_0 = $$U32_popcount(_hit_0);
          const _take_0 = (_r_0 < _x_0 ? _r_0 : _x_0);
          const _x_1 = $$low(_take_0, _hit_0, 0);
          $0 = _vr_0;
          $1 = _br_0;
          $2 = (_r_0 < _take_0 ? 0 : _r_0 - _take_0);
          $3 = {$: "Con", "head": ((_v_0 ^ _x_1) >>> 0), "tail": _acc_0};
          continue;
        }
      }
    }
  }
}

function $ones($0, $1) {
  for (;;) {
    {
      const _k_0 = $0;
      const _acc_0 = $1;
      if (_k_0 == 0) {
        return _acc_0;
      } else {
        const _p_0 = (_k_0 - 1);
        $0 = _p_0;
        $1 = {$: "Con", "head": 4294967295, "tail": _acc_0};
        continue;
      }
    }
  }
}

function $last_word(_extra_0) {
  if (_extra_0 == 0) {
    return {$: "Nil"};
  } else {
    const _p_0 = (_extra_0 - 1);
    const _x_0 = (31 < _p_0 ? 0 : 31 - _p_0);
    return {$: "Con", "head": (_x_0 >= 32 ? 0 : (4294967295 >>> _x_0) >>> 0), "tail": {$: "Nil"}};
  }
}

function $full(_n_0) {
  return $ones($$Nat_div(_n_0, 32), $$last_word($$Nat_mod(_n_0, 32)));
}

function $id(_c_0) {
  const _id_0 = _c_0["id"];
  return _id_0;
}

function $stance(_c_0) {
  const _stance_0 = _c_0["stance"];
  return _stance_0;
}

function $bits(_c_0) {
  const _bits_0 = _c_0["bits"];
  return _bits_0;
}

function $near(_c_0) {
  const _near_0 = _c_0["near"];
  return _near_0;
}

function $barred(_c_0) {
  const _barred_0 = _c_0["barred"];
  return _barred_0;
}

function $statement(_s_0) {
  const _t_0 = _s_0["of"];
  const _sid_0 = _t_0["sid"];
  return _sid_0;
}

function $number(_es_0, _i_0) {
  if (_es_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _es_0["head"];
    const _s_0 = _t_0["stance"];
    const _bits_0 = _t_0["bits"];
    const _rest_0 = _es_0["tail"];
    return {$: "Con", "head": {$: "Cand", "id": _i_0, "stance": _s_0, "bits": _bits_0, "near": {$: "Nil"}, "barred": false}, "tail": $$number(_rest_0, nat_chk(_i_0 + 1))};
  }
}

function $close(_inter_0, _sa_0, _sb_0, _share_0) {
  const _x_0 = nat_chk(_sa_0 + _sb_0);
  return $reaches(_inter_0, (_x_0 < _inter_0 ? 0 : _x_0 - _inter_0), _share_0);
}

function $same(_alike_0, _a_0, _b_0, _share_0) {
  if (_alike_0) {
    return true;
  } else {
    return $close($$both($$bits(_a_0), $$bits(_b_0), 0), $$support($$stance(_a_0)), $$support($$stance(_b_0)), _share_0);
  }
}

function $overlap(_a_0, _b_0, _share_0) {
  return $same($$Nat_is_eq($$statement($$stance(_a_0)), $$statement($$stance(_b_0))), _a_0, _b_0, _share_0);
}

function $tie(_hit_0, _i_0, _acc_0) {
  if (_hit_0) {
    return {$: "Con", "head": _i_0, "tail": _acc_0};
  } else {
    return _acc_0;
  }
}

function $peer(_self_0, _c_0, _o_0, _share_0, _acc_0) {
  if (_self_0) {
    return _acc_0;
  } else {
    return $tie($$overlap(_c_0, _o_0, _share_0), $$id(_o_0), _acc_0);
  }
}

function $peers($0, $1, $2, $3) {
  for (;;) {
    {
      const _others_0 = $0;
      const _c_0 = $1;
      const _share_0 = $2;
      const _acc_0 = $3;
      if (_others_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _o_0 = _others_0["head"];
        const _rest_0 = _others_0["tail"];
        $0 = _rest_0;
        $1 = _c_0;
        $2 = _share_0;
        $3 = $$peer($$Nat_is_eq($$id(_o_0), $$id(_c_0)), _c_0, _o_0, _share_0, _acc_0);
        continue;
      }
    }
  }
}

function $linked(_c_0, _near_0) {
  const _id_0 = _c_0["id"];
  const _stance_0 = _c_0["stance"];
  const _bits_0 = _c_0["bits"];
  const _barred_0 = _c_0["barred"];
  return {$: "Cand", "id": _id_0, "stance": _stance_0, "bits": _bits_0, "near": _near_0, "barred": _barred_0};
}

function $wire(_cs_0, _all_0, _share_0) {
  if (_cs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _c_0 = _cs_0["head"];
    const _rest_0 = _cs_0["tail"];
    return {$: "Con", "head": $$linked(_c_0, $$peers(_all_0, _c_0, _share_0, {$: "Nil"})), "tail": $$wire(_rest_0, _all_0, _share_0)};
  }
}

function $member(_xs_0, _i_0) {
  if (_xs_0.$ === "Nil") {
    return false;
  } else {
    const _x_0 = _xs_0["head"];
    const _rest_0 = _xs_0["tail"];
    const _x_1 = $$Nat_is_eq(_x_0, _i_0);
    const _x_2 = $$member(_rest_0, _i_0);
    return (_x_1 || _x_2);
  }
}

function $shut(_hit_0, _c_0) {
  if (_hit_0) {
    const _id_0 = _c_0["id"];
    const _stance_0 = _c_0["stance"];
    const _bits_0 = _c_0["bits"];
    const _near_0 = _c_0["near"];
    return {$: "Cand", "id": _id_0, "stance": _stance_0, "bits": _bits_0, "near": _near_0, "barred": true};
  } else {
    return _c_0;
  }
}

function $mark(_pool_0, _ids_0) {
  if (_pool_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _c_0 = _pool_0["head"];
    const _rest_0 = _pool_0["tail"];
    return {$: "Con", "head": $$shut($$member(_ids_0, $$id(_c_0)), _c_0), "tail": $$mark(_rest_0, _ids_0)};
  }
}

function $behind(_c_0, _deeper_0) {
  if (_deeper_0.$ === "None") {
    return {$: "None"};
  } else {
    const _t_0 = _deeper_0["value"];
    const _x_0 = _t_0["cand"];
    const _others_0 = _t_0["others"];
    return {$: "Some", "value": {$: "Pulled", "cand": _x_0, "others": {$: "Con", "head": _c_0, "tail": _others_0}}};
  }
}

function $found(_hit_0, _c_0, _rest_0, _deeper_0) {
  if (_hit_0) {
    return {$: "Some", "value": {$: "Pulled", "cand": _c_0, "others": _rest_0}};
  } else {
    return $behind(_c_0, _deeper_0);
  }
}

function $pull(_pool_0, _i_0) {
  if (_pool_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _c_0 = _pool_0["head"];
    const _rest_0 = _pool_0["tail"];
    return $found($$Nat_is_eq(_i_0, $$id(_c_0)), _c_0, _rest_0, $$pull(_rest_0, _i_0));
  }
}

function $cand(_x_0) {
  const _cand_0 = _x_0["cand"];
  return _cand_0;
}

function $score(_x_0) {
  const _score_0 = _x_0["score"];
  return _score_0;
}

function $rate_left(_pool_0, _left_0) {
  if (_pool_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _c_0 = _pool_0["head"];
    const _rest_0 = _pool_0["tail"];
    return {$: "Con", "head": {$: "Rated", "cand": _c_0, "score": $$both($$bits(_c_0), _left_0, 0)}, "tail": $$rate_left(_rest_0, _left_0)};
  }
}

function $tag(_ok_0, _c_0, _done_0, _rest_0) {
  if (_ok_0) {
    return {$: "Con", "head": {$: "Rated", "cand": _c_0, "score": $$fresh($$bits(_c_0), _done_0, 0)}, "tail": _rest_0};
  } else {
    return _rest_0;
  }
}

function $rate_new(_pool_0, _done_0, _least_0) {
  if (_pool_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _c_0 = _pool_0["head"];
    const _rest_0 = _pool_0["tail"];
    return $tag($$Nat_is_ge($$support($$stance(_c_0)), _least_0), _c_0, _done_0, $$rate_new(_rest_0, _done_0, _least_0));
  }
}

function $poles(_a_0, _b_0) {
  if (_a_0) {
    if (!_b_0) {
      return {$: "LT"};
    } else {
      return {$: "EQ"};
    }
  } else {
    if (_b_0) {
      return {$: "GT"};
    } else {
      return {$: "EQ"};
    }
  }
}

function $order(_a_0, _b_0) {
  const _ca_0 = _a_0["of"];
  const _sa_0 = _a_0["agree"];
  const _cb_0 = _b_0["of"];
  const _sb_0 = _b_0["agree"];
  const _x_0 = $$support({$: "Stance", "of": _cb_0, "agree": _sb_0});
  const _x_1 = $$support({$: "Stance", "of": _ca_0, "agree": _sa_0});
  const _x_2 = $$statement({$: "Stance", "of": _ca_0, "agree": _sa_0});
  const _x_3 = $$statement({$: "Stance", "of": _cb_0, "agree": _sb_0});
  return $then($$rate(_ca_0, _cb_0), $$then(cmp_new(_x_0, _x_1), $$then(cmp_new(_x_2, _x_3), $$poles(_sa_0, _sb_0))));
}

function $ties(_x_0) {
  return $List_length($$near($$cand(_x_0)));
}

function $beats(_how_0, _x_0, _y_0) {
  if (_how_0.$ === "First") {
    const _x_1 = $$score(_y_0);
    const _x_2 = $$score(_x_0);
    const _x_3 = $$ties(_x_0);
    const _x_4 = $$ties(_y_0);
    return $Cmp_is_lt($$then(cmp_new(_x_1, _x_2), $$then(cmp_new(_x_3, _x_4), $$order($$stance($$cand(_x_0)), $$stance($$cand(_y_0))))));
  } else if (_how_0.$ === "Second") {
    const _x_5 = $$score(_y_0);
    const _x_6 = $$score(_x_0);
    const _x_7 = $$ties(_x_0);
    const _x_8 = $$ties(_y_0);
    return $Cmp_is_lt($$then(cmp_new(_x_5, _x_6), $$then($$order($$stance($$cand(_x_0)), $$stance($$cand(_y_0))), cmp_new(_x_7, _x_8))));
  } else {
    return $Nat_is_gt($$score(_x_0), $$score(_y_0));
  }
}

function $winner(_won_0, _x_0, _y_0) {
  if (_won_0) {
    return {$: "Some", "value": _x_0};
  } else {
    return {$: "Some", "value": _y_0};
  }
}

function $challenge(_how_0, _x_0, _best_0) {
  if (_best_0.$ === "None") {
    return {$: "Some", "value": _x_0};
  } else {
    const _y_0 = _best_0["value"];
    return $winner($$beats(_how_0, _x_0, _y_0), _x_0, _y_0);
  }
}

function $rise(_enough_0, _free_0, _how_0, _x_0, _best_0) {
  if (_enough_0) {
    if (_free_0) {
      return $challenge(_how_0, _x_0, _best_0);
    } else {
      return _best_0;
    }
  } else {
    return _best_0;
  }
}

function $free(_strict_0, _x_0) {
  if (!_strict_0) {
    return true;
  } else {
    return $Bool_not($$barred($$cand(_x_0)));
  }
}

function $lead($0, $1, $2, $3, $4) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _how_0 = $1;
      const _need_0 = $2;
      const _strict_0 = $3;
      const _best_0 = $4;
      if (_xs_0.$ === "Nil") {
        return _best_0;
      } else {
        const _x_0 = _xs_0["head"];
        const _rest_0 = _xs_0["tail"];
        $0 = _rest_0;
        $1 = _how_0;
        $2 = _need_0;
        $3 = _strict_0;
        $4 = $$rise($$Nat_is_ge($$score(_x_0), _need_0), $$free(_strict_0, _x_0), _how_0, _x_0, _best_0);
        continue;
      }
    }
  }
}

function $prefer(_strict_0, _xs_0, _how_0, _need_0) {
  if (_strict_0.$ === "Some") {
    const _x_0 = _strict_0["value"];
    return {$: "Some", "value": _x_0};
  } else {
    return $lead(_xs_0, _how_0, _need_0, false, {$: "None"});
  }
}

function $stage(_how_0, _need_0, _xs_0) {
  return $prefer($$lead(_xs_0, _how_0, _need_0, true, {$: "None"}), _xs_0, _how_0, _need_0);
}

function $worth(_got_0) {
  if (_got_0.$ === "None") {
    return {$: "None"};
  } else {
    const _t_0 = _got_0["value"];
    const _c_0 = _t_0["cand"];
    const _t_1 = _t_0["score"];
    if (_t_1 == 0) {
      return {$: "None"};
    } else {
      return {$: "Some", "value": {$: "Rated", "cand": _c_0, "score": _t_1}};
    }
  }
}

function $fringe(_n_0) {
  const _x_0 = $$Nat_div(nat_chk(_n_0 + 99), 100);
  return nat_chk((_x_0 < 3 ? 0 : _x_0 - 3) + 3);
}

function $people(_st_0) {
  const _people_0 = _st_0["people"];
  return _people_0;
}

function $pool(_st_0) {
  const _pool_0 = _st_0["pool"];
  return _pool_0;
}

function $total(_st_0) {
  const _total_0 = _st_0["total"];
  return _total_0;
}

function $seat(_got_0, _r_0, _left_0) {
  if (_got_0.$ === "None") {
    return {$: "Sim", "ok": false, "pool": {$: "Nil"}, "left": {$: "Nil"}};
  } else {
    const _t_0 = _got_0["value"];
    const _c_0 = _t_0["cand"];
    const _others_0 = _t_0["others"];
    return {$: "Sim", "ok": true, "pool": _others_0, "left": $$spend(_left_0, $$bits(_c_0), _r_0, {$: "Nil"})};
  }
}

function $fill(_got_0, _r_0, _pool_0, _left_0) {
  if (_got_0.$ === "None") {
    return {$: "Sim", "ok": false, "pool": {$: "Nil"}, "left": {$: "Nil"}};
  } else {
    const _x_0 = _got_0["value"];
    return $seat($$pull(_pool_0, $$id($$cand(_x_0))), _r_0, _left_0);
  }
}

function $trial(_r_0, _s_0) {
  const _t_0 = _s_0["ok"];
  if (!_t_0) {
    return {$: "Sim", "ok": false, "pool": {$: "Nil"}, "left": {$: "Nil"}};
  } else {
    const _pool_1 = _s_0["pool"];
    const _left_1 = _s_0["left"];
    return $fill($$lead($$rate_left(_pool_1, _left_1), {$: "Trial"}, _r_0, true, {$: "None"}), _r_0, _pool_1, _left_1);
  }
}

function $feasible($0, $1) {
  for (;;) {
    {
      const _needs_0 = $0;
      const _s_0 = $1;
      if (_needs_0.$ === "Nil") {
        const _ok_0 = _s_0["ok"];
        return _ok_0;
      } else {
        const _r_0 = _needs_0["head"];
        const _rest_0 = _needs_0["tail"];
        $0 = _rest_0;
        $1 = $$trial(_r_0, _s_0);
        continue;
      }
    }
  }
}

function $either(_ok_0, _yes_0, _no_0) {
  if (_ok_0) {
    return _yes_0;
  } else {
    return _no_0;
  }
}

function $bar(_ids_0, _later_0, _pool_0, _left_0) {
  if (_ids_0.$ === "Nil") {
    return _pool_0;
  } else {
    const _i_0 = _ids_0["head"];
    const _rest_0 = _ids_0["tail"];
    const _barred_0 = $$mark(_pool_0, {$: "Con", "head": _i_0, "tail": _rest_0});
    return $either($$feasible(_later_0, {$: "Sim", "ok": true, "pool": _barred_0, "left": _left_0}), _barred_0, _pool_0);
  }
}

function $rescue(_got_0, _st_0) {
  if (_got_0.$ === "Some") {
    const _x_0 = _got_0["value"];
    return {$: "Some", "value": _x_0};
  } else {
    const _crowd_0 = _st_0["people"];
    const _pool_0 = _st_0["pool"];
    const _done_0 = _st_0["done"];
    return $worth($$stage({$: "Second"}, 0, $$rate_new(_pool_0, _done_0, $$fringe(_crowd_0))));
  }
}

function $choice(_r_0, _st_0) {
  const _crowd_0 = _st_0["people"];
  const _pool_0 = _st_0["pool"];
  const _left_0 = _st_0["left"];
  const _done_0 = _st_0["done"];
  const _total_0 = _st_0["total"];
  const _live_0 = _st_0["live"];
  return $rescue($$stage({$: "First"}, _r_0, $$rate_left(_pool_0, _left_0)), {$: "State", "people": _crowd_0, "pool": _pool_0, "left": _left_0, "done": _done_0, "total": _total_0, "live": _live_0});
}

function $halt(_st_0) {
  const _crowd_0 = _st_0["people"];
  const _pool_0 = _st_0["pool"];
  const _left_0 = _st_0["left"];
  const _done_0 = _st_0["done"];
  const _total_0 = _st_0["total"];
  return {$: "Turn", "pick": {$: "None"}, "next": {$: "State", "people": _crowd_0, "pool": _pool_0, "left": _left_0, "done": _done_0, "total": _total_0, "live": false}};
}

function $advance(_c_0, _others_0, _slot_0, _st_0) {
  const _need_0 = _slot_0["need"];
  const _later_0 = _slot_0["later"];
  const _crowd_0 = _st_0["people"];
  const _left_0 = _st_0["left"];
  const _done_0 = _st_0["done"];
  const _total_0 = _st_0["total"];
  const _x_0 = $$fresh($$bits(_c_0), _done_0, 0);
  const _x_1 = (_crowd_0 < _total_0 ? 0 : _crowd_0 - _total_0);
  const _gain_0 = (_x_0 < _x_1 ? _x_0 : _x_1);
  const _rest_0 = $$spend(_left_0, $$bits(_c_0), _need_0, {$: "Nil"});
  return {$: "Turn", "pick": {$: "Some", "value": {$: "Pick", "cand": _c_0, "fresh": _gain_0}}, "next": {$: "State", "people": _crowd_0, "pool": $$bar($$near(_c_0), _later_0, _others_0, _rest_0), "left": _rest_0, "done": $$join(_done_0, $$bits(_c_0), {$: "Nil"}), "total": nat_chk(_total_0 + _gain_0), "live": true}};
}

function $take(_got_0, _slot_0, _st_0) {
  if (_got_0.$ === "None") {
    return $halt(_st_0);
  } else {
    const _t_0 = _got_0["value"];
    const _c_0 = _t_0["cand"];
    const _others_0 = _t_0["others"];
    return $advance(_c_0, _others_0, _slot_0, _st_0);
  }
}

function $settle(_got_0, _slot_0, _st_0) {
  if (_got_0.$ === "None") {
    return $halt(_st_0);
  } else {
    const _x_0 = _got_0["value"];
    const _crowd_0 = _st_0["people"];
    const _pool_0 = _st_0["pool"];
    const _left_0 = _st_0["left"];
    const _done_0 = _st_0["done"];
    const _total_0 = _st_0["total"];
    const _live_0 = _st_0["live"];
    return $take($$pull(_pool_0, $$id($$cand(_x_0))), _slot_0, {$: "State", "people": _crowd_0, "pool": _pool_0, "left": _left_0, "done": _done_0, "total": _total_0, "live": _live_0});
  }
}

function $need(_slot_0) {
  const _need_0 = _slot_0["need"];
  return _need_0;
}

function $live(_st_0) {
  const _live_0 = _st_0["live"];
  return _live_0;
}

function $go(_on_0, _slot_0, _st_0) {
  if (!_on_0) {
    return $halt(_st_0);
  } else {
    return $settle($$choice($$need(_slot_0), _st_0), _slot_0, _st_0);
  }
}

function $turn(_slot_0, _st_0) {
  return $go($$live(_st_0), _slot_0, _st_0);
}

function $pick(_t_0) {
  const _pick_0 = _t_0["pick"];
  return _pick_0;
}

function $next(_t_0) {
  const _next_0 = _t_0["next"];
  return _next_0;
}

function $put(_got_0, _rest_0) {
  if (_got_0.$ === "None") {
    return _rest_0;
  } else {
    const _p_0 = _got_0["value"];
    return {$: "Con", "head": _p_0, "tail": _rest_0};
  }
}

function $run(_budgets_0, _st_0) {
  if (_budgets_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _r_0 = _budgets_0["head"];
    const _rest_0 = _budgets_0["tail"];
    const _t_0 = $$turn({$: "Slot", "need": _r_0, "later": _rest_0}, _st_0);
    return $put($$pick(_t_0), $$run(_rest_0, $$next(_t_0)));
  }
}

function $gained(_p_0) {
  const _fresh_0 = _p_0["fresh"];
  return _fresh_0;
}

function $chosen(_p_0) {
  const _cand_0 = _p_0["cand"];
  return _cand_0;
}

function $covered(_ps_0) {
  if (_ps_0.$ === "Nil") {
    return 0;
  } else {
    const _p_0 = _ps_0["head"];
    const _rest_0 = _ps_0["tail"];
    const _x_0 = $$gained(_p_0);
    const _x_1 = $$covered(_rest_0);
    return nat_chk(_x_0 + _x_1);
  }
}

function $picks(_o_0) {
  const _picks_0 = _o_0["picks"];
  return _picks_0;
}

function $hit(_same_0) {
  if (_same_0) {
    return 1;
  } else {
    return 0;
  }
}

function $ids(_cs_0) {
  if (_cs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _c_0 = _cs_0["head"];
    const _rest_0 = _cs_0["tail"];
    return {$: "Con", "head": $$id(_c_0), "tail": $$ids(_rest_0)};
  }
}

function $gap(_a_0, _b_0) {
  const _inter_0 = $$both($$bits(_a_0), $$bits(_b_0), 0);
  const _x_0 = $$support($$stance(_a_0));
  const _x_1 = $$support($$stance(_b_0));
  const _x_2 = nat_chk(_x_0 + _x_1);
  return {$: "Gap", "inter": _inter_0, "union": (_x_2 < _inter_0 ? 0 : _x_2 - _inter_0)};
}

function $closer(_won_0, _g_0, _h_0) {
  if (_won_0) {
    return {$: "Some", "value": _g_0};
  } else {
    return {$: "Some", "value": _h_0};
  }
}

function $wider(_g_0, _h_0) {
  const _i_0 = _g_0["inter"];
  const _u_0 = _g_0["union"];
  const _j_0 = _h_0["inter"];
  const _v_0 = _h_0["union"];
  return $Nat_is_gt(nat_chk(_i_0 * _v_0), nat_chk(_j_0 * _u_0));
}

function $tighter(_g_0, _best_0) {
  if (_best_0.$ === "None") {
    return {$: "Some", "value": _g_0};
  } else {
    const _h_0 = _best_0["value"];
    return $closer($$wider(_g_0, _h_0), _g_0, _h_0);
  }
}

function $nearest($0, $1, $2) {
  for (;;) {
    {
      const _others_0 = $0;
      const _p_0 = $1;
      const _best_0 = $2;
      if (_others_0.$ === "Nil") {
        return _best_0;
      } else {
        const _o_0 = _others_0["head"];
        const _rest_0 = _others_0["tail"];
        $0 = _rest_0;
        $1 = _p_0;
        $2 = $$tighter($$gap($$chosen(_p_0), $$chosen(_o_0)), _best_0);
        continue;
      }
    }
  }
}

function $closest($0, $1) {
  for (;;) {
    {
      const _ps_0 = $0;
      const _best_0 = $1;
      if (_ps_0.$ === "Nil") {
        return _best_0;
      } else {
        const _p_0 = _ps_0["head"];
        const _rest_0 = _ps_0["tail"];
        $0 = _rest_0;
        $1 = $$nearest(_rest_0, _p_0, _best_0);
        continue;
      }
    }
  }
}

function $select(_n_0, _target_0, _share_0, _es_0) {
  const _pool_0 = $$number(_es_0, 0);
  const _wired_0 = $$wire(_pool_0, _pool_0, _share_0);
  const _x_0 = $$one(_target_0);
  const _x_1 = $$List_length(_wired_0);
  const _slots_0 = (_x_0 < _x_1 ? _x_0 : _x_1);
  const _picks_0 = $$run($$budgets(_n_0, _slots_0), {$: "State", "people": _n_0, "pool": _wired_0, "left": $$full(_n_0), "done": {$: "Nil"}, "total": 0, "live": true});
  return {$: "Outcome", "slots": _slots_0, "picks": _picks_0, "covered": $$covered(_picks_0), "closest": $$closest(_picks_0, {$: "None"})};
}

function $Nat_is_ge(_a_0, _b_0) {
  return $Cmp_is_ge(cmp_new(_a_0, _b_0));
}

function $Nat_mod(_a_0, _b_0) {
  return $Nat_mod_go(nat_divmod(_a_0, _b_0));
}

function $Nat_div(_a_0, _b_0) {
  return $Nat_div_go(nat_divmod(_a_0, _b_0));
}

function $Bool_and(_a_0, _b_0) {
  if (!_a_0) {
    return false;
  } else {
    return _b_0;
  }
}

function $Cmp_is_lt(_c_0) {
  if (_c_0.$ === "LT") {
    return true;
  } else {
    return false;
  }
}

function $U32_popcount(_n_0) {
  const _m_0 = _n_0;
  const _x_0 = (1 >= 32 ? 0 : (_m_0 >>> 1) >>> 0);
  const _x_1 = ((_x_0 & 1431655765) >>> 0);
  const _a_0 = ((_m_0 - _x_1) >>> 0);
  const _x_2 = (2 >= 32 ? 0 : (_a_0 >>> 2) >>> 0);
  const _x_3 = ((_a_0 & 858993459) >>> 0);
  const _x_4 = ((_x_2 & 858993459) >>> 0);
  const _b_0 = ((_x_3 + _x_4) >>> 0);
  const _x_5 = (4 >= 32 ? 0 : (_b_0 >>> 4) >>> 0);
  const _x_6 = ((_b_0 + _x_5) >>> 0);
  const _c_0 = ((_x_6 & 252645135) >>> 0);
  const _x_7 = (Math.imul(_c_0, 16843009) >>> 0);
  const _x_8 = (24 >= 32 ? 0 : (_x_7 >>> 24) >>> 0);
  return (_x_8 );
}

function $List_reverse_go($0, $1) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _acc_0 = $1;
      if (_xs_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _h_0 = _xs_0["head"];
        const _t_0 = _xs_0["tail"];
        $0 = _t_0;
        $1 = {$: "Con", "head": _h_0, "tail": _acc_0};
        continue;
      }
    }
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

function $Nat_is_gt(_a_0, _b_0) {
  return $Cmp_is_gt(cmp_new(_a_0, _b_0));
}

function $Bool_not(_b_0) {
  if (!_b_0) {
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

function $Nat_mod_go(_p_0) {
  const _r_0 = _p_0["snd"];
  return _r_0;
}

function $Nat_div_go(_p_0) {
  const _q_0 = _p_0["fst"];
  return _q_0;
}

function $Cmp_is_eq(_c_0) {
  if (_c_0.$ === "EQ") {
    return true;
  } else {
    return false;
  }
}

function $Cmp_is_gt(_c_0) {
  if (_c_0.$ === "GT") {
    return true;
  } else {
    return false;
  }
}

const $$deal = $deal;
const $$Nat_mod = $Nat_mod;
const $$Nat_div = $Nat_div;
const $$minority = $minority;
const $$reaches = $reaches;
const $$floor = $floor;
const $$Nat_is_ge = $Nat_is_ge;
const $$Bool_and = $Bool_and;
const $$seen = $seen;
const $$rate = $rate;
const $$then = $then;
const $$ahead = $ahead;
const $$insert = $insert;
const $$first = $first;
const $$most = $most;
const $$contested = $contested;
const $$keep = $keep;
const $$support = $support;
const $$sides = $sides;
const $$side = $side;
const $$scan = $scan;
const $$least = $least;
const $$crowd = $crowd;
const $$quorum = $quorum;
const $$U32_popcount = $U32_popcount;
const $$low = $low;
const $$last_word = $last_word;
const $$number = $number;
const $$bits = $bits;
const $$both = $both;
const $$stance = $stance;
const $$statement = $statement;
const $$Nat_is_eq = $Nat_is_eq;
const $$overlap = $overlap;
const $$id = $id;
const $$peer = $peer;
const $$peers = $peers;
const $$linked = $linked;
const $$wire = $wire;
const $$member = $member;
const $$shut = $shut;
const $$mark = $mark;
const $$pull = $pull;
const $$rate_left = $rate_left;
const $$fresh = $fresh;
const $$rate_new = $rate_new;
const $$poles = $poles;
const $$cand = $cand;
const $$near = $near;
const $$score = $score;
const $$ties = $ties;
const $$order = $order;
const $$beats = $beats;
const $$barred = $barred;
const $$free = $free;
const $$rise = $rise;
const $$lead = $lead;
const $$spend = $spend;
const $$trial = $trial;
const $$feasible = $feasible;
const $$fringe = $fringe;
const $$stage = $stage;
const $$bar = $bar;
const $$join = $join;
const $$need = $need;
const $$choice = $choice;
const $$live = $live;
const $$turn = $turn;
const $$pick = $pick;
const $$next = $next;
const $$run = $run;
const $$gained = $gained;
const $$covered = $covered;
const $$ids = $ids;
const $$wider = $wider;
const $$chosen = $chosen;
const $$gap = $gap;
const $$tighter = $tighter;
const $$nearest = $nearest;
const $$one = $one;
const $$List_length = $List_length;
const $$budgets = $budgets;
const $$full = $full;
const $$closest = $closest;export default {
  "reaches": run_lib((a0,a1,a2) => run_loop($reaches(nat_in(a0),nat_in(a1),a2)), 3),
  "one": run_lib((a0) => run_loop($one(nat_in(a0))), 1),
  "deal": run_lib((a0,a1,a2) => run_loop($deal(nat_in(a0),nat_in(a1),nat_in(a2))), 3),
  "budgets": run_lib((a0,a1) => run_loop($budgets(nat_in(a0),nat_in(a1))), 2),
  "floor": run_lib((a0) => run_loop($floor(nat_in(a0))), 1),
  "minority": run_lib((a0) => run_loop($minority(a0)), 1),
  "seen": run_lib((a0) => run_loop($seen(a0)), 1),
  "contested": run_lib((a0,a1) => run_loop($contested(a0,a1)), 2),
  "most": run_lib((a0) => run_loop($most(a0)), 1),
  "least": run_lib((a0) => run_loop($least(a0)), 1),
  "then": run_lib((a0,a1) => run_loop($then(a0,a1)), 2),
  "rate": run_lib((a0,a1) => run_loop($rate(a0,a1)), 2),
  "ahead": run_lib((a0,a1) => run_loop($ahead(a0,a1)), 2),
  "place": run_lib((a0,a1,a2,a3,a4) => run_loop($place(a0,a1,a2,a3,a4)), 5),
  "insert": run_lib((a0,a1) => run_loop($insert(a0,a1)), 2),
  "first": run_lib((a0,a1) => run_loop($first(nat_in(a0),a1)), 2),
  "keep": run_lib((a0,a1,a2,a3) => run_loop($keep(a0,a1,a2,a3)), 4),
  "scan": run_lib((a0,a1,a2) => run_loop($scan(a0,a1,a2)), 3),
  "support": run_lib((a0) => run_loop($support(a0)), 1),
  "admit": run_lib((a0,a1,a2) => run_loop($admit(a0,a1,a2)), 3),
  "side": run_lib((a0,a1,a2) => run_loop($side(a0,nat_in(a1),a2)), 3),
  "sides": run_lib((a0,a1) => run_loop($sides(a0,nat_in(a1))), 2),
  "crowd": run_lib((a0) => run_loop($crowd(a0)), 1),
  "quorum": run_lib((a0) => run_loop($quorum(nat_in(a0))), 1),
  "listed": run_lib((a0,a1,a2) => run_loop($listed(a0,a1,a2)), 3),
  "shortlist": run_lib((a0,a1) => run_loop($shortlist(a0,a1)), 2),
  "both": run_lib((a0,a1,a2) => run_loop($both(a0,a1,nat_in(a2))), 3),
  "fresh": run_lib((a0,a1,a2) => run_loop($fresh(a0,a1,nat_in(a2))), 3),
  "join": run_lib((a0,a1,a2) => run_loop($join(a0,a1,a2)), 3),
  "low": run_lib((a0,a1,a2) => run_loop($low(nat_in(a0),a1 >>> 0,a2 >>> 0)), 3),
  "spend": run_lib((a0,a1,a2,a3) => run_loop($spend(a0,a1,nat_in(a2),a3)), 4),
  "ones": run_lib((a0,a1) => run_loop($ones(nat_in(a0),a1)), 2),
  "last_word": run_lib((a0) => run_loop($last_word(nat_in(a0))), 1),
  "full": run_lib((a0) => run_loop($full(nat_in(a0))), 1),
  "id": run_lib((a0) => run_loop($id(a0)), 1),
  "stance": run_lib((a0) => run_loop($stance(a0)), 1),
  "bits": run_lib((a0) => run_loop($bits(a0)), 1),
  "near": run_lib((a0) => run_loop($near(a0)), 1),
  "barred": run_lib((a0) => run_loop($barred(a0)), 1),
  "statement": run_lib((a0) => run_loop($statement(a0)), 1),
  "number": run_lib((a0,a1) => run_loop($number(a0,nat_in(a1))), 2),
  "close": run_lib((a0,a1,a2,a3) => run_loop($close(nat_in(a0),nat_in(a1),nat_in(a2),a3)), 4),
  "same": run_lib((a0,a1,a2,a3) => run_loop($same(a0,a1,a2,a3)), 4),
  "overlap": run_lib((a0,a1,a2) => run_loop($overlap(a0,a1,a2)), 3),
  "tie": run_lib((a0,a1,a2) => run_loop($tie(a0,nat_in(a1),a2)), 3),
  "peer": run_lib((a0,a1,a2,a3,a4) => run_loop($peer(a0,a1,a2,a3,a4)), 5),
  "peers": run_lib((a0,a1,a2,a3) => run_loop($peers(a0,a1,a2,a3)), 4),
  "linked": run_lib((a0,a1) => run_loop($linked(a0,a1)), 2),
  "wire": run_lib((a0,a1,a2) => run_loop($wire(a0,a1,a2)), 3),
  "member": run_lib((a0,a1) => run_loop($member(a0,nat_in(a1))), 2),
  "shut": run_lib((a0,a1) => run_loop($shut(a0,a1)), 2),
  "mark": run_lib((a0,a1) => run_loop($mark(a0,a1)), 2),
  "behind": run_lib((a0,a1) => run_loop($behind(a0,a1)), 2),
  "found": run_lib((a0,a1,a2,a3) => run_loop($found(a0,a1,a2,a3)), 4),
  "pull": run_lib((a0,a1) => run_loop($pull(a0,nat_in(a1))), 2),
  "cand": run_lib((a0) => run_loop($cand(a0)), 1),
  "score": run_lib((a0) => run_loop($score(a0)), 1),
  "rate_left": run_lib((a0,a1) => run_loop($rate_left(a0,a1)), 2),
  "tag": run_lib((a0,a1,a2,a3) => run_loop($tag(a0,a1,a2,a3)), 4),
  "rate_new": run_lib((a0,a1,a2) => run_loop($rate_new(a0,a1,nat_in(a2))), 3),
  "poles": run_lib((a0,a1) => run_loop($poles(a0,a1)), 2),
  "order": run_lib((a0,a1) => run_loop($order(a0,a1)), 2),
  "ties": run_lib((a0) => run_loop($ties(a0)), 1),
  "beats": run_lib((a0,a1,a2) => run_loop($beats(a0,a1,a2)), 3),
  "winner": run_lib((a0,a1,a2) => run_loop($winner(a0,a1,a2)), 3),
  "challenge": run_lib((a0,a1,a2) => run_loop($challenge(a0,a1,a2)), 3),
  "rise": run_lib((a0,a1,a2,a3,a4) => run_loop($rise(a0,a1,a2,a3,a4)), 5),
  "free": run_lib((a0,a1) => run_loop($free(a0,a1)), 2),
  "lead": run_lib((a0,a1,a2,a3,a4) => run_loop($lead(a0,a1,nat_in(a2),a3,a4)), 5),
  "prefer": run_lib((a0,a1,a2,a3) => run_loop($prefer(a0,a1,a2,nat_in(a3))), 4),
  "stage": run_lib((a0,a1,a2) => run_loop($stage(a0,nat_in(a1),a2)), 3),
  "worth": run_lib((a0) => run_loop($worth(a0)), 1),
  "fringe": run_lib((a0) => run_loop($fringe(nat_in(a0))), 1),
  "people": run_lib((a0) => run_loop($people(a0)), 1),
  "pool": run_lib((a0) => run_loop($pool(a0)), 1),
  "total": run_lib((a0) => run_loop($total(a0)), 1),
  "seat": run_lib((a0,a1,a2) => run_loop($seat(a0,nat_in(a1),a2)), 3),
  "fill": run_lib((a0,a1,a2,a3) => run_loop($fill(a0,nat_in(a1),a2,a3)), 4),
  "trial": run_lib((a0,a1) => run_loop($trial(nat_in(a0),a1)), 2),
  "feasible": run_lib((a0,a1) => run_loop($feasible(a0,a1)), 2),
  "either": run_lib((a0,a1,a2) => run_loop($either(a0,a1,a2)), 3),
  "bar": run_lib((a0,a1,a2,a3) => run_loop($bar(a0,a1,a2,a3)), 4),
  "rescue": run_lib((a0,a1) => run_loop($rescue(a0,a1)), 2),
  "choice": run_lib((a0,a1) => run_loop($choice(nat_in(a0),a1)), 2),
  "halt": run_lib((a0) => run_loop($halt(a0)), 1),
  "advance": run_lib((a0,a1,a2,a3) => run_loop($advance(a0,a1,a2,a3)), 4),
  "take": run_lib((a0,a1,a2) => run_loop($take(a0,a1,a2)), 3),
  "settle": run_lib((a0,a1,a2) => run_loop($settle(a0,a1,a2)), 3),
  "need": run_lib((a0) => run_loop($need(a0)), 1),
  "live": run_lib((a0) => run_loop($live(a0)), 1),
  "go": run_lib((a0,a1,a2) => run_loop($go(a0,a1,a2)), 3),
  "turn": run_lib((a0,a1) => run_loop($turn(a0,a1)), 2),
  "pick": run_lib((a0) => run_loop($pick(a0)), 1),
  "next": run_lib((a0) => run_loop($next(a0)), 1),
  "put": run_lib((a0,a1) => run_loop($put(a0,a1)), 2),
  "run": run_lib((a0,a1) => run_loop($run(a0,a1)), 2),
  "gained": run_lib((a0) => run_loop($gained(a0)), 1),
  "chosen": run_lib((a0) => run_loop($chosen(a0)), 1),
  "covered": run_lib((a0) => run_loop($covered(a0)), 1),
  "picks": run_lib((a0) => run_loop($picks(a0)), 1),
  "hit": run_lib((a0) => run_loop($hit(a0)), 1),
  "ids": run_lib((a0) => run_loop($ids(a0)), 1),
  "gap": run_lib((a0,a1) => run_loop($gap(a0,a1)), 2),
  "closer": run_lib((a0,a1,a2) => run_loop($closer(a0,a1,a2)), 3),
  "wider": run_lib((a0,a1) => run_loop($wider(a0,a1)), 2),
  "tighter": run_lib((a0,a1) => run_loop($tighter(a0,a1)), 2),
  "nearest": run_lib((a0,a1,a2) => run_loop($nearest(a0,a1,a2)), 3),
  "closest": run_lib((a0,a1) => run_loop($closest(a0,a1)), 2),
  "select": run_lib((a0,a1,a2,a3) => run_loop($select(nat_in(a0),nat_in(a1),a2,a3)), 4),
};
