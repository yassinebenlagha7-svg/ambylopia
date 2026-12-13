import Phaser from "phaser";
import type { Calibration, GameId, GameResult } from "./api";
import type { HandInput } from "./vision";

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const gameScore = (hits: number, difficulty: number) =>
  hits * 10 * difficulty;

const WIDTH = 900;
const HEIGHT = 500;
const DEFAULT_LENGTH = 60;

export interface GameOptions {
  game: GameId;
  difficulty: number;
  calibration: Calibration;
  hand: { current: HandInput };
  onTick: (score: number, seconds: number) => void;
  onFinish: (result: GameResult) => void;
  config?: Record<string, any>;
}

class DichopticPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  calibration: Calibration;
  constructor(game: Phaser.Game, calibration: Calibration) {
    super({
      game,
      renderTarget: true,
      fragShader: `precision mediump float;
      uniform sampler2D uMainSampler; varying vec2 outTexCoord;
      uniform float redGain; uniform float greenGain; uniform float blueGain; uniform float cyanGain;
      void main() { vec4 c = texture2D(uMainSampler, outTexCoord);
        gl_FragColor = vec4(c.r * redGain, c.g * greenGain, c.b * blueGain, c.a); }`,
    });
    this.calibration = calibration;
  }
  onPreRender() {
    this.set1f("redGain", this.calibration.red_gain || this.calibration.red || 1.0);
    this.set1f("greenGain", this.calibration.green_gain || 1.0);
    this.set1f("blueGain", this.calibration.blue_gain || this.calibration.blue || this.calibration.cyan_gain || 1.0);
    this.set1f("cyanGain", this.calibration.cyan_gain || this.calibration.blue || 1.0);
  }
}

export abstract class BaseGameScene extends Phaser.Scene {
  options: GameOptions;
  hits = 0;
  attempts = 0;
  elapsed = 0;
  finished = false;
  paused = false;
  reactions: number[] = [];
  protected red = 0xff0000;
  protected green = 0x00ff00;
  protected blue = 0x00ffff;
  protected yellow = 0xffff00;

  constructor(key: string, options: GameOptions) {
    super(key);
    this.options = options;
  }

  create() {
    if (this.options.calibration.swap_channels) {
      [this.red, this.blue] = [this.blue, this.red];
    }
    this.cameras.main.setBackgroundColor("#080e1a");
    this.setupDichopticPipeline();
    this.setupInput();
    this.createGrid();
  }

  setupDichopticPipeline() {
    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      const calibration = this.options.calibration;
      class ConfiguredPipeline extends DichopticPipeline {
        constructor(game: Phaser.Game) {
          super(game, calibration);
        }
      }
      this.game.renderer.pipelines.addPostPipeline("Dichoptic", ConfiguredPipeline);
      this.cameras.main.setPostPipeline("Dichoptic");
    }
  }

  createGrid() {
    const graphics = this.add.graphics();
    graphics.lineStyle(1, 0x152233, 0.7);
    for (let x = 0; x < WIDTH; x += 50) graphics.lineBetween(x, 0, x, HEIGHT);
    for (let y = 0; y < HEIGHT; y += 50) graphics.lineBetween(0, y, WIDTH, y);
  }

  setupInput() {
    this.input.keyboard?.addCapture(["SPACE", "UP", "DOWN", "LEFT", "RIGHT", "ESC"]);
    this.events.once("shutdown", () => this.input.keyboard?.removeAllListeners());
  }

  update(_time: number, delta: number) {
    if (this.finished || this.paused) return;
    const dt = Math.min(delta / 1000, 0.05);
    this.elapsed += dt;
    this.handleHandInput();
    this.handleKeyboardInput(dt);
    this.gameLoop(dt);
    this.options.onTick(
      gameScore(this.hits, this.options.difficulty),
      Math.max(0, Math.ceil((this.options.config?.duration || DEFAULT_LENGTH) - this.elapsed)),
    );
    if (this.elapsed >= (this.options.config?.duration || DEFAULT_LENGTH)) this.finish("completed");
  }

  abstract handleHandInput(): void;
  abstract handleKeyboardInput(dt: number): void;
  abstract gameLoop(dt: number): void;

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
      metrics: this.getMetrics(),
    });
  }

  getMetrics(): Record<string, any> {
    return {
      accuracy: this.attempts > 0 ? this.hits / this.attempts : 0,
      avg_reaction_ms: this.reactions.length
        ? this.reactions.reduce((a, b) => a + b, 0) / this.reactions.length
        : 0,
    };
  }
}

export class StarCatcherScene extends BaseGameScene {
  paddle!: Phaser.GameObjects.Rectangle;
  cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  stars: { object: Phaser.GameObjects.Star; born: number }[] = [];
  nextStar = 0;

  constructor(options: GameOptions) {
    super("star-catcher", options);
  }

  create() {
    super.create();
    this.paddle = this.add
      .rectangle(
        WIDTH / 2,
        HEIGHT - 35,
        135 - this.options.difficulty * 8,
        16,
        this.blue,
      )
      .setStrokeStyle(2, this.blue);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      if (!this.paused) this.paddle.x = clamp(pointer.x, 60, WIDTH - 60);
    });
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (!this.paused) this.paddle.x = clamp(pointer.x, 60, WIDTH - 60);
    });
  }

  handleHandInput() {
    const hand = this.options.hand.current;
    if (hand.active) this.paddle.x = clamp(hand.x * WIDTH, this.paddle.width / 2, WIDTH - this.paddle.width / 2);
  }

  handleKeyboardInput(dt: number) {
    if (this.cursors.left.isDown) this.paddle.x -= 500 * dt;
    if (this.cursors.right.isDown) this.paddle.x += 500 * dt;
    this.paddle.x = clamp(this.paddle.x, this.paddle.width / 2, WIDTH - this.paddle.width / 2);
  }

  gameLoop(dt: number) {
    if (this.elapsed >= this.nextStar) {
      this.nextStar = this.elapsed + 1.4 - this.options.difficulty * 0.12;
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
}

export class OrbitBreakerScene extends BaseGameScene {
  paddle!: Phaser.GameObjects.Rectangle;
  cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  ball?: Phaser.GameObjects.Arc;
  vx = 190;
  vy = -200;
  bricks: Phaser.GameObjects.Rectangle[] = [];

  constructor(options: GameOptions) {
    super("orbit-breaker", options);
  }

  create() {
    super.create();
    this.paddle = this.add
      .rectangle(
        WIDTH / 2,
        HEIGHT - 35,
        135 - this.options.difficulty * 8,
        16,
        this.blue,
      )
      .setStrokeStyle(2, this.blue);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      if (!this.paused) this.paddle.x = clamp(pointer.x, 60, WIDTH - 60);
    });
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (!this.paused) this.paddle.x = clamp(pointer.x, 60, WIDTH - 60);
    });
    this.ball = this.add.circle(WIDTH / 2, HEIGHT / 2, 10, this.red);
    this.makeBricks();
  }

  makeBricks() {
    this.bricks.forEach((b) => b.destroy());
    this.bricks = [];
    const rows = 3 + Math.min(this.options.difficulty, 3);
    for (let i = 0; i < rows * 6; i++)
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

  handleHandInput() {
    const hand = this.options.hand.current;
    if (hand.active) this.paddle.x = clamp(hand.x * WIDTH, this.paddle.width / 2, WIDTH - this.paddle.width / 2);
  }

  handleKeyboardInput(dt: number) {
    if (this.cursors.left.isDown) this.paddle.x -= 500 * dt;
    if (this.cursors.right.isDown) this.paddle.x += 500 * dt;
    this.paddle.x = clamp(this.paddle.x, this.paddle.width / 2, WIDTH - this.paddle.width / 2);
  }

  gameLoop(dt: number) {
    const ball = this.ball!;
    const speed = 1 + this.options.difficulty * 0.12;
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
}

export class PatternPairsScene extends BaseGameScene {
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

  constructor(options: GameOptions) {
    super("pattern-pairs", options);
  }

  create() {
    super.create();
    this.makeTiles();
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => {
      if (this.paused || this.finished) return;
      if (event.code === "ArrowRight") this.selected = (this.selected + 1) % 12;
      if (event.code === "ArrowLeft") this.selected = (this.selected + 11) % 12;
      if (event.code === "ArrowDown") this.selected = (this.selected + 4) % 12;
      if (event.code === "ArrowUp") this.selected = (this.selected + 8) % 12;
      if (event.code === "Space" || event.code === "Enter") this.choose(this.selected);
      this.highlight();
    });
  }

  makeTiles() {
    this.tiles.forEach((t) => {
      t.box.destroy();
      t.symbol.destroy();
    });
    this.tiles = [];
    this.first = -1;
    const values = Phaser.Utils.Array.Shuffle([0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5]);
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

  handleHandInput() {
    const hand = this.options.hand.current;
    if (hand.active) {
      this.selected =
        clamp(Math.floor((hand.x * WIDTH - 90) / 180), 0, 3) +
        4 * clamp(Math.floor((hand.y * HEIGHT - 40) / 140), 0, 2);
      if (hand.pinch && !this.lastPinch) this.choose(this.selected);
      this.lastPinch = hand.pinch;
      this.highlight();
    }
  }

  handleKeyboardInput() {}

  gameLoop() {}
}

export class CosmicCollectorScene extends BaseGameScene {
  collector!: Phaser.GameObjects.Rectangle;
  cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  crystals: { object: Phaser.GameObjects.Rectangle; born: number; value: number }[] = [];
  nextCrystal = 0;

  constructor(options: GameOptions) {
    super("cosmic-collector", options);
  }

  create() {
    super.create();
    this.collector = this.add
      .rectangle(WIDTH / 2, HEIGHT - 40, 100 - this.options.difficulty * 5, 20, this.green)
      .setStrokeStyle(2, this.green);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      if (!this.paused) this.collector.x = clamp(pointer.x, 50, WIDTH - 50);
    });
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (!this.paused) this.collector.x = clamp(pointer.x, 50, WIDTH - 50);
    });
  }

  handleHandInput() {
    const hand = this.options.hand.current;
    if (hand.active) this.collector.x = clamp(hand.x * WIDTH, this.collector.width / 2, WIDTH - this.collector.width / 2);
  }

  handleKeyboardInput(dt: number) {
    if (this.cursors.left.isDown) this.collector.x -= 550 * dt;
    if (this.cursors.right.isDown) this.collector.x += 550 * dt;
    this.collector.x = clamp(this.collector.x, this.collector.width / 2, WIDTH - this.collector.width / 2);
  }

  gameLoop(dt: number) {
    const spawnRate = 0.8 + this.options.difficulty * 0.15;
    if (this.elapsed >= this.nextCrystal) {
      this.nextCrystal = this.elapsed + 1.2 - spawnRate * 0.15;
      this.crystals.push({
        object: this.add.rectangle(
          Phaser.Math.Between(30, WIDTH - 30),
          -15,
          20,
          20,
          Phaser.Math.Between(0, 1) ? this.yellow : this.red,
        ),
        born: this.elapsed,
        value: 1,
      });
    }
    this.crystals = this.crystals.filter((crystal) => {
      crystal.object.y += (100 + this.options.difficulty * 20) * dt;
      crystal.object.rotation += dt * 0.3;
      const caught =
        Math.abs(crystal.object.y - this.collector.y) < 25 &&
        Math.abs(crystal.object.x - this.collector.x) < this.collector.width / 2 + 15;
      if (caught || crystal.object.y > HEIGHT + 20) {
        this.attempts++;
        if (caught) {
          this.hits++;
          this.reactions.push((this.elapsed - crystal.born) * 1000);
        }
        crystal.object.destroy();
        return false;
      }
      return true;
    });
  }
}

export class NebulaNavigatorScene extends BaseGameScene {
  ship!: Phaser.GameObjects.Triangle;
  cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  walls: Phaser.GameObjects.Rectangle[] = [];
  scrollY = 0;
  pathX = WIDTH / 2;
  pathWidth = 120;

  constructor(options: GameOptions) {
    super("nebula-navigator", options);
  }

  create() {
    super.create();
    this.ship = this.add.triangle(WIDTH / 2, HEIGHT - 80, 0, -20, -15, 15, 15, 15, this.green);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.generatePath();
  }

  generatePath() {
    this.walls.forEach((w) => w.destroy());
    this.walls = [];
    for (let i = 0; i < 10; i++) {
      const y = -i * 60 + this.scrollY;
      const leftX = this.pathX - this.pathWidth / 2;
      const rightX = this.pathX + this.pathWidth / 2;
      this.walls.push(this.add.rectangle(leftX - 50, y, 100, 70, 0x142033).setStrokeStyle(2, 0x35465b));
      this.walls.push(this.add.rectangle(rightX + 50, y, 100, 70, 0x142033).setStrokeStyle(2, 0x35465b));
    }
  }

  handleHandInput() {
    const hand = this.options.hand.current;
    if (hand.active) this.ship.x = clamp(hand.x * WIDTH, 20, WIDTH - 20);
  }

  handleKeyboardInput(dt: number) {
    if (this.cursors.left.isDown) this.ship.x -= 400 * dt;
    if (this.cursors.right.isDown) this.ship.x += 400 * dt;
    if (this.cursors.up.isDown) this.ship.y -= 400 * dt;
    if (this.cursors.down.isDown) this.ship.y += 400 * dt;
    this.ship.x = clamp(this.ship.x, 20, WIDTH - 20);
    this.ship.y = clamp(this.ship.y, 20, HEIGHT - 20);
  }

  gameLoop(dt: number) {
    const speed = 100 + this.options.difficulty * 20;
    this.scrollY += speed * dt;
    this.ship.y -= speed * dt * 0.5;

    this.walls.forEach((wall) => {
      wall.y += speed * dt;
    });

    if (this.scrollY >= 60) {
      this.scrollY -= 60;
      this.pathX += Phaser.Math.Between(-60, 60);
      this.pathX = clamp(this.pathX, this.pathWidth / 2 + 50, WIDTH - this.pathWidth / 2 - 50);
      const y = -60 + this.scrollY;
      const leftX = this.pathX - this.pathWidth / 2;
      const rightX = this.pathX + this.pathWidth / 2;
      this.walls.push(this.add.rectangle(leftX - 50, y, 100, 70, 0x142033).setStrokeStyle(2, 0x35465b));
      this.walls.push(this.add.rectangle(rightX + 50, y, 100, 70, 0x142033).setStrokeStyle(2, 0x35465b));
    }

    this.walls = this.walls.filter((wall) => {
      if (wall.y > HEIGHT + 50) {
        wall.destroy();
        return false;
      }
      const hit =
        Math.abs(this.ship.x - wall.x) < wall.width / 2 + 15 &&
        Math.abs(this.ship.y - wall.y) < wall.height / 2 + 15;
      if (hit) {
        this.attempts++;
        this.finish("abandoned");
        return false;
      }
      return true;
    });

    this.attempts++;
    if (this.elapsed > 1) this.hits++;
  }
}

export class PrismPuzzlerScene extends BaseGameScene {
  prisms: { object: Phaser.GameObjects.Triangle; rotation: number; targetRotation: number; color: number }[] = [];
  selectedIndex = 0;
  sequence: number[] = [];
  playerSequence: number[] = [];
  showingSequence = false;
  sequenceStep = 0;
  sequenceTimer = 0;
  cursors!: Phaser.Types.Input.Keyboard.CursorKeys;

  constructor(options: GameOptions) {
    super("prism-puzzler", options);
  }

  create() {
    super.create();
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.setupPrisms();
    this.generateSequence();
  }

  setupPrisms() {
    const count = 3 + Math.min(this.options.difficulty, 4);
    for (let i = 0; i < count; i++) {
      const x = 150 + i * (WIDTH - 300) / (count - 1);
      const prism = this.add.triangle(x, HEIGHT / 2, 0, -40, -35, 35, 35, 35, this.blue);
      this.prisms.push({
        object: prism,
        rotation: 0,
        targetRotation: 0,
        color: this.blue,
      });
    }
  }

  generateSequence() {
    this.sequence = Phaser.Utils.Array.Shuffle(
      Array.from({ length: this.prisms.length }, (_, i) => i)
    ).slice(0, 3 + Math.min(this.options.difficulty, 3));
    this.showingSequence = true;
    this.sequenceStep = 0;
    this.sequenceTimer = 0;
  }

  handleHandInput() {
    const hand = this.options.hand.current;
    if (hand.active) {
      this.selectedIndex = clamp(Math.floor(hand.x * this.prisms.length), 0, this.prisms.length - 1);
      if (hand.pinch && !this.lastPinch) this.rotateSelected();
      this.lastPinch = hand.pinch;
    }
  }

  lastPinch = false;

  handleKeyboardInput() {
    if (Phaser.Input.Keyboard.JustDown(this.cursors!.left)) this.selectedIndex = (this.selectedIndex - 1 + this.prisms.length) % this.prisms.length;
    if (Phaser.Input.Keyboard.JustDown(this.cursors!.right)) this.selectedIndex = (this.selectedIndex + 1) % this.prisms.length;
    if (Phaser.Input.Keyboard.JustDown(this.cursors!.up)) this.rotateSelected();
  }

  rotateSelected() {
    if (this.showingSequence) return;
    const prism = this.prisms[this.selectedIndex];
    prism.targetRotation += 90;
    this.attempts++;
  }

  gameLoop(dt: number) {
    if (this.showingSequence) {
      this.sequenceTimer += dt;
      if (this.sequenceTimer > 1.0) {
        this.sequenceTimer = 0;
        if (this.sequenceStep < this.sequence.length) {
          const idx = this.sequence[this.sequenceStep];
          this.prisms[idx].targetRotation += 90;
          this.sequenceStep++;
        } else {
          this.showingSequence = false;
        }
      }
    }

    this.prisms.forEach((prism, i) => {
      const diff = prism.targetRotation - prism.rotation;
      if (Math.abs(diff) > 1) {
        prism.rotation += diff * 0.1;
        prism.object.rotation = Phaser.Math.DegToRad(prism.rotation);
      } else if (!this.showingSequence && prism.rotation % 90 === 0 && prism.targetRotation !== prism.rotation) {
        prism.rotation = prism.targetRotation;
        prism.object.rotation = Phaser.Math.DegToRad(prism.rotation);
        this.checkMatch(i);
      }
    });
  }

  checkMatch(index: number) {
    if (this.playerSequence.length === 0 || this.playerSequence[this.playerSequence.length - 1] !== index) {
      this.playerSequence.push(index);
      if (this.playerSequence.length === this.sequence.length) {
        const correct = this.playerSequence.every((v, i) => v === this.sequence[i]);
        if (correct) {
          this.hits++;
          this.playerSequence = [];
          this.generateSequence();
        } else {
          this.playerSequence = [];
          this.time.delayedCall(500, () => this.generateSequence());
        }
      }
    }
  }
}

export class AuroraArcherScene extends BaseGameScene {
  archer!: Phaser.GameObjects.Triangle;
  cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  targets: { object: Phaser.GameObjects.Circle; vx: number; born: number }[] = [];
  nextTarget = 0;
  aiming = false;
  aimAngle = -Math.PI / 2;
  arrow?: Phaser.GameObjects.Line;
  lastSpace = false;

  constructor(options: GameOptions) {
    super("aurora-archer", options);
  }

  create() {
    super.create();
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.archer = this.add.triangle(WIDTH / 2, HEIGHT - 50, 0, -20, -15, 10, 15, 10, this.red);
  }

  handleHandInput() {
    const hand = this.options.hand.current;
    if (hand.active) {
      const dx = hand.x * WIDTH - this.archer.x;
      const dy = hand.y * HEIGHT - this.archer.y;
      this.aimAngle = Math.atan2(dy, dx);
      if (hand.pinch && !this.lastPinch) this.shoot();
      this.lastPinch = hand.pinch;
    }
  }

  lastPinch = false;

  handleKeyboardInput() {
    if (this.cursors.left.isDown) this.aimAngle -= 0.05;
    if (this.cursors.right.isDown) this.aimAngle += 0.05;
    this.aimAngle = clamp(this.aimAngle, -Math.PI * 0.9, -Math.PI * 0.1);
    if (Phaser.Input.Keyboard.JustDown(this.cursors.space)) this.shoot();
  }

  shoot() {
    if (this.arrow) return;
    this.arrow = this.add.line(
      this.archer.x,
      this.archer.y,
      0,
      0,
      Math.cos(this.aimAngle) * 400,
      Math.sin(this.aimAngle) * 400,
      this.yellow,
    ).setLineWidth(3);
    this.attempts++;
  }

  gameLoop(dt: number) {
    if (this.arrow) {
      const line = this.arrow.geom as Phaser.Geom.Line;
      line.x1 += Math.cos(this.aimAngle) * 800 * dt;
      line.y1 += Math.sin(this.aimAngle) * 800 * dt;
      this.arrow.setTo(this.archer.x, this.archer.y, line.x1, line.y1);

      this.targets.forEach((target, i) => {
        const dx = target.object.x - line.x1;
        const dy = target.object.y - line.y1;
        if (Math.hypot(dx, dy) < 20) {
          this.hits++;
          target.object.destroy();
          this.targets.splice(i, 1);
          this.arrow.destroy();
          this.arrow = undefined;
        }
      });

      if (line.x1 < 0 || line.x1 > WIDTH || line.y1 < 0 || line.y1 > HEIGHT) {
        this.arrow.destroy();
        this.arrow = undefined;
      }
    }

    const spawnRate = 1.5 + this.options.difficulty * 0.3;
    if (this.elapsed >= this.nextTarget) {
      this.nextTarget = this.elapsed + 2.0 / spawnRate;
      const x = Phaser.Math.Between(50, WIDTH - 50);
      const y = Phaser.Math.Between(50, HEIGHT / 2);
      const vx = Phaser.Math.Between(-50, 50);
      this.targets.push({
        object: this.add.circle(x, y, 20, this.red),
        vx,
        born: this.elapsed,
      });
    }

    this.targets.forEach((target) => {
      target.object.x += target.vx * dt;
      if (target.object.x < 30 || target.object.x > WIDTH - 30) target.vx *= -1;
    });

    this.targets = this.targets.filter((target) => {
      if (target.object.y > HEIGHT + 30) {
        target.object.destroy();
        return false;
      }
      return true;
    });
  }
}

export class GalaxyGardenerScene extends BaseGameScene {
  plants: { object: Phaser.GameObjects.Container; stage: number; watered: boolean; x: number; y: number }[] = [];
  cursor!: Phaser.GameObjects.Rectangle;
  cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  selectedIndex = 0;
  watering = false;
  lastSpace = false;

  constructor(options: GameOptions) {
    super("galaxy-gardener", options);
  }

  create() {
    super.create();
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.cursor = this.add.rectangle(0, 0, 50, 50, 0x00ff00, 0.3).setStrokeStyle(2, 0x00ff00);
    this.setupGarden();
  }

  setupGarden() {
    const cols = 4;
    const rows = 3;
    const spacingX = WIDTH / (cols + 1);
    const spacingY = HEIGHT / (rows + 1);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = spacingX * (col + 1);
        const y = spacingY * (row + 1);
        const container = this.add.container(x, y);
        const pot = this.add.rectangle(0, 40, 40, 30, 0x8b4513).setStrokeStyle(2, 0x654321);
        container.add(pot);
        this.plants.push({ object: container, stage: 0, watered: false, x, y });
      }
    }
    this.updateCursor();
  }

  updateCursor() {
    const plant = this.plants[this.selectedIndex];
    if (plant) {
      this.cursor.setPosition(plant.x, plant.y - 30);
    }
  }

  handleHandInput() {
    const hand = this.options.hand.current;
    if (hand.active) {
      this.selectedIndex = clamp(Math.floor(hand.x * this.plants.length), 0, this.plants.length - 1);
      if (hand.pinch && !this.lastPinch) this.waterPlant();
      this.lastPinch = hand.pinch;
      this.updateCursor();
    }
  }

  lastPinch = false;

  handleKeyboardInput() {
    if (Phaser.Input.Keyboard.JustDown(this.cursors!.left)) this.selectedIndex = (this.selectedIndex - 1 + this.plants.length) % this.plants.length;
    if (Phaser.Input.Keyboard.JustDown(this.cursors!.right)) this.selectedIndex = (this.selectedIndex + 1) % this.plants.length;
    if (Phaser.Input.Keyboard.JustDown(this.cursors!.up)) this.selectedIndex = (this.selectedIndex - 4 + this.plants.length) % this.plants.length;
    if (Phaser.Input.Keyboard.JustDown(this.cursors!.down)) this.selectedIndex = (this.selectedIndex + 4) % this.plants.length;
    if (Phaser.Input.Keyboard.JustDown(this.cursors!.space)) this.waterPlant();
    this.updateCursor();
  }

  waterPlant() {
    const plant = this.plants[this.selectedIndex];
    if (plant.stage < 3 && !plant.watered) {
      plant.watered = true;
      this.attempts++;
      this.growPlant(plant);
    }
  }

  growPlant(plant: typeof this.plants[0]) {
    plant.stage++;
    plant.object.removeAll(true);
    const pot = this.add.rectangle(0, 40, 40, 30, 0x8b4513).setStrokeStyle(2, 0x654321);
    plant.object.add(pot);
    if (plant.stage >= 1) {
      const stem = this.add.rectangle(0, 20, 4, 40, 0x228b22);
      plant.object.add(stem);
    }
    if (plant.stage >= 2) {
      const leaves = this.add.circle(0, 10, 15, 0x228b22);
      plant.object.add(leaves);
    }
    if (plant.stage >= 3) {
      const flower = this.add.circle(0, -10, 12, [0xff69b4, 0xffd700, 0x00ffff][Math.floor(Math.random() * 3)]);
      plant.object.add(flower);
      this.hits++;
      plant.watered = false;
      this.time.delayedCall(3000, () => {
        if (!this.finished) plant.watered = false;
      });
    }
    plant.object.add(this.add.text(0, 60, `Stage ${plant.stage}`, { fontSize: "12px", color: "#ffffff" }).setOrigin(0.5));
  }

  gameLoop() {}
}

export class MeteorMatcherScene extends BaseGameScene {
  sequence: number[] = [];
  playerSequence: number[] = [];
  showingSequence = false;
  sequenceStep = 0;
  sequenceTimer = 0;
  meteors: Phaser.GameObjects.Circle[] = [];
  colors = [0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff];

  constructor(options: GameOptions) {
    super("meteor-matcher", options);
  }

  create() {
    super.create();
    this.setupMeteors();
    this.generateSequence();
  }

  setupMeteors() {
    const count = 4 + Math.min(this.options.difficulty, 2);
    for (let i = 0; i < count; i++) {
      const x = 150 + i * (WIDTH - 300) / (count - 1);
      const meteor = this.add.circle(x, HEIGHT / 2, 40, 0x333333).setStrokeStyle(3, 0xffffff).setInteractive();
      meteor.on("pointerdown", () => this.playerPress(i));
      this.meteors.push(meteor);
    }
  }

  generateSequence() {
    const length = 4 + Math.min(this.options.difficulty, 3);
    this.sequence = Array.from({ length }, () => Math.floor(Math.random() * this.meteors.length));
    this.showingSequence = true;
    this.sequenceStep = 0;
    this.sequenceTimer = 0;
    this.playerSequence = [];
  }

  handleHandInput() {}

  handleKeyboardInput() {
    this.meteors.forEach((_, i) => {
      if (Phaser.Input.Keyboard.JustDown(this.input.keyboard!.addKey(i + 1))) {
        this.playerPress(i);
      }
    });
  }

  playerPress(index: number) {
    if (this.showingSequence) return;
    this.meteors[index].setFillStyle(0xffffff);
    this.time.delayedCall(200, () => this.meteors[index].setFillStyle(0x333333));
    this.playerSequence.push(index);
    this.attempts++;

    if (this.playerSequence.length === this.sequence.length) {
      const correct = this.playerSequence.every((v, i) => v === this.sequence[i]);
      if (correct) this.hits++;
      this.time.delayedCall(1000, () => this.generateSequence());
    }
  }

  gameLoop(dt: number) {
    if (this.showingSequence) {
      this.sequenceTimer += dt;
      if (this.sequenceTimer > 0.8) {
        this.sequenceTimer = 0;
        if (this.sequenceStep < this.sequence.length) {
          const idx = this.sequence[this.sequenceStep];
          this.meteors[idx].setFillStyle(this.colors[idx % this.colors.length]);
          this.time.delayedCall(400, () => this.meteors[idx].setFillStyle(0x333333));
          this.sequenceStep++;
        } else {
          this.showingSequence = false;
        }
      }
    }
  }
}

export class StellarSymphonyScene extends BaseGameScene {
  notes: { object: Phaser.GameObjects.Rectangle; time: number; lane: number; hit: boolean }[] = [];
  lanes: Phaser.GameObjects.Rectangle[] = [];
  laneKeys = [Phaser.Input.Keyboard.KeyCodes.D, Phaser.Input.Keyboard.KeyCodes.F, Phaser.Input.Keyboards.KeyCodes.J, Phaser.Input.Keyboard.KeyCodes.K];
  nextNote = 0;
  bpm = 100;
  songPosition = 0;
  cursors!: Phaser.Types.Input.Keyboard.CursorKeys;

  constructor(options: GameOptions) {
    super("stellar-symphony", options);
  }

  create() {
    super.create();
    this.bpm = 80 + this.options.difficulty * 10;
    this.setupLanes();
    this.generateChart();
  }

  setupLanes() {
    const laneCount = 4;
    const laneWidth = 60;
    const startX = (WIDTH - laneCount * laneWidth) / 2;
    for (let i = 0; i < laneCount; i++) {
      const x = startX + i * laneWidth + laneWidth / 2;
      const lane = this.add.rectangle(x, HEIGHT - 50, laneWidth - 10, 80, 0x222222).setStrokeStyle(2, 0x444444);
      this.lanes.push(lane);
      const keyText = this.add.text(x, HEIGHT - 10, ["D", "F", "J", "K"][i], { fontSize: "16px", color: "#ffffff" }).setOrigin(0.5);
    }
  }

  generateChart() {
    const duration = this.options.config?.duration || 60;
    const noteInterval = 60000 / this.bpm;
    const notesPerMeasure = 4;
    for (let measure = 0; measure < duration / (noteInterval * notesPerMeasure / 1000); measure++) {
      for (let beat = 0; beat < notesPerMeasure; beat++) {
        if (Math.random() < 0.3 + this.options.difficulty * 0.05) {
          const lane = Math.floor(Math.random() * 4);
          const time = measure * notesPerMeasure * noteInterval + beat * noteInterval;
          this.notes.push({
            object: this.add.rectangle(this.lanes[lane].x, -50, 50, 30, 0xffd700).setStrokeStyle(2, 0xffaa00),
            time,
            lane,
            hit: false,
          });
        }
      }
    }
    this.notes.sort((a, b) => a.time - b.time);
  }

  handleHandInput() {}

  handleKeyboardInput() {
    this.laneKeys.forEach((key, i) => {
      if (Phaser.Input.Keyboard.JustDown(this.input.keyboard!.addKey(key))) {
        this.checkHit(i);
      }
    });
  }

  checkHit(lane: number) {
    const now = this.songPosition;
    const hitWindow = 100;
    for (const note of this.notes) {
      if (!note.hit && note.lane === lane && Math.abs(note.time - now) < hitWindow) {
        note.hit = true;
        note.object.destroy();
        this.hits++;
        this.attempts++;
        this.reactions.push(Math.abs(note.time - now));
        return;
      }
    }
    this.attempts++;
  }

  gameLoop(dt: number) {
    this.songPosition += dt * 1000;

    this.notes.forEach((note) => {
      if (!note.hit) {
        const progress = (this.songPosition - note.time + 2000) / 2000;
        note.object.y = Phaser.Math.Linear(-50, HEIGHT - 100, progress);
        if (progress > 1.2) {
          note.hit = true;
          note.object.destroy();
          this.attempts++;
        }
      }
    });

    this.notes = this.notes.filter((n) => !n.hit);
  }
}

export function createGame(parent: HTMLElement, options: GameOptions) {
  let SceneClass: typeof BaseGameScene;
  switch (options.game) {
    case "star-catcher": SceneClass = StarCatcherScene; break;
    case "orbit-breaker": SceneClass = OrbitBreakerScene; break;
    case "pattern-pairs": SceneClass = PatternPairsScene; break;
    case "cosmic-collector": SceneClass = CosmicCollectorScene; break;
    case "nebula-navigator": SceneClass = NebulaNavigatorScene; break;
    case "prism-puzzler": SceneClass = PrismPuzzlerScene; break;
    case "aurora-archer": SceneClass = AuroraArcherScene; break;
    case "galaxy-gardener": SceneClass = GalaxyGardenerScene; break;
    case "meteor-matcher": SceneClass = MeteorMatcherScene; break;
    case "stellar-symphony": SceneClass = StellarSymphonyScene; break;
    default: SceneClass = StarCatcherScene;
  }
  const scene = new SceneClass(options);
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