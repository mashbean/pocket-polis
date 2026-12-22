import { DurableObject } from "cloudflare:workers";
import { GENERATION_NEURON_CEILING } from "./ai-budget";
import { heldMicros, MICROS_PER_NEURON, microsDown, microsUp } from "./core/ledger";
import ledger, { type Row } from "./core/ledger.generated.mjs";

export const NEURON_COORDINATOR_INSTANCE = "app";
const DAY_STATE_KEY = "day";
const MS_PER_DAY = 86_400_000;
/** Days from 0000-01-01 to the Unix epoch, so every day a row can hold has a number from zero up. */
const EPOCH_DAY = 719_528;
/** The day after 9999-12-31. No row can hold it, so it stands for a clock before the year 0000. */
const NO_STORED_DAY = 3_652_425;

export interface DailyNeuronState {
  utcDay: string;
  reserved: number;
}

export function utcDayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function parseDailyNeuronState(raw: unknown): DailyNeuronState | "absent" | "malformed" {
  if (raw == null) return "absent";
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return "malformed";
    }
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return "malformed";
  const rec = value as Record<string, unknown>;
  if (typeof rec.utcDay !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(rec.utcDay)) return "malformed";
  const dayMs = Date.parse(`${rec.utcDay}T00:00:00.000Z`);
  if (!Number.isFinite(dayMs) || utcDayKey(dayMs) !== rec.utcDay) return "malformed";
  if (typeof rec.reserved !== "number" || !Number.isFinite(rec.reserved) || rec.reserved < 0) {
    return "malformed";
  }
  return { utcDay: rec.utcDay, reserved: rec.reserved };
}

/** The UTC day of an instant as the kernel counts days. Two instants share a number exactly when they share a UTC date. */
function dayNumber(ms: number): number {
  const day = Math.floor(ms / MS_PER_DAY) + EPOCH_DAY;
  return day >= 0 ? day : NO_STORED_DAY;
}

/** The billing day of an instant, or null when the instant is not a time at all. */
function todayAt(now: number): { utcDay: string; day: number } | null {
  if (Number.isNaN(new Date(now).getTime())) return null;
  return { utcDay: utcDayKey(now), day: dayNumber(now) };
}

/** A stored value as the kernel reads it: the same shape and unit as before, counted in millionths. */
function rowOf(raw: unknown): Row {
  const state = parseDailyNeuronState(raw);
  if (state === "absent") return { $: "Absent" };
  if (state === "malformed") return { $: "Broken" };
  return {
    $: "Held",
    day: dayNumber(Date.parse(`${state.utcDay}T00:00:00.000Z`)),
    reserved: heldMicros(state.reserved),
  };
}

/**
 * Pure UTC-day reservation, decided by core/ledger. Malformed state fails closed.
 * Reservations are never refunded.
 */
export function tryReserveDailyNeurons(
  raw: unknown,
  neurons: number,
  now: number,
  ceiling = GENERATION_NEURON_CEILING,
): { ok: true; next: DailyNeuronState } | { ok: false } {
  const ask = microsUp(neurons);
  const cap = microsDown(ceiling);
  const today = todayAt(now);
  if (ask === null || cap === null || today === null) return { ok: false };
  const grant = ledger.reserve(rowOf(raw), today.day, cap, ask);
  if (grant.$ === "Refused") return { ok: false };
  return { ok: true, next: { utcDay: today.utcDay, reserved: grant.reserved / MICROS_PER_NEURON } };
}

export class NeuronCoordinator extends DurableObject<Env> {
  private migrated = false;

  private sql() {
    this.migrate();
    return this.ctx.storage.sql;
  }

  private migrate(): void {
    if (this.migrated) return;
    this.ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    this.migrated = true;
  }

  /**
   * Atomically reserve conservative neurons for the coordinator's current UTC day.
   * Billing day is always taken from coordinator-side time at THIS reservation —
   * never from a caller-supplied timestamp (a long generation must not charge
   * post-midnight usage to yesterday while Cloudflare meters the new day).
   * Mutates storage before returning true. No refunds. Fail-closed.
   */
  async reserve(globalNeurons: number): Promise<boolean> {
    const now = Date.now();
    return this.ctx.storage.transactionSync(() => {
      const rows = this.sql().exec(`SELECT value FROM meta WHERE key = ?`, DAY_STATE_KEY).toArray();
      const raw = rows.length > 0 ? (rows[0]!.value as string) : null;
      const result = tryReserveDailyNeurons(raw, globalNeurons, now);
      if (!result.ok) return false;
      this.sql().exec(
        `INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        DAY_STATE_KEY,
        JSON.stringify(result.next),
      );
      return true;
    });
  }
}