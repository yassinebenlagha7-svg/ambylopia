import { describe, expect, it } from "vitest";
import {
  EngagementTracker,
  IRIS_DIAMETER_MM,
  analyzeFace,
  focalLengthPx,
  type Point,
} from "../src/vision/monitor-core";

function face(irisWidth: number, noseX = 0.5): Point[] {
  const points: Point[] = Array.from({ length: 478 }, () => ({
    x: 0.5,
    y: 0.5,
  }));
  points[469] = { x: 0.4, y: 0.4 };
  points[471] = { x: 0.4 + irisWidth, y: 0.4 };
  points[474] = { x: 0.6, y: 0.4 };
  points[476] = { x: 0.6 + irisWidth, y: 0.4 };
  points[234] = { x: 0.3, y: 0.5 };
  points[454] = { x: 0.7, y: 0.5 };
  points[1] = { x: noseX, y: 0.5 };
  return points;
}

describe("face analysis", () => {
  it("estimates distance from iris size (closer face, bigger iris)", () => {
    const width = 320;
    const iris = 0.05;
    const expected =
      (focalLengthPx(width) * IRIS_DIAMETER_MM) / (iris * width) / 10;
    expect(analyzeFace(face(iris), width, 240).distanceCm).toBeCloseTo(
      expected,
      5,
    );
    const near = analyzeFace(face(0.1), width, 240).distanceCm!;
    expect(near).toBeCloseTo(expected / 2, 5);
  });

  it("reports yaw near zero when facing forward and signed when turned", () => {
    expect(analyzeFace(face(0.05), 320, 240).yaw).toBeCloseTo(0);
    expect(analyzeFace(face(0.05, 0.65), 320, 240).yaw).toBeGreaterThan(0.45);
  });

  it("does not estimate distance without iris landmarks", () => {
    expect(
      analyzeFace(face(0.05).slice(0, 468), 320, 240).distanceCm,
    ).toBeNull();
  });
});

describe("engagement tracker", () => {
  it("prompts, pauses after three absent seconds, and summarises only aggregates", () => {
    const t = new EngagementTracker();
    expect(t.add(0, { distanceCm: 60, yaw: 0 })).toBe("ok");
    expect(t.add(0.2, { distanceCm: 25, yaw: 0 })).toBe("too-close");
    expect(t.add(0.4, { distanceCm: 60, yaw: 0.8 })).toBe("turned");
    expect(t.add(1, null)).toBe("absent");
    expect(t.shouldPause(3.5)).toBe(false);
    t.add(4.1, null);
    expect(t.shouldPause(4.1)).toBe(true);
    t.notePause();
    expect(t.shouldPause(4.2)).toBe(false);
    const summary = t.summary()!;
    expect(Object.keys(summary).sort()).toEqual([
      "auto_pauses",
      "face_present_ratio",
      "median_distance_cm",
      "samples",
      "too_close_ratio",
    ]);
    expect(summary).toMatchObject({
      samples: 5,
      face_present_ratio: 0.6,
      too_close_ratio: 0.33,
      median_distance_cm: 60,
      auto_pauses: 1,
    });
  });

  it("has no summary before any sample", () => {
    expect(new EngagementTracker().summary()).toBeUndefined();
  });
});
