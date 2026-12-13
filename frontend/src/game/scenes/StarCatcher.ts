import Phaser from "phaser";
import { BaseScene, HEIGHT, WIDTH } from "../BaseScene";
import { clamp } from "../dichoptic";

/** Stars fall for the amblyopic eye; the basket is seen by the fellow eye. */
export class StarCatcher extends BaseScene {
  private paddle!: Phaser.GameObjects.Rectangle;
  private stars: { object: Phaser.GameObjects.Star; born: number }[] = [];
  private nextStar = 0;

  protected setup() {
    this.paddle = this.add
      .rectangle(
        WIDTH / 2,
        HEIGHT - 35,
        140 - this.level * 10,
        16,
        this.color("fellow"),
      )
      .setStrokeStyle(2, this.color("fellow"));
  }

  protected step(dt: number) {
    const aim = this.aim;
    if (this.cursors?.left.isDown) this.pointer.x -= 520 * dt;
    if (this.cursors?.right.isDown) this.pointer.x += 520 * dt;
    const half = this.paddle.width / 2;
    this.paddle.x = clamp(
      aim.source === "hand" ? aim.x : this.pointer.x,
      half,
      WIDTH - half,
    );
    this.pointer.x = clamp(this.pointer.x, half, WIDTH - half);
    if (this.elapsed >= this.nextStar) {
      this.nextStar = this.elapsed + 1.4 - this.level * 0.14;
      const x = Phaser.Math.Between(35, WIDTH - 35);
      this.stars.push({
        object: this.add.star(x, -20, 5, 9, 20, this.color("amblyopic")),
        born: this.elapsed,
      });
    }
    this.stars = this.stars.filter((star) => {
      const s = star.object;
      s.y += (125 + this.level * 25) * dt;
      s.rotation += dt * 0.5;
      const caught =
        Math.abs(s.y - this.paddle.y) < 20 &&
        Math.abs(s.x - this.paddle.x) < half + 10;
      if (!caught && s.y <= HEIGHT + 20) return true;
      this.record(
        caught,
        s.x,
        Math.min(s.y, HEIGHT - 1),
        (this.elapsed - star.born) * 1000,
      );
      s.destroy();
      return false;
    });
  }
}
