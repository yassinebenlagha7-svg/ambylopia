import { BaseScene, HEIGHT, WIDTH } from "../BaseScene";
import { clamp } from "../dichoptic";
import type Phaser from "phaser";

const SAMPLE_SECONDS = 0.1;

/**
 * Smooth-pursuit tracking: keep the fellow-eye ring on the amblyopic-eye comet.
 * Decoy comets in the fellow eye's channel add binocular competition. Tracking is
 * sampled ten times per second; each sample is a hit if the ring covers the comet.
 */
export class CometTracker extends BaseScene {
  private comet!: Phaser.GameObjects.Arc;
  private ring!: Phaser.GameObjects.Arc;
  private decoys: Phaser.GameObjects.Arc[] = [];
  private sampleClock = 0;
  private phase = Math.random() * Math.PI * 2;

  protected setup() {
    this.comet = this.add.circle(
      WIDTH / 2,
      HEIGHT / 2,
      14,
      this.color("amblyopic"),
    );
    for (let i = 0; i < 2; i++) {
      this.decoys.push(
        this.add.circle(WIDTH / 3, HEIGHT / 3, 12, this.color("fellow", 0.6)),
      );
    }
    this.ring = this.add.circle(WIDTH / 2, HEIGHT / 2, this.radius(), 0, 0);
    this.ring.setStrokeStyle(4, this.color("fellow"));
  }

  private radius() {
    return 46 - this.level * 5;
  }

  protected step(dt: number) {
    if (this.cursors?.left.isDown) this.pointer.x -= 420 * dt;
    if (this.cursors?.right.isDown) this.pointer.x += 420 * dt;
    if (this.cursors?.up.isDown) this.pointer.y -= 420 * dt;
    if (this.cursors?.down.isDown) this.pointer.y += 420 * dt;
    this.pointer.x = clamp(this.pointer.x, 0, WIDTH);
    this.pointer.y = clamp(this.pointer.y, 0, HEIGHT);
    const aim = this.aim;
    this.ring.setPosition(aim.x, aim.y);
    const t = this.elapsed * (0.35 + this.level * 0.08) + this.phase;
    // Lissajous path keeps motion smooth and predictable but never repetitive.
    this.comet.setPosition(
      WIDTH / 2 + Math.sin(t * 1.3) * (WIDTH / 2 - 60),
      HEIGHT / 2 + Math.sin(t * 2.1 + 0.7) * (HEIGHT / 2 - 50),
    );
    this.decoys.forEach((decoy, i) =>
      decoy.setPosition(
        WIDTH / 2 + Math.cos(t * (0.9 + i * 0.4) + i) * (WIDTH / 2 - 80),
        HEIGHT / 2 + Math.sin(t * (1.7 - i * 0.5) + i * 2) * (HEIGHT / 2 - 70),
      ),
    );
    this.sampleClock += dt;
    while (this.sampleClock >= SAMPLE_SECONDS) {
      this.sampleClock -= SAMPLE_SECONDS;
      const onTarget =
        Math.hypot(this.comet.x - aim.x, this.comet.y - aim.y) <= this.radius();
      this.record(onTarget, this.comet.x, this.comet.y);
    }
  }

  metrics() {
    return this.attempts
      ? { on_target_ratio: Math.round((this.hits / this.attempts) * 100) / 100 }
      : undefined;
  }
}
