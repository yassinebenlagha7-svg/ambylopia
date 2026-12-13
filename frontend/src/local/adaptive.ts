/**
 * Explainable, bounded adaptation rules. A line-for-line port of
 * backend/app/services/adaptive.py so the static (GitHub Pages) build behaves
 * exactly like the server. Pure functions, unit-tested in tests/local.test.ts.
 *
 * The start value, step sizes and thresholds are engineering defaults, not a
 * clinically validated prescription.
 */
export const CONTRAST_MIN = 0.1;
export const CONTRAST_MAX = 1.0;
export const CONTRAST_UP_STEP = 0.1;
export const CONTRAST_DOWN_STEP = 0.05;
export const CONTRAST_UP_ACCURACY = 0.8;
export const CONTRAST_DOWN_ACCURACY = 0.5;
export const MIN_ATTEMPTS_FOR_ADAPTATION = 8;

const pct = (v: number) => `${Math.round(v * 100)}%`;

export interface Recommendation {
  level: number;
  reason: string;
  sample_size: number;
}

/** Next game pace from recent completed rounds, newest first: [hits, attempts, level]. */
export function recommend(results: [number, number, number][]): Recommendation {
  if (!results.length)
    return {
      level: 1,
      reason: "Start with a gentle game pace.",
      sample_size: 0,
    };
  const recent = results.slice(0, 5);
  const attempts = recent.reduce((s, r) => s + r[1], 0);
  const accuracy = attempts
    ? recent.reduce((s, r) => s + r[0], 0) / attempts
    : 0;
  const previous = recent[0][2];
  const change =
    recent.length >= 3 && accuracy >= 0.8 ? 1 : accuracy < 0.45 ? -1 : 0;
  const level = Math.min(5, Math.max(1, previous + change));
  const reason =
    change > 0
      ? "Recent game accuracy supports a slightly faster pace."
      : change < 0
        ? "Try a gentler pace to keep play comfortable."
        : "Keep the current pace while gathering more play results.";
  return { level, reason, sample_size: recent.length };
}

export interface ContrastStep {
  previous: number;
  current: number;
  reason: string;
  changed: boolean;
}

export const clampContrast = (value: number) =>
  Math.round(Math.min(CONTRAST_MAX, Math.max(CONTRAST_MIN, value)) * 100) / 100;

/** One step of a 1-up/1-down rule on fellow-eye contrast after a completed round. */
export function nextFellowContrast(
  current: number,
  hits: number,
  attempts: number,
): ContrastStep {
  const cur = clampContrast(current);
  const step = (next: number, reason: string): ContrastStep => ({
    previous: cur,
    current: next,
    reason,
    changed: next !== cur,
  });
  if (attempts < MIN_ATTEMPTS_FOR_ADAPTATION)
    return step(
      cur,
      `Kept at ${pct(cur)}: fewer than ${MIN_ATTEMPTS_FOR_ADAPTATION} attempts this round.`,
    );
  const accuracy = hits / attempts;
  if (accuracy >= CONTRAST_UP_ACCURACY && cur < CONTRAST_MAX) {
    const next = clampContrast(cur + CONTRAST_UP_STEP);
    return step(
      next,
      `Raised to ${pct(next)}: ${pct(accuracy)} accuracy met the ${pct(CONTRAST_UP_ACCURACY)} threshold.`,
    );
  }
  if (accuracy < CONTRAST_DOWN_ACCURACY && cur > CONTRAST_MIN) {
    const next = clampContrast(cur - CONTRAST_DOWN_STEP);
    return step(
      next,
      `Lowered to ${pct(next)}: ${pct(accuracy)} accuracy was below ${pct(CONTRAST_DOWN_ACCURACY)}, so the game stays comfortable.`,
    );
  }
  return step(cur, `Kept at ${pct(cur)}: ${pct(accuracy)} accuracy.`);
}
