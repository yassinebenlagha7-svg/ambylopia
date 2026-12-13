import Phaser from "phaser";
import type { GameId } from "../api";
import { BACKGROUND, toCss } from "./dichoptic";
import { HEIGHT, WIDTH, type BaseScene, type GameOptions } from "./BaseScene";
import { CometTracker } from "./scenes/CometTracker";
import { GlowFinder } from "./scenes/GlowFinder";
import { OrbitBreaker } from "./scenes/OrbitBreaker";
import { PatternPairs } from "./scenes/PatternPairs";
import { StarCatcher } from "./scenes/StarCatcher";

export type { GameOptions } from "./BaseScene";

const SCENES: Record<GameId, new (options: GameOptions) => BaseScene> = {
  "star-catcher": StarCatcher,
  "orbit-breaker": OrbitBreaker,
  "pattern-pairs": PatternPairs,
  "glow-finder": GlowFinder,
  "comet-tracker": CometTracker,
};

export function createGame(parent: HTMLElement, options: GameOptions) {
  const scene = new SCENES[options.game](options);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: WIDTH,
    height: HEIGHT,
    backgroundColor: toCss(BACKGROUND),
    scene,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    audio: { noAudio: true },
    fps: { target: 60, forceSetTimeOut: false },
    render: { antialias: true },
    input: { activePointers: 2 },
    banner: false,
  });
  return { game, scene };
}
