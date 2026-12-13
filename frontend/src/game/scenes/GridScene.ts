import Phaser from "phaser";
import { BaseScene } from "../BaseScene";
import {
  COLS,
  ROWS,
  TILE_H,
  TILE_W,
  moveSelection,
  tileAt,
  tileCenter,
} from "./grid";

/** Base for tile games: keyboard, pointer and pinch selection over a 4 x 3 grid. */
export abstract class GridScene extends BaseScene {
  protected boxes: Phaser.GameObjects.Rectangle[] = [];
  protected selected = 0;
  private lastPinch = false;

  protected buildGrid() {
    for (let i = 0; i < COLS * ROWS; i++) {
      const { x, y } = tileCenter(i);
      const box = this.add
        .rectangle(x, y, TILE_W, TILE_H, this.color("both", 0.06))
        .setStrokeStyle(2, this.color("both", 0.25))
        .setInteractive({ useHandCursor: true });
      box.on("pointerdown", () => this.select(i, true));
      this.boxes.push(box);
    }
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => {
      if (this.paused || this.finished) return;
      if (event.code === "Space" || event.code === "Enter")
        this.select(this.selected, true);
      else this.select(moveSelection(this.selected, event.code), false);
    });
    this.highlight();
  }

  protected select(index: number, choose: boolean) {
    if (this.paused || this.finished) return;
    this.selected = index;
    if (choose) this.choose(index);
    this.highlight();
  }

  protected highlight() {
    this.boxes.forEach((box, i) =>
      box.setStrokeStyle(
        i === this.selected ? 5 : 2,
        this.color("both", i === this.selected ? 0.9 : 0.25),
      ),
    );
  }

  protected step(dt: number) {
    const hand = this.options.hand.current;
    if (hand.active) {
      const aim = this.aim;
      const index = tileAt(aim.x, aim.y);
      if (index !== this.selected) this.select(index, false);
      if (hand.pinch && !this.lastPinch) this.select(index, true);
      this.lastPinch = hand.pinch;
    }
    this.tick(dt);
  }

  protected abstract choose(index: number): void;
  protected abstract tick(dt: number): void;
}
