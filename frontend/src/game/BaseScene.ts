import Phaser from "phaser";
import type { GameId, GameResult } from "../api";
import type { HandInput } from "../vision/hands";
import {
  BACKGROUND,
  clamp,
  eyeColor,
  eyeRgb,
  toCss,
  type DisplayParams,
  type Eye,
} from "./dichoptic";
import { HeatmapRecorder } from "./heatmap";

import { HEIGHT, ROUND_SECONDS, WIDTH } from "./constants";

export { HEIGHT, ROUND_SECONDS, WIDTH };

export interface GameOptions {
  game: GameId;
  difficulty: number;
  display: DisplayParams;
  hand: { current: HandInput };
  onTick: (score: number, secondsLeft: number) => void;
  onFinish: (result: GameResult) => void;
}

/**
 * Shared round lifecycle: 60-second timer, pause, keyboard/pointer/hand input,
 * scoring, reaction times and the spatial heatmap. Games implement `setup` and `step`.
 */
export abstract class BaseScene extends Phaser.Scene {
  readonly options: GameOptions;
  hits = 0;
  attempts = 0;
  elapsed = 0;
  finished = false;
  paused = false;
  readonly reactions: number[] = [];
  readonly heatmap = new HeatmapRecorder(WIDTH, HEIGHT);
  protected cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  protected pointer = { x: WIDTH / 2, y: HEIGHT / 2, active: false };

  constructor(options: GameOptions) {
    super(options.game);
    this.options = options;
  }

  /** Fill colour for an object seen by `eye`; `intensity` scales its contrast. */
  color(eye: Eye, intensity = 1) {
    return eyeColor(eye, this.options.display, intensity);
  }

  cssColor(eye: Eye, intensity = 1) {
    return toCss(eyeRgb(eye, this.options.display, intensity));
  }

  get level() {
    return this.options.difficulty;
  }

  /** Pointer, hand or keyboard target position in play-field coordinates. */
  get aim() {
    const hand = this.options.hand.current;
    if (hand.active)
      return { x: hand.x * WIDTH, y: hand.y * HEIGHT, source: "hand" as const };
    return { ...this.pointer, source: "pointer" as const };
  }

  create() {
    this.cameras.main.setBackgroundColor(toCss(BACKGROUND));
    this.drawFusionFrame();
    this.cursors = this.input.keyboard?.createCursorKeys();
    this.input.keyboard?.addCapture([
      "SPACE",
      "UP",
      "DOWN",
      "LEFT",
      "RIGHT",
      "ENTER",
    ]);
    const follow = (p: Phaser.Input.Pointer) => {
      this.pointer = {
        x: clamp(p.x, 0, WIDTH),
        y: clamp(p.y, 0, HEIGHT),
        active: true,
      };
    };
    this.input.on("pointermove", follow);
    this.input.on("pointerdown", follow);
    this.events.once("shutdown", () =>
      this.input.keyboard?.removeAllListeners(),
    );
    this.setup();
  }

  /**
   * A frame and sparse grid visible to both eyes. Binocular "fusion lock" elements
   * help the two eyes' images align, as in published dichoptic game designs.
   */
  private drawFusionFrame() {
    const g = this.add.graphics();
    g.lineStyle(1, this.color("both", 0.12), 1);
    for (let x = 75; x < WIDTH; x += 150) g.lineBetween(x, 0, x, HEIGHT);
    for (let y = 50; y < HEIGHT; y += 100) g.lineBetween(0, y, WIDTH, y);
    g.lineStyle(4, this.color("both", 0.55), 1);
    g.strokeRect(2, 2, WIDTH - 4, HEIGHT - 4);
  }

  record(hit: boolean, x: number, y: number, reactionMs?: number) {
    this.attempts++;
    if (hit) {
      this.hits++;
      if (reactionMs !== undefined) this.reactions.push(reactionMs);
    }
    this.heatmap.record(hit, x, y);
  }

  update(_time: number, delta: number) {
    if (this.finished || this.paused) return;
    const dt = Math.min(delta / 1000, 0.05);
    this.elapsed += dt;
    this.step(dt);
    this.options.onTick(
      this.hits * 10 * this.level,
      Math.max(0, Math.ceil(ROUND_SECONDS - this.elapsed)),
    );
    if (this.elapsed >= ROUND_SECONDS) this.finish("completed");
  }

  /** Game-specific metrics sent with the result. */
  metrics(): GameResult["metrics"] {
    return undefined;
  }

  finish(status: "completed" | "abandoned") {
    if (this.finished) return;
    this.finished = true;
    // Results are validated server-side: attempts are capped at 1000 per round.
    const attempts = Math.min(this.attempts, 1000);
    const hits = Math.min(this.hits, attempts);
    this.options.onFinish({
      hits,
      attempts,
      duration_seconds: Math.max(1, Math.round(this.elapsed)),
      reaction_ms: this.reactions.length
        ? Math.min(
            30000,
            this.reactions.reduce((a, b) => a + b, 0) / this.reactions.length,
          )
        : 0,
      status,
      heatmap: attempts === this.attempts ? this.heatmap.toJSON() : undefined,
      metrics: this.metrics(),
    });
  }

  protected abstract setup(): void;
  protected abstract step(dt: number): void;
}
