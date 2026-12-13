import Phaser from "phaser";
import { Staircase } from "../staircase";
import { GridScene } from "./GridScene";
import { COLS, ROWS, tileCenter } from "./grid";

/**
 * Find the tile with a faint glow. The glow is shown to the amblyopic eye and its
 * contrast follows a 2-down/1-up staircase, so the game settles at the faintest glow
 * the player finds about 71 % of the time. The final estimate is reported as a game
 * metric (`contrast_threshold`); it is not a clinical measurement.
 */
export class GlowFinder extends GridScene {
  private staircase = new Staircase(0.6);
  private target = 0;
  private glow?: Phaser.GameObjects.Ellipse;
  private trialStart = 0;
  private waitUntil = 0;

  protected setup() {
    this.buildGrid();
    this.nextTrial();
  }

  private trialSeconds() {
    return 7 - this.level;
  }

  private nextTrial() {
    this.glow?.destroy();
    let target = Phaser.Math.Between(0, COLS * ROWS - 1);
    if (target === this.target) target = (target + 5) % (COLS * ROWS);
    this.target = target;
    const { x, y } = tileCenter(target);
    this.glow = this.add.ellipse(
      x,
      y,
      90,
      70,
      this.color("amblyopic", this.staircase.level),
    );
    this.trialStart = this.elapsed;
  }

  protected choose(index: number) {
    if (this.elapsed < this.waitUntil) return;
    this.answer(index === this.target);
  }

  private answer(correct: boolean) {
    const { x, y } = tileCenter(this.target);
    this.record(
      correct,
      x,
      y,
      correct ? (this.elapsed - this.trialStart) * 1000 : undefined,
    );
    this.staircase.respond(correct);
    this.boxes[this.target].setFillStyle(
      this.color("both", correct ? 0.2 : 0.02),
    );
    this.time.delayedCall(250, () =>
      this.boxes[this.target]?.setFillStyle(this.color("both", 0.06)),
    );
    this.glow?.destroy();
    this.glow = undefined;
    this.waitUntil = this.elapsed + 0.4;
  }

  protected tick() {
    if (this.glow && this.elapsed - this.trialStart > this.trialSeconds())
      this.answer(false);
    if (!this.glow && this.elapsed >= this.waitUntil) this.nextTrial();
  }

  metrics() {
    const threshold = this.staircase.threshold();
    return threshold === null
      ? undefined
      : { contrast_threshold: Math.max(0.01, threshold) };
  }
}
