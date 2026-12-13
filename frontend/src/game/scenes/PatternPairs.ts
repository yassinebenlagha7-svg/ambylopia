import Phaser from "phaser";
import { GridScene } from "./GridScene";
import { tileCenter } from "./grid";

const SYMBOLS = ["★", "●", "▲", "◆", "✚", "■"];

/**
 * Memory-free matching: each symbol appears twice, once for each eye, so a pair can
 * only be found by combining what the two eyes see.
 */
export class PatternPairs extends GridScene {
  private tiles: {
    symbol: Phaser.GameObjects.Text;
    value: number;
    matched: boolean;
  }[] = [];
  private first = -1;
  private lockUntil = 0;
  private shownAt = 0;

  protected setup() {
    this.buildGrid();
    this.deal();
  }

  private deal() {
    this.tiles.forEach((t) => t.symbol.destroy());
    this.first = -1;
    this.shownAt = this.elapsed;
    const values = Phaser.Utils.Array.Shuffle([
      0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5,
    ]);
    const seen = new Set<number>();
    this.tiles = values.map((value, index) => {
      const eye = seen.has(value) ? "fellow" : "amblyopic";
      seen.add(value);
      const { x, y } = tileCenter(index);
      const symbol = this.add
        .text(x, y, SYMBOLS[value], {
          fontSize: `${56 - this.level * 3}px`,
          color: this.cssColor(eye),
          fontFamily: "Arial, sans-serif",
        })
        .setOrigin(0.5);
      this.boxes[index].setFillStyle(this.color("both", 0.06));
      return { symbol, value, matched: false };
    });
    this.highlight();
  }

  protected highlight() {
    super.highlight();
    if (this.first >= 0)
      this.boxes[this.first]?.setStrokeStyle(5, this.color("both", 0.6));
  }

  protected choose(index: number) {
    const tile = this.tiles[index];
    if (
      !tile ||
      tile.matched ||
      index === this.first ||
      this.elapsed < this.lockUntil
    )
      return;
    if (this.first === -1) {
      this.first = index;
      return;
    }
    const other = this.tiles[this.first];
    const match = tile.value === other.value;
    const { x, y } = tileCenter(index);
    this.record(
      match,
      x,
      y,
      match ? (this.elapsed - this.shownAt) * 1000 : undefined,
    );
    if (match) {
      for (const i of [index, this.first]) {
        this.tiles[i].matched = true;
        this.tiles[i].symbol.setAlpha(0.15);
      }
      this.shownAt = this.elapsed;
    } else {
      this.lockUntil = this.elapsed + 0.35;
    }
    this.first = -1;
    if (this.tiles.every((t) => t.matched)) this.deal();
  }

  protected tick() {}
}
