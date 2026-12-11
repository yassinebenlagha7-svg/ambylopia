import Phaser from "phaser";
import type { Calibration, GameId, GameResult } from "./api";
import type { HandInput } from "./vision";

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
export const gameScore = (hits: number, difficulty: number) =>
  hits * 10 * difficulty;
const WIDTH = 900,
  HEIGHT = 500,
  LENGTH = 60;
export interface GameOptions {
  game: GameId;
  difficulty: number;
  calibration: Calibration;
  hand: { current: HandInput };
  onTick: (score: number, seconds: number) => void;
  onFinish: (result: GameResult) => void;
}

class DichopticPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  calibration: Calibration;
  constructor(game: Phaser.Game, calibration: Calibration) {
    super({
      game,
      renderTarget: true,
      fragShader: `precision mediump float;
      uniform sampler2D uMainSampler; varying vec2 outTexCoord;
      uniform float redGain; uniform float blueGain;
      void main() { vec4 c = texture2D(uMainSampler, outTexCoord);
        gl_FragColor = vec4(c.r * redGain, c.g * blueGain, c.b * blueGain, c.a); }`,
    });
    this.calibration = calibration;
  }
  onPreRender() {
    this.set1f("redGain", this.calibration.red);
    this.set1f("blueGain", this.calibration.blue);
  }
}

export class PlayScene extends Phaser.Scene {
  options: GameOptions;
  hits = 0;
  attempts = 0;
  elapsed = 0;
  finished = false;
  paused = false;
  paddle!: Phaser.GameObjects.Rectangle;
  cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  red = 0xff0000;
  blue = 0x00ffff;
  stars: { object: Phaser.GameObjects.Star; born: number }[] = [];
  nextStar = 0;
  ball?: Phaser.GameObjects.Arc;
  vx = 190;
  vy = -200;
  bricks: Phaser.GameObjects.Rectangle[] = [];
  tiles: {
    box: Phaser.GameObjects.Rectangle;
    symbol: Phaser.GameObjects.Text;
    value: number;
    matched: boolean;
  }[] = [];
  first = -1;
  selected = 0;
  lock = 0;
  lastPinch = false;
  reactions: number[] = [];
  constructor(options: GameOptions) {
    super("play");
    this.options = options;
  }
  create() {
    if (this.options.calibration.swap)
      [this.red, this.blue] = [this.blue, this.red];
    this.cameras.main.setBackgroundColor("#080e1a");
    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      const calibration = this.options.calibration;
      class ConfiguredPipeline extends DichopticPipeline {
        constructor(game: Phaser.Game) {
          super(game, calibration);
        }
      }
      this.game.renderer.pipelines.addPostPipeline(
        "Dichoptic",
        ConfiguredPipeline,
      );
      this.cameras.main.setPostPipeline("Dichoptic");
    }
    const graphics = this.add.graphics();
    graphics.lineStyle(1, 0x152233, 0.7);
    for (let x = 0; x < WIDTH; x += 50) graphics.lineBetween(x, 0, x, HEIGHT);
    for (let y = 0; y < HEIGHT; y += 50) graphics.lineBetween(0, y, WIDTH, y);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.input.keyboard?.addCapture(["SPACE", "UP", "DOWN", "LEFT", "RIGHT"]);
    if (this.options.game !== "pattern-pairs") {
      this.paddle = this.add
        .rectangle(
          WIDTH / 2,
          HEIGHT - 35,
          135 - this.options.difficulty * 10,
          16,
          this.blue,
        )
        .setStrokeStyle(2, this.blue);
      this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
        if (!this.paused) this.paddle.x = clamp(pointer.x, 60, WIDTH - 60);
      });
      this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        if (!this.paused) this.paddle.x = clamp(pointer.x, 60, WIDTH - 60);
      });
      if (this.options.game === "orbit-breaker") {
        this.ball = this.add.circle(WIDTH / 2, HEIGHT / 2, 10, this.red);
        this.makeBricks();
      }
    } else {
      this.makeTiles();
      this.input.keyboard?.on("keydown", (event: KeyboardEvent) => {
        if (this.paused || this.finished) return;
        if (event.code === "ArrowRight")
          this.selected = (this.selected + 1) % 12;
        if (event.code === "ArrowLeft")
          this.selected = (this.selected + 11) % 12;
        if (event.code === "ArrowDown")
          this.selected = (this.selected + 4) % 12;
        if (event.code === "ArrowUp") this.selected = (this.selected + 8) % 12;
        if (event.code === "Space" || event.code === "Enter")
          this.choose(this.selected);
        this.highlight();
      });
    }
    this.events.once("shutdown", () =>
      this.input.keyboard?.removeAllListeners(),
    );
  }
  makeBricks() {
    for (let i = 0; i < 18; i++)
      this.bricks.push(
        this.add
          .rectangle(
            115 + (i % 6) * 134,
            65 + Math.floor(i / 6) * 42,
            110,
            25,
            i % 2 ? this.blue : this.red,
          )
          .setStrokeStyle(1, 0xffffff, 0.3),
      );
  }
  makeTiles() {
    this.tiles.forEach((t) => {
      t.box.destroy();
      t.symbol.destroy();
    });
    this.tiles = [];
    this.first = -1;
    const values = Phaser.Utils.Array.Shuffle([
      0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5,
    ]);
    const seen = new Set<number>();
    values.forEach((value, index) => {
      const x = 180 + (index % 4) * 180,
        y = 110 + Math.floor(index / 4) * 140;
      const color = seen.has(value) ? this.blue : this.red;
      seen.add(value);
      const box = this.add
        .rectangle(x, y, 140, 105, 0x142033)
        .setStrokeStyle(2, 0x35465b)
        .setInteractive();
      const symbol = this.add
        .text(x, y, ["★", "●", "▲", "◆", "✚", "■"][value], {
          fontSize: "50px",
          color: `#${color.toString(16).padStart(6, "0")}`,
          fontFamily: "Arial",
        })
        .setOrigin(0.5);
      box.on("pointerdown", () => this.choose(index));
      this.tiles.push({ box, symbol, value, matched: false });
    });
    this.highlight();
  }
  highlight() {
    this.tiles.forEach((tile, i) =>
      tile.box.setStrokeStyle(
        i === this.selected || i === this.first ? 4 : 2,
        i === this.first ? 0xffdd77 : i === this.selected ? 0xffffff : 0x35465b,
      ),
    );
  }
  choose(index: number) {
    if (this.paused || this.finished || this.elapsed < this.lock) return;
    const tile = this.tiles[index];
    if (!tile || tile.matched || index === this.first) return;
    this.selected = index;
    if (this.first === -1) this.first = index;
    else {
      this.attempts++;
      if (tile.value === this.tiles[this.first].value) {
        this.hits++;
        tile.matched = true;
        this.tiles[this.first].matched = true;
        [tile, this.tiles[this.first]].forEach((t) => {
          t.symbol.setAlpha(0.12);
          t.box.setFillStyle(0x123a30);
        });
      } else {
        this.lock = this.elapsed + 0.3;
      }
      this.first = -1;
      if (this.tiles.every((t) => t.matched)) this.makeTiles();
    }
    this.highlight();
  }
  update(_time: number, delta: number) {
    if (this.finished || this.paused) return;
    const dt = Math.min(delta / 1000, 0.05);
    this.elapsed += dt;
    const hand = this.options.hand.current;
    if (this.options.game === "pattern-pairs") {
      if (hand.active) {
        this.selected =
          clamp(Math.floor((hand.x * WIDTH - 90) / 180), 0, 3) +
          4 * clamp(Math.floor((hand.y * HEIGHT - 40) / 140), 0, 2);
        if (hand.pinch && !this.lastPinch) this.choose(this.selected);
        this.lastPinch = hand.pinch;
        this.highlight();
      }
    } else {
      if (this.cursors.left.isDown) this.paddle.x -= 500 * dt;
      if (this.cursors.right.isDown) this.paddle.x += 500 * dt;
      if (hand.active) this.paddle.x = hand.x * WIDTH;
      this.paddle.x = clamp(
        this.paddle.x,
        this.paddle.width / 2,
        WIDTH - this.paddle.width / 2,
      );
      if (this.options.game === "star-catcher") this.updateStars(dt);
      else this.updateBall(dt);
    }
    this.options.onTick(
      gameScore(this.hits, this.options.difficulty),
      Math.max(0, Math.ceil(LENGTH - this.elapsed)),
    );
    if (this.elapsed >= LENGTH) this.finish("completed");
  }
  updateStars(dt: number) {
    if (this.elapsed >= this.nextStar) {
      this.nextStar = this.elapsed + 1.4 - this.options.difficulty * 0.14;
      this.stars.push({
        object: this.add.star(
          Phaser.Math.Between(35, WIDTH - 35),
          -20,
          5,
          9,
          20,
          this.red,
        ),
        born: this.elapsed,
      });
    }
    this.stars = this.stars.filter((star) => {
      star.object.y += (125 + this.options.difficulty * 25) * dt;
      star.object.rotation += dt * 0.5;
      const caught =
        Math.abs(star.object.y - this.paddle.y) < 20 &&
        Math.abs(star.object.x - this.paddle.x) < this.paddle.width / 2 + 10;
      if (caught || star.object.y > HEIGHT + 20) {
        this.attempts++;
        if (caught) {
          this.hits++;
          this.reactions.push((this.elapsed - star.born) * 1000);
        }
        star.object.destroy();
        return false;
      }
      return true;
    });
  }
  updateBall(dt: number) {
    const ball = this.ball!;
    const speed = 1 + this.options.difficulty * 0.13;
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
      Math.abs(ball.x - this.paddle.x) < this.paddle.width / 2 + 8
    ) {
      this.vy = -Math.abs(this.vy);
      this.vx = (ball.x - this.paddle.x) * 5;
      this.attempts++;
      this.hits++;
    }
    if (ball.y > HEIGHT + 10) {
      this.attempts++;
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
      this.hits++;
      this.attempts++;
    }
    if (!this.bricks.length) this.makeBricks();
  }
  finish(status: "completed" | "abandoned") {
    if (this.finished) return;
    this.finished = true;
    this.options.onFinish({
      hits: this.hits,
      attempts: this.attempts,
      duration_seconds: Math.max(1, Math.round(this.elapsed)),
      reaction_ms: this.reactions.length
        ? this.reactions.reduce((a, b) => a + b, 0) / this.reactions.length
        : 0,
      status,
    });
  }
}
export function createGame(parent: HTMLElement, options: GameOptions) {
  const scene = new PlayScene(options);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: WIDTH,
    height: HEIGHT,
    backgroundColor: "#080e1a",
    scene,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    audio: { noAudio: true },
    fps: { target: 60, forceSetTimeOut: false },
    render: { antialias: true },
    input: { activePointers: 2 },
  });
  return { game, scene };
}
