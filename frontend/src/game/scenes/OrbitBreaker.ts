import Phaser from "phaser";
import { BaseScene, HEIGHT, WIDTH } from "../BaseScene";
import { clamp } from "../dichoptic";

/** The comet (ball) is shown to the amblyopic eye, the paddle to the fellow eye. */
export class OrbitBreaker extends BaseScene {
  private paddle!: Phaser.GameObjects.Rectangle;
  private ball!: Phaser.GameObjects.Arc;
  private bricks: Phaser.GameObjects.Rectangle[] = [];
  private vx = 190;
  private vy = -200;

  protected setup() {
    this.paddle = this.add.rectangle(
      WIDTH / 2,
      HEIGHT - 35,
      140 - this.level * 10,
      16,
      this.color("fellow"),
    );
    this.ball = this.add.circle(
      WIDTH / 2,
      HEIGHT / 2,
      10,
      this.color("amblyopic"),
    );
    this.makeBricks();
  }

  private makeBricks() {
    for (let i = 0; i < 18; i++) {
      this.bricks.push(
        this.add.rectangle(
          115 + (i % 6) * 134,
          65 + Math.floor(i / 6) * 42,
          110,
          25,
          this.color(i % 2 ? "fellow" : "amblyopic"),
        ),
      );
    }
  }

  protected step(dt: number) {
    if (this.cursors?.left.isDown) this.pointer.x -= 520 * dt;
    if (this.cursors?.right.isDown) this.pointer.x += 520 * dt;
    const aim = this.aim;
    const half = this.paddle.width / 2;
    this.paddle.x = clamp(
      aim.source === "hand" ? aim.x : this.pointer.x,
      half,
      WIDTH - half,
    );
    this.pointer.x = clamp(this.pointer.x, half, WIDTH - half);
    const ball = this.ball;
    const speed = 1 + this.level * 0.13;
    ball.x += this.vx * dt * speed;
    ball.y += this.vy * dt * speed;
    if (ball.x < 10 || ball.x > WIDTH - 10) {
      this.vx *= -1;
      ball.x = clamp(ball.x, 10, WIDTH - 10);
    }
    if (ball.y < 10) {
      this.vy = Math.abs(this.vy);
      ball.y = 10;
    }
    if (
      this.vy > 0 &&
      ball.y > this.paddle.y - 18 &&
      ball.y < this.paddle.y + 16 &&
      Math.abs(ball.x - this.paddle.x) < half + 8
    ) {
      this.vy = -Math.abs(this.vy);
      this.vx = (ball.x - this.paddle.x) * 5;
      this.record(true, ball.x, ball.y);
    }
    if (ball.y > HEIGHT + 10) {
      this.record(false, ball.x, HEIGHT - 1);
      ball.setPosition(WIDTH / 2, HEIGHT / 2);
      this.vy = -200;
    }
    const index = this.bricks.findIndex(
      (b) =>
        Math.abs(ball.x - b.x) < b.width / 2 + 9 &&
        Math.abs(ball.y - b.y) < b.height / 2 + 9,
    );
    if (index >= 0) {
      this.bricks[index].destroy();
      this.bricks.splice(index, 1);
      this.vy *= -1;
      this.record(true, ball.x, ball.y);
    }
    if (!this.bricks.length) this.makeBricks();
  }
}
