import { describe, expect, it } from "vitest";
import {
  BACKGROUND,
  channelFor,
  channelGains,
  eyeRgb,
  type DisplayParams,
} from "../src/game/dichoptic";
import { HeatmapRecorder, cellFor } from "../src/game/heatmap";
import { Staircase } from "../src/game/staircase";
import { moveSelection, tileAt, tileCenter } from "../src/game/scenes/grid";

const params: DisplayParams = {
  redGain: 1,
  cyanGain: 1,
  fellowChannel: "cyan",
  fellowContrast: 0.5,
};

describe("dichoptic colour model", () => {
  it("routes eyes to opposite channels and swaps with the fellow channel", () => {
    expect(channelFor("fellow", params)).toBe("cyan");
    expect(channelFor("amblyopic", params)).toBe("red");
    expect(channelFor("amblyopic", { ...params, fellowChannel: "red" })).toBe(
      "cyan",
    );
    expect(channelFor("both", params)).toBe("both");
  });

  it("keeps each eye's objects at background level in the other channel", () => {
    const red = eyeRgb("amblyopic", params);
    expect(red.r).toBe(255);
    expect([red.g, red.b]).toEqual([BACKGROUND.g, BACKGROUND.b]);
    const cyan = eyeRgb("fellow", params);
    expect(cyan.r).toBe(BACKGROUND.r);
    expect(cyan.g).toBeGreaterThan(BACKGROUND.g);
  });

  it("scales only the fellow channel by fellow-eye contrast", () => {
    const full = eyeRgb("fellow", { ...params, fellowContrast: 1 });
    const half = eyeRgb("fellow", params);
    expect(half.g - BACKGROUND.g).toBeCloseTo(
      (full.g - BACKGROUND.g) / 2,
      -0.5,
    );
    expect(eyeRgb("amblyopic", params)).toEqual(
      eyeRgb("amblyopic", { ...params, fellowContrast: 1 }),
    );
    expect(channelGains({ ...params, fellowContrast: 0 }).cyan).toBe(0.1);
  });

  it("applies calibration gains and per-object intensity", () => {
    const dimmed = eyeRgb("amblyopic", { ...params, redGain: 0.5 });
    expect(dimmed.r).toBe(
      Math.round(BACKGROUND.r + (255 - BACKGROUND.r) * 0.5),
    );
    expect(eyeRgb("amblyopic", params, 0)).toEqual(BACKGROUND);
  });
});

describe("spatial heatmap", () => {
  it("bins positions into a clamped 4 x 3 grid", () => {
    expect(cellFor(0, 0, 900, 500)).toBe(0);
    expect(cellFor(899, 499, 900, 500)).toBe(11);
    expect(cellFor(2000, -5, 900, 500)).toBe(3);
    const recorder = new HeatmapRecorder(900, 500);
    recorder.record(true, 10, 10);
    recorder.record(false, 890, 490);
    expect(recorder.toJSON().hits[0]).toBe(1);
    expect(recorder.toJSON().misses[11]).toBe(1);
  });
});

describe("grid helpers", () => {
  it("maps tiles to centres and back, and wraps keyboard movement", () => {
    for (let i = 0; i < 12; i++) {
      const { x, y } = tileCenter(i);
      expect(tileAt(x, y)).toBe(i);
    }
    expect(moveSelection(3, "ArrowRight")).toBe(4);
    expect(moveSelection(0, "ArrowLeft")).toBe(11);
    expect(moveSelection(9, "ArrowDown")).toBe(1);
    expect(moveSelection(1, "ArrowUp")).toBe(9);
  });
});

describe("2-down/1-up staircase", () => {
  it("steps down after two correct and up after one error", () => {
    const s = new Staircase(0.5, 0.1);
    s.respond(true);
    expect(s.level).toBe(0.5);
    s.respond(true);
    expect(s.level).toBe(0.4);
    s.respond(false);
    expect(s.level).toBe(0.5);
    expect(s.reversals).toEqual([0.4]);
  });

  it("converges near the level a simulated observer finds 71% of the time", () => {
    // Deterministic observer: always correct above 0.2, always wrong below.
    const s = new Staircase(0.8, 0.1);
    for (let i = 0; i < 80; i++) s.respond(s.level >= 0.2);
    const threshold = s.threshold();
    expect(threshold).not.toBeNull();
    expect(threshold!).toBeGreaterThan(0.12);
    expect(threshold!).toBeLessThan(0.28);
  });

  it("needs four reversals before estimating", () => {
    expect(new Staircase().threshold()).toBeNull();
  });
});
