/**
 * Mistanke 0–100. Hver ændring har en årsag, så spilleren altid kan se,
 * HVORFOR tallet flyttede sig (designbeslutning fra whiteboardet).
 */
export interface SuspicionChange {
  day: number;
  amount: number;
  reason: string;
}

export interface SuspicionState {
  value: number;
  /** Højeste tærskel, der er passeret (0 = ingen). Bruges til at udløse events én gang. */
  tier: number;
  history: SuspicionChange[];
}

export const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

/** Ændrer mistanken og returnerer den nye tærskel, hvis en ny er passeret opad. */
export function changeSuspicion(
  s: SuspicionState,
  day: number,
  amount: number,
  reason: string,
  thresholds: number[],
): number | null {
  const before = s.value;
  s.value = clamp(s.value + amount);
  const actual = s.value - before;
  if (actual !== 0) {
    s.history.push({ day, amount: Math.round(actual * 10) / 10, reason });
    if (s.history.length > 200) s.history.shift();
  }
  const tier = thresholds.filter((t) => s.value >= t).length;
  if (tier > s.tier) {
    s.tier = tier;
    return thresholds[tier - 1];
  }
  // Tærsklen kan falde igen, når mistanken daler.
  s.tier = tier;
  return null;
}
