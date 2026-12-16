export type Phase = 'day' | 'dusk' | 'night';

export const MINUTES_PER_DAY = 24 * 60;

/** Dag 06–18, skumring 18–20, nat 20–06 (se GDD afsnit 2). */
export function phaseAt(minuteOfDay: number): Phase {
  const h = Math.floor(minuteOfDay / 60);
  if (h >= 6 && h < 18) return 'day';
  if (h >= 18 && h < 20) return 'dusk';
  return 'night';
}

export interface ClockState {
  /** Spildag, starter på 1. En ny dag begynder kl. 06:00. */
  day: number;
  /** Minutter siden midnat, 0–1439. */
  minute: number;
}

export function formatTime(c: ClockState): string {
  const h = Math.floor(c.minute / 60);
  const m = c.minute % 60;
  return `Dag ${c.day} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
