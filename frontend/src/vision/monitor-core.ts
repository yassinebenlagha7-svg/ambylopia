/**
 * Pure maths for the on-device session monitor (no MediaPipe imports, unit-tested).
 *
 * Viewing distance uses the iris as a ruler: the human iris is close to 11.7 mm in
 * diameter across people, so distance ≈ focal length (px) × 11.7 mm / iris width (px).
 * The focal length is derived from an assumed horizontal field of view, so the result
 * is an approximation for comfort prompts only.
 */
export interface Point {
  x: number;
  y: number;
}

export const IRIS_DIAMETER_MM = 11.7;
export const ASSUMED_HFOV_DEG = 60;
export const TOO_CLOSE_CM = 35;
export const ABSENT_PAUSE_SECONDS = 3;

// Face Landmarker indices (478-point topology with iris refinement).
const LEFT_IRIS = [469, 471] as const;
const RIGHT_IRIS = [474, 476] as const;
const NOSE_TIP = 1;
const LEFT_CHEEK = 234;
const RIGHT_CHEEK = 454;

export interface FaceSample {
  distanceCm: number | null;
  /** -1 (turned fully one way) to 1 (the other); near 0 when facing the screen. */
  yaw: number;
}

export function focalLengthPx(imageWidth: number, hfovDeg = ASSUMED_HFOV_DEG) {
  return imageWidth / 2 / Math.tan((hfovDeg * Math.PI) / 360);
}

export function analyzeFace(
  points: Point[],
  width: number,
  height: number,
): FaceSample {
  const px = (p: Point) => ({ x: p.x * width, y: p.y * height });
  const span = ([a, b]: readonly [number, number]) => {
    const p = px(points[a]);
    const q = px(points[b]);
    return Math.hypot(p.x - q.x, p.y - q.y);
  };
  let distanceCm: number | null = null;
  if (points.length >= 478) {
    const iris = (span(LEFT_IRIS) + span(RIGHT_IRIS)) / 2;
    if (iris > 1)
      distanceCm = (focalLengthPx(width) * IRIS_DIAMETER_MM) / iris / 10;
  }
  const left = points[LEFT_CHEEK]?.x ?? 0;
  const right = points[RIGHT_CHEEK]?.x ?? 1;
  const nose = points[NOSE_TIP]?.x ?? (left + right) / 2;
  const mid = (left + right) / 2;
  const half = Math.abs(right - left) / 2 || 1;
  return { distanceCm, yaw: Math.max(-1, Math.min(1, (nose - mid) / half)) };
}

export type Prompt = "ok" | "absent" | "too-close" | "turned";

/** Accumulates per-sample observations into the aggregate the server accepts. */
export class EngagementTracker {
  samples = 0;
  present = 0;
  tooClose = 0;
  autoPauses = 0;
  private distances: number[] = [];
  private absentSince: number | null = null;

  /** Adds one observation at `time` seconds; returns the prompt to show. */
  add(time: number, face: FaceSample | null): Prompt {
    this.samples++;
    if (!face) {
      this.absentSince ??= time;
      return "absent";
    }
    this.absentSince = null;
    this.present++;
    if (face.distanceCm !== null) {
      this.distances.push(face.distanceCm);
      if (face.distanceCm < TOO_CLOSE_CM) {
        this.tooClose++;
        return "too-close";
      }
    }
    return Math.abs(face.yaw) > 0.45 ? "turned" : "ok";
  }

  /** True once the face has been missing long enough that play should pause. */
  shouldPause(time: number) {
    return (
      this.absentSince !== null &&
      time - this.absentSince >= ABSENT_PAUSE_SECONDS
    );
  }

  notePause() {
    this.autoPauses++;
    this.absentSince = null;
  }

  summary() {
    if (!this.samples) return undefined;
    const sorted = [...this.distances].sort((a, b) => a - b);
    const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
    const round2 = (v: number) => Math.round(v * 100) / 100;
    return {
      face_present_ratio: round2(this.present / this.samples),
      too_close_ratio: round2(this.present ? this.tooClose / this.present : 0),
      median_distance_cm:
        median === null
          ? null
          : Math.round(Math.min(150, Math.max(15, median))),
      auto_pauses: Math.min(100, this.autoPauses),
      samples: Math.min(100_000, this.samples),
    };
  }
}
