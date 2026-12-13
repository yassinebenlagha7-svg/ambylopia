/**
 * Two-down/one-up adaptive staircase (Levitt, 1971), converging near 70.7 % correct.
 * Used by Glow Finder to estimate the faintest target the player reliably finds.
 * This is a game mechanic, not a clinical contrast sensitivity test.
 */
export class Staircase {
  level: number;
  private correctRun = 0;
  private lastDirection: -1 | 0 | 1 = 0;
  readonly reversals: number[] = [];

  constructor(
    start = 0.6,
    private readonly step = 0.1,
    private readonly min = 0.03,
    private readonly max = 1,
    private readonly stepRatio = 0.7,
  ) {
    this.level = start;
  }

  private stepSize() {
    // Shrink the step after each pair of reversals, but keep it meaningful.
    return Math.max(
      0.01,
      this.step * this.stepRatio ** Math.floor(this.reversals.length / 2),
    );
  }

  private move(direction: -1 | 1) {
    if (this.lastDirection !== 0 && direction !== this.lastDirection) {
      this.reversals.push(this.level);
    }
    this.lastDirection = direction;
    const next = this.level + direction * this.stepSize();
    this.level =
      Math.round(Math.min(this.max, Math.max(this.min, next)) * 1000) / 1000;
  }

  respond(correct: boolean) {
    if (correct) {
      this.correctRun++;
      if (this.correctRun >= 2) {
        this.correctRun = 0;
        this.move(-1);
      }
    } else {
      this.correctRun = 0;
      this.move(1);
    }
  }

  /** Mean of the last (up to) six reversal levels, or null before four reversals. */
  threshold(): number | null {
    if (this.reversals.length < 4) return null;
    const last = this.reversals.slice(-6);
    return (
      Math.round((last.reduce((a, b) => a + b, 0) / last.length) * 100) / 100
    );
  }
}
