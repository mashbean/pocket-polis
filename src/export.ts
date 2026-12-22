// pol.is 相容的 comments.csv（issue #1）：讓 vTaiwan Sensemaker 等吃 pol.is 匯出檔的工具不必轉檔就能讀。
// 格式以 pol.is 報告頁實際匯出的檔案為準（非 issue 內的偽範例）：
//   - header：timestamp,datetime,comment-id,author-id,agrees,disagrees,moderated,comment-body
//   - datetime 不加引號；comment-body 一律加引號（內部雙引號寫成 ""）
//   - UTF-8、LF 換行、無 BOM（BOM 會讓嚴格比對 header 的工具認不出第一欄）
// Quoting, the formula guard, the moderation mark, vote times and the row layouts are decided in
// core/text/kernel.bend. This file turns rows into the kernel's values and keeps what needs Unicode tables.

import { nat } from "./core/host";
import kernel, { type Moderation } from "./core/text.generated.mjs";

export interface CommentRow {
  sid: number;
  text: string;
  /** 'approved' | 'pending' | 'rejected' */
  status: string;
  /** 參與者加入順序流水號；種子意見（主持人建立）為 0 */
  authorId: number;
  agrees: number;
  disagrees: number;
  /** 毫秒 */
  createdAt: number;
}

export const POLIS_COMMENTS_HEADER =
  "timestamp,datetime,comment-id,author-id,agrees,disagrees,moderated,comment-body";

/** A count or a time as the kernel takes it: whole, from 0 to 2^48 - 1. Anything that is not a number counts as 0. */
function natural(value: number): number {
  return Number.isFinite(value) ? nat(value) : 0;
}

/**
 * 與 Node 在 TZ=UTC 下的 Date#toString() 同形（pol.is 就是這樣產生的），
 * 但自己拼字串：執行環境的時區名稱會本地化（例如「世界標準時間」），不能直接用 toString()。
 */
export function polisDatetime(ms: number): string {
  return kernel.datetime(natural(ms));
}

const MODERATED_FLAG = { Approved: 1, Unmoderated: 0, Rejected: -1 } as const satisfies Record<
  Moderation["$"],
  1 | 0 | -1
>;

/** pol.is 的 moderated 欄：1 = 已核准、0 = 未審、-1 = 已拒絕 */
export function moderatedFlag(status: string): 1 | 0 | -1 {
  return MODERATED_FLAG[kernel.moderation(status).$];
}

export function formatCommentsCsv(rows: CommentRow[]): string {
  const lines = rows.map((r) =>
    kernel.comment_line(
      natural(r.createdAt),
      String(r.sid),
      String(r.authorId),
      String(r.agrees),
      String(r.disagrees),
      String(moderatedFlag(r.status)),
      csvNeutralizeText(r.text),
    ),
  );
  return `${POLIS_COMMENTS_HEADER}\n${lines.join("")}`;
}

export const TTTC_HEADER = "id,interview,comment";

export type TttcRow = { sid: number; text: string; isSeed: boolean; authorId: number };

/**
 * Talk to the City（tttc-light-js）的匯入格式：id,interview,comment。
 * 只含已核准意見；interview 用來標記來源：種子意見為 host，參與者投稿沿用 votes.csv 的 pN 匿名代號，
 * 讓 TTTC 的歸因與投票資料對得起來。comment 一律加引號。
 */
export function formatTttcCsv(rows: TttcRow[]): string {
  const lines = rows.map((r) =>
    kernel.statement_line(String(r.sid), r.isSeed, natural(r.authorId), csvNeutralizeText(r.text)),
  );
  return `${TTTC_HEADER}\n${lines.join("")}`;
}

const LEADING_INVISIBLE_RE = /^[\s\p{Cf}\u061C\u180E\uFE00-\uFE0F\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]+/u;
const LEADING_SPACE_RE = /^\s+/;
const CSV_STRIP_CONTROL_BIDI_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;

/**
 * Strip C0/C1/bidi controls and neutralize spreadsheet formula triggers (=, +, -, @, tab, CR,
 * plus full-width / NFKC-equivalent Unicode starters such as U+FF1D, U+FF0B, U+FF0D, U+FF20)
 * before CSV quoting/escaping so Excel/Google Sheets/Calc never evaluate user text as formulas.
 * The kernel decides from three views of the text: as shown, past its invisible characters,
 * and as a spreadsheet may fold it.
 */
export function csvNeutralizeText(text: string): string {
  const shown = text.replace(CSV_STRIP_CONTROL_BIDI_RE, "");
  const bare = shown.replace(LEADING_INVISIBLE_RE, "");
  const folded = bare.normalize("NFKC").replace(LEADING_SPACE_RE, "");
  return kernel.neutral(shown, bare, folded);
}

/** 一律加引號（pol.is comment-body 的寫法） */
export function csvQuote(text: string): string {
  return kernel.quote(csvNeutralizeText(text));
}

/** 有需要才加引號（既有 statements.csv 的寫法） */
export function csvEscape(text: string): string {
  return kernel.field(csvNeutralizeText(text));
}
