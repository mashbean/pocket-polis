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

function $is_quote(_c_0) {
  return $Char_is_eq(_c_0, "\"");
}

function $written(_c_0, _quote_0) {
  if (_quote_0) {
    return (_c_0 + (_c_0 + ""));
  } else {
    return (_c_0 + "");
  }
}

function $escape($0, $1) {
  for (;;) {
    {
      const _s_0 = $0;
      const _out_0 = $1;
      if (_s_0 === "") {
        return _out_0;
      } else {
        const _h_0 = _s_0.slice(0, char_len(_s_0));
        const _t_0 = _s_0.slice(char_len(_s_0));
        const _x_0 = $$written(_h_0, $$is_quote(_h_0));
        $0 = _t_0;
        $1 = (_out_0 + _x_0);
        continue;
      }
    }
  }
}

function $quote(_s_0) {
  const _x_0 = $$escape(_s_0, "\"");
  return (_x_0 + "\"");
}

function $is_break(_c_0) {
  const _x_0 = $$Char_is_eq(_c_0, "\n");
  const _x_1 = $$Char_is_eq(_c_0, "\r");
  const _x_2 = $$Char_is_eq(_c_0, ",");
  const _x_3 = (_x_0 || _x_1);
  return (_x_2 || _x_3);
}

function $needs_quotes_go($0, $1) {
  for (;;) {
    {
      const _s_0 = $0;
      const _found_0 = $1;
      if (_s_0 === "") {
        if (_found_0) {
          return true;
        } else {
          return false;
        }
      } else {
        const _h_0 = _s_0.slice(0, char_len(_s_0));
        const _t_0 = _s_0.slice(char_len(_s_0));
        if (_found_0) {
          return true;
        } else {
          const _x_0 = $$is_quote(_h_0);
          const _x_1 = $$is_break(_h_0);
          $0 = _t_0;
          $1 = (_x_0 || _x_1);
          continue;
        }
      }
    }
  }
}

function $needs_quotes(_s_0) {
  return $needs_quotes_go(_s_0, false);
}

function $field_if(_s_0, _quoted_0) {
  if (_quoted_0) {
    return $quote(_s_0);
  } else {
    return _s_0;
  }
}

function $field(_s_0) {
  return $field_if(_s_0, $$needs_quotes(_s_0));
}

function $among(_x_0, _codes_0) {
  if (_codes_0.$ === "Nil") {
    return false;
  } else {
    const _c_0 = _codes_0["head"];
    const _rest_0 = _codes_0["tail"];
    const _x_1 = (_x_0 === _c_0);
    const _x_2 = $$among(_x_0, _rest_0);
    return (_x_1 || _x_2);
  }
}

function $is_starter(_c_0) {
  return $among($$Char_to_u32(_c_0), {$: "Con", "head": 61, "tail": {$: "Con", "head": 43, "tail": {$: "Con", "head": 45, "tail": {$: "Con", "head": 64, "tail": {$: "Con", "head": 9, "tail": {$: "Con", "head": 13, "tail": {$: "Con", "head": 65309, "tail": {$: "Con", "head": 65291, "tail": {$: "Con", "head": 65293, "tail": {$: "Con", "head": 65312, "tail": {$: "Con", "head": 8722, "tail": {$: "Con", "head": 65122, "tail": {$: "Con", "head": 65123, "tail": {$: "Con", "head": 65126, "tail": {$: "Con", "head": 65131, "tail": {$: "Nil"}}}}}}}}}}}}}}}});
}

function $starts(_s_0) {
  if (_s_0 === "") {
    return false;
  } else {
    const _h_0 = _s_0.slice(0, char_len(_s_0));
    return $is_starter(_h_0);
  }
}

function $armed(_text_0, _risky_0) {
  if (_risky_0) {
    return ("'" + _text_0);
  } else {
    return _text_0;
  }
}

function $neutral(_shown_0, _bare_0, _folded_0) {
  const _x_0 = $$starts(_bare_0);
  const _x_1 = $$starts(_folded_0);
  const _x_2 = $$starts(_shown_0);
  const _x_3 = (_x_0 || _x_1);
  return $armed(_shown_0, (_x_2 || _x_3));
}

function $moderation_if(_approved_0, _rejected_0) {
  if (_approved_0) {
    return {$: "Approved"};
  } else {
    if (_rejected_0) {
      return {$: "Rejected"};
    } else {
      return {$: "Unmoderated"};
    }
  }
}

function $moderation(_status_0) {
  return $moderation_if((_status_0 === "approved"), (_status_0 === "rejected"));
}

function $seconds(_ms_0) {
  return $Nat_div(_ms_0, (1000 ));
}

function $hour(_s_0) {
  return $Nat_mod($$Nat_div(_s_0, (3600 )), 24);
}

function $minute(_s_0) {
  return $Nat_mod($$Nat_div(_s_0, 60), 60);
}

function $second(_s_0) {
  return $Nat_mod(_s_0, 60);
}

function $weekday(_days_0) {
  return $Nat_mod(nat_chk(_days_0 + 4), 7);
}

function $year_if(_y_0, _late_0) {
  if (_late_0) {
    return nat_chk(_y_0 + 1);
  } else {
    return _y_0;
  }
}

function $date_at(_era_0, _yoe_0, _doy_0) {
  const _x_0 = nat_chk(5 * _doy_0);
  const _mp_0 = $$Nat_div(nat_chk(_x_0 + 2), 153);
  const _x_1 = (400 );
  const _x_2 = nat_chk(_era_0 * _x_1);
  const _x_3 = nat_chk(153 * _mp_0);
  const _x_4 = $$Nat_div(nat_chk(_x_3 + 2), 5);
  return {$: "Date", "year": $$year_if(nat_chk(_yoe_0 + _x_2), $$Nat_is_ge(_mp_0, 10)), "month": _mp_0, "day": nat_chk((_doy_0 < _x_4 ? 0 : _doy_0 - _x_4) + 1)};
}

function $date_in(_era_0, _doe_0, _yoe_0) {
  const _x_0 = (365 );
  const _x_1 = nat_chk(_x_0 * _yoe_0);
  const _x_2 = $$Nat_div(_yoe_0, 4);
  const _x_3 = nat_chk(_x_1 + _x_2);
  const _x_4 = $$Nat_div(_yoe_0, 100);
  const _x_5 = (_x_3 < _x_4 ? 0 : _x_3 - _x_4);
  return $date_at(_era_0, _yoe_0, (_doe_0 < _x_5 ? 0 : _doe_0 - _x_5));
}

function $date_of(_era_0, _doe_0) {
  const _x_0 = $$Nat_div(_doe_0, (36524 ));
  const _x_1 = nat_chk(_doe_0 + _x_0);
  const _x_2 = $$Nat_div(_doe_0, (1460 ));
  const _x_3 = (_x_1 < _x_2 ? 0 : _x_1 - _x_2);
  const _x_4 = $$Nat_div(_doe_0, (146096 ));
  return $date_in(_era_0, _doe_0, $$Nat_div((_x_3 < _x_4 ? 0 : _x_3 - _x_4), (365 )));
}

function $date(_days_0) {
  const _x_0 = (719468 );
  const _z_0 = nat_chk(_days_0 + _x_0);
  return $date_of($$Nat_div(_z_0, (146097 )), $$Nat_mod(_z_0, (146097 )));
}

function $day_name(_n_0) {
  return $String_take($$String_drop("SunMonTueWedThuFriSat", nat_chk(3 * _n_0)), 3);
}

function $month_name(_n_0) {
  return $String_take($$String_drop("MarAprMayJunJulAugSepOctNovDecJanFeb", nat_chk(3 * _n_0)), 3);
}

function $two_if(_text_0, _short_0) {
  if (_short_0) {
    return ("0" + _text_0);
  } else {
    return _text_0;
  }
}

function $two(_n_0) {
  return $two_if($$Nat_show(_n_0), (_n_0 < 10));
}

function $date_text(_d_0) {
  const _y_0 = _d_0["year"];
  const _m_0 = _d_0["month"];
  const _d_1 = _d_0["day"];
  const _x_0 = $$Nat_show(_y_0);
  const _x_1 = $$two(_d_1);
  const _x_2 = (" " + _x_0);
  const _x_3 = (_x_1 + _x_2);
  const _x_4 = $$month_name(_m_0);
  const _x_5 = (" " + _x_3);
  return (_x_4 + _x_5);
}

function $clock_text(_s_0) {
  const _x_0 = $$two($$second(_s_0));
  const _x_1 = $$two($$minute(_s_0));
  const _x_2 = (":" + _x_0);
  const _x_3 = (_x_1 + _x_2);
  const _x_4 = $$two($$hour(_s_0));
  const _x_5 = (":" + _x_3);
  return (_x_4 + _x_5);
}

function $moment(_weekday_0, _d_0, _s_0) {
  const _x_0 = $$clock_text(_s_0);
  const _x_1 = (_x_0 + " GMT+0000 (Coordinated Universal Time)");
  const _x_2 = $$date_text(_d_0);
  const _x_3 = (" " + _x_1);
  const _x_4 = (_x_2 + _x_3);
  const _x_5 = $$day_name(_weekday_0);
  const _x_6 = (" " + _x_4);
  return (_x_5 + _x_6);
}

function $stamp(_s_0) {
  const _days_0 = $$Nat_div(_s_0, (86400 ));
  return $moment($$weekday(_days_0), $$date(_days_0), _s_0);
}

function $datetime(_ms_0) {
  return $stamp($$seconds(_ms_0));
}

function $is_host(_seed_0, _author_0) {
  if (_seed_0) {
    return true;
  } else {
    if (_author_0 == 0) {
      return true;
    } else {
      return false;
    }
  }
}

function $interview_if(_author_0, _host_0) {
  if (_host_0) {
    return "host";
  } else {
    const _x_0 = $$Nat_show(_author_0);
    return ("p" + _x_0);
  }
}

function $interview(_seed_0, _author_0) {
  return $interview_if(_author_0, $$is_host(_seed_0, _author_0));
}

function $last_cell(_body_0) {
  const _x_0 = $$quote(_body_0);
  return (_x_0 + "\n");
}

function $comment_line(_at_0, _id_0, _author_0, _agrees_0, _disagrees_0, _moderated_0, _body_0) {
  const _x_0 = $$last_cell(_body_0);
  const _x_1 = ("," + _x_0);
  const _x_2 = (_moderated_0 + _x_1);
  const _x_3 = ("," + _x_2);
  const _x_4 = (_disagrees_0 + _x_3);
  const _x_5 = ("," + _x_4);
  const _x_6 = (_agrees_0 + _x_5);
  const _x_7 = ("," + _x_6);
  const _x_8 = (_author_0 + _x_7);
  const _x_9 = ("," + _x_8);
  const _x_10 = (_id_0 + _x_9);
  const _x_11 = $$datetime(_at_0);
  const _x_12 = ("," + _x_10);
  const _x_13 = (_x_11 + _x_12);
  const _x_14 = $$Nat_show($$seconds(_at_0));
  const _x_15 = ("," + _x_13);
  return (_x_14 + _x_15);
}

function $statement_line(_id_0, _seed_0, _author_0, _body_0) {
  const _x_0 = $$last_cell(_body_0);
  const _x_1 = $$interview(_seed_0, _author_0);
  const _x_2 = ("," + _x_0);
  const _x_3 = (_x_1 + _x_2);
  const _x_4 = ("," + _x_3);
  const _x_5 = (_id_0 + _x_4);
  return ("statement-" + _x_5);
}

function $Char_is_eq(_a_0, _b_0) {
  const _x_0 = char_code(_a_0);
  const _y_0 = char_code(_b_0);
  return (_x_0 === _y_0);
}

function $Char_to_u32(_c_0) {
  const _x_0 = char_code(_c_0);
  return _x_0;
}

function $Nat_div(_a_0, _b_0) {
  return $Nat_div_go(nat_divmod(_a_0, _b_0));
}

function $Nat_mod(_a_0, _b_0) {
  return $Nat_mod_go(nat_divmod(_a_0, _b_0));
}

function $Nat_is_ge(_a_0, _b_0) {
  return $Cmp_is_ge(cmp_new(_a_0, _b_0));
}

function $String_take(_s_0, _n_0) {
  if (_s_0 === "") {
    return "";
  } else {
    const _h_0 = _s_0.slice(0, char_len(_s_0));
    const _t_0 = _s_0.slice(char_len(_s_0));
    if (_n_0 == 0) {
      return "";
    } else {
      const _p_0 = (_n_0 - 1);
      return (_h_0 + $$String_take(_t_0, _p_0));
    }
  }
}

function $String_drop($0, $1) {
  for (;;) {
    {
      const _s_0 = $0;
      const _n_0 = $1;
      if (_s_0 === "") {
        return "";
      } else {
        const _h_0 = _s_0.slice(0, char_len(_s_0));
        const _t_0 = _s_0.slice(char_len(_s_0));
        if (_n_0 == 0) {
          return (_h_0 + _t_0);
        } else {
          const _p_0 = (_n_0 - 1);
          $0 = _t_0;
          $1 = _p_0;
          continue;
        }
      }
    }
  }
}

function $Nat_show(_n_0) {
  const _m_0 = _n_0;
  return $Nat_show_fin(_m_0, "", $$Nat_show_put(nat_divmod(_m_0, 10)));
}

function $Nat_div_go(_p_0) {
  const _q_0 = _p_0["fst"];
  return _q_0;
}

function $Nat_mod_go(_p_0) {
  const _r_0 = _p_0["snd"];
  return _r_0;
}

function $Cmp_is_ge(_c_0) {
  if (_c_0.$ === "LT") {
    return false;
  } else {
    return true;
  }
}

function $Nat_show_fin($0, $1, $2) {
  let $pc = 0;
  for (;;) switch ($pc) {
    case 0: {
      const _g_0 = $0;
      const _acc_0 = $1;
      const _dq_0 = $2;
      const _d_0 = _dq_0["fst"];
      const _t_0 = _dq_0["snd"];
      if (_t_0 == 0) {
        return (_d_0 + _acc_0);
      } else {
        $0 = _g_0;
        $1 = _t_0;
        $2 = (_d_0 + _acc_0);
        $pc = 1; continue;
      }
    }
    case 1: {
      const _f_0 = $0;
      const _n_0 = $1;
      const _acc_0 = $2;
      if (_f_0 == 0) {
        return _acc_0;
      } else {
        const _g_0 = (_f_0 - 1);
        $0 = _g_0;
        $1 = _acc_0;
        $2 = $$Nat_show_put(nat_divmod(_n_0, 10));
        $pc = 0; continue;
      }
    }
  }
}

function $Nat_show_put(_qr_0) {
  const _q_0 = _qr_0["fst"];
  const _r_0 = _qr_0["snd"];
  const _x_0 = nat_chk(48 + _r_0);
  return {$: "Tuple", "fst": char_new((_x_0 >>>0)), "snd": _q_0};
}

function $Nat_show_go($0, $1, $2) {
  let $pc = 1;
  for (;;) switch ($pc) {
    case 0: {
      const _g_0 = $0;
      const _acc_0 = $1;
      const _dq_0 = $2;
      const _d_0 = _dq_0["fst"];
      const _t_0 = _dq_0["snd"];
      if (_t_0 == 0) {
        return (_d_0 + _acc_0);
      } else {
        $0 = _g_0;
        $1 = _t_0;
        $2 = (_d_0 + _acc_0);
        $pc = 1; continue;
      }
    }
    case 1: {
      const _f_0 = $0;
      const _n_0 = $1;
      const _acc_0 = $2;
      if (_f_0 == 0) {
        return _acc_0;
      } else {
        const _g_0 = (_f_0 - 1);
        $0 = _g_0;
        $1 = _acc_0;
        $2 = $$Nat_show_put(nat_divmod(_n_0, 10));
        $pc = 0; continue;
      }
    }
  }
}

const $$is_quote = $is_quote;
const $$written = $written;
const $$escape = $escape;
const $$Char_is_eq = $Char_is_eq;
const $$is_break = $is_break;
const $$needs_quotes = $needs_quotes;
const $$among = $among;
const $$Char_to_u32 = $Char_to_u32;
const $$starts = $starts;
const $$Nat_div = $Nat_div;
const $$Nat_is_ge = $Nat_is_ge;
const $$year_if = $year_if;
const $$Nat_mod = $Nat_mod;
const $$String_drop = $String_drop;
const $$Nat_show = $Nat_show;
const $$month_name = $month_name;
const $$two = $two;
const $$hour = $hour;
const $$minute = $minute;
const $$second = $second;
const $$day_name = $day_name;
const $$date_text = $date_text;
const $$clock_text = $clock_text;
const $$weekday = $weekday;
const $$date = $date;
const $$seconds = $seconds;
const $$is_host = $is_host;
const $$quote = $quote;
const $$datetime = $datetime;
const $$last_cell = $last_cell;
const $$interview = $interview;
const $$String_take = $String_take;
const $$Nat_show_put = $Nat_show_put;export default {
  "is_quote": run_lib((a0) => run_loop($is_quote(str_in(a0))), 1),
  "written": run_lib((a0,a1) => str_out(run_loop($written(str_in(a0),a1))), 2),
  "escape": run_lib((a0,a1) => str_out(run_loop($escape(str_in(a0),str_in(a1)))), 2),
  "quote": run_lib((a0) => str_out(run_loop($quote(str_in(a0)))), 1),
  "is_break": run_lib((a0) => run_loop($is_break(str_in(a0))), 1),
  "needs_quotes.go": run_lib((a0,a1) => run_loop($needs_quotes_go(str_in(a0),a1)), 2),
  "needs_quotes": run_lib((a0) => run_loop($needs_quotes(str_in(a0))), 1),
  "field.if": run_lib((a0,a1) => str_out(run_loop($field_if(str_in(a0),a1))), 2),
  "field": run_lib((a0) => str_out(run_loop($field(str_in(a0)))), 1),
  "among": run_lib((a0,a1) => run_loop($among(a0 >>> 0,a1)), 2),
  "is_starter": run_lib((a0) => run_loop($is_starter(str_in(a0))), 1),
  "starts": run_lib((a0) => run_loop($starts(str_in(a0))), 1),
  "armed": run_lib((a0,a1) => str_out(run_loop($armed(str_in(a0),a1))), 2),
  "neutral": run_lib((a0,a1,a2) => str_out(run_loop($neutral(str_in(a0),str_in(a1),str_in(a2)))), 3),
  "moderation.if": run_lib((a0,a1) => run_loop($moderation_if(a0,a1)), 2),
  "moderation": run_lib((a0) => run_loop($moderation(str_in(a0))), 1),
  "seconds": run_lib((a0) => run_loop($seconds(nat_in(a0))), 1),
  "hour": run_lib((a0) => run_loop($hour(nat_in(a0))), 1),
  "minute": run_lib((a0) => run_loop($minute(nat_in(a0))), 1),
  "second": run_lib((a0) => run_loop($second(nat_in(a0))), 1),
  "weekday": run_lib((a0) => run_loop($weekday(nat_in(a0))), 1),
  "year.if": run_lib((a0,a1) => run_loop($year_if(nat_in(a0),a1)), 2),
  "date.at": run_lib((a0,a1,a2) => run_loop($date_at(nat_in(a0),nat_in(a1),nat_in(a2))), 3),
  "date.in": run_lib((a0,a1,a2) => run_loop($date_in(nat_in(a0),nat_in(a1),nat_in(a2))), 3),
  "date.of": run_lib((a0,a1) => run_loop($date_of(nat_in(a0),nat_in(a1))), 2),
  "date": run_lib((a0) => run_loop($date(nat_in(a0))), 1),
  "day_name": run_lib((a0) => str_out(run_loop($day_name(nat_in(a0)))), 1),
  "month_name": run_lib((a0) => str_out(run_loop($month_name(nat_in(a0)))), 1),
  "two.if": run_lib((a0,a1) => str_out(run_loop($two_if(str_in(a0),a1))), 2),
  "two": run_lib((a0) => str_out(run_loop($two(nat_in(a0)))), 1),
  "date_text": run_lib((a0) => str_out(run_loop($date_text(a0))), 1),
  "clock_text": run_lib((a0) => str_out(run_loop($clock_text(nat_in(a0)))), 1),
  "moment": run_lib((a0,a1,a2) => str_out(run_loop($moment(nat_in(a0),a1,nat_in(a2)))), 3),
  "stamp": run_lib((a0) => str_out(run_loop($stamp(nat_in(a0)))), 1),
  "datetime": run_lib((a0) => str_out(run_loop($datetime(nat_in(a0)))), 1),
  "is_host": run_lib((a0,a1) => run_loop($is_host(a0,nat_in(a1))), 2),
  "interview.if": run_lib((a0,a1) => str_out(run_loop($interview_if(nat_in(a0),a1))), 2),
  "interview": run_lib((a0,a1) => str_out(run_loop($interview(a0,nat_in(a1)))), 2),
  "last_cell": run_lib((a0) => str_out(run_loop($last_cell(str_in(a0)))), 1),
  "comment_line": run_lib((a0,a1,a2,a3,a4,a5,a6) => str_out(run_loop($comment_line(nat_in(a0),str_in(a1),str_in(a2),str_in(a3),str_in(a4),str_in(a5),str_in(a6)))), 7),
  "statement_line": run_lib((a0,a1,a2,a3) => str_out(run_loop($statement_line(str_in(a0),a1,nat_in(a2),str_in(a3)))), 4),
};
