import { MAX_NAT } from "./host";

/** The ledger kernel counts in whole millionths of a neuron. */
export const MICROS_PER_NEURON = 1_000_000;

function micros(neurons: number, round: (x: number) => number): number | null {
  if (!Number.isFinite(neurons) || neurons < 0) return null;
  const scaled = neurons * MICROS_PER_NEURON;
  const nearest = Math.round(scaled);
  const whole = nearest / MICROS_PER_NEURON === neurons ? nearest : round(scaled);
  return whole <= MAX_NAT ? whole : null;
}

/** An amount asked for. A fraction of a millionth rounds up. Null when it is not an amount the kernel can count. */
export function microsUp(neurons: number): number | null {
  return micros(neurons, Math.ceil);
}

/** A ceiling. A fraction of a millionth rounds down. Null when it is not a ceiling the kernel can count. */
export function microsDown(neurons: number): number | null {
  return micros(neurons, Math.floor);
}

/** An amount read from storage. One too large to count reads as the largest, which leaves no room under any ceiling. */
export function heldMicros(neurons: number): number {
  return microsUp(neurons) ?? MAX_NAT;
}
