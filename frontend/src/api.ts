/** Typed client for the AmblyPlay API. Mirrors backend/app/schemas.py and routers. */
export type Role = "parent" | "child" | "clinician" | "admin";
export type GameId =
  | "star-catcher"
  | "orbit-breaker"
  | "pattern-pairs"
  | "glow-finder"
  | "comet-tracker";

export interface User {
  id: string;
  username: string;
  role: Role;
  csrf: string;
}

export interface Profile {
  id: string;
  nickname: string;
  avatar: string;
  consent: boolean;
}

export interface TrainingSettings {
  red_gain: number;
  cyan_gain: number;
  fellow_channel: "red" | "cyan";
  contrast_mode: "adaptive" | "manual";
  fellow_contrast: number;
  daily_minutes_limit: number;
  camera_features: boolean;
  updated_at: string;
}

export interface HeatmapCell {
  hits: number;
  misses: number;
  accuracy: number | null;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  earned: boolean;
  progress: number;
}

export interface ContrastChange {
  created_at: string;
  previous: number;
  current: number;
  source: "adaptive" | "parent" | "clinician";
  reason: string;
}

export interface Analytics {
  sessions: number;
  minutes: number;
  accuracy: number;
  streak: number;
  completion_rate: number;
  today_minutes: number;
  daily_limit: number | null;
  fellow_contrast: number | null;
  recommendation: { level: number; reason: string; sample_size: number };
  daily: { date: string; sessions: number }[];
  trend: {
    date: string;
    game: GameId;
    accuracy: number | null;
    fellow_contrast: number | null;
  }[];
  per_game: Partial<
    Record<GameId, { sessions: number; accuracy: number; best_score: number }>
  >;
  heatmap: {
    cols: number;
    rows: number;
    sessions: number;
    cells: HeatmapCell[];
    left: { events: number; accuracy: number | null };
    right: { events: number; accuracy: number | null };
  } | null;
  engagement: {
    sessions: number;
    face_present: number;
    too_close: number;
    median_distance_cm: number | null;
    auto_pauses: number;
  } | null;
  contrast_history: ContrastChange[];
  achievements: Achievement[];
  insights: { kind: string; text: string }[];
  history: {
    id: string;
    game: GameId;
    score: number;
    difficulty: number;
    status: string;
    duration_seconds: number;
    accuracy: number | null;
    fellow_contrast: number | null;
    created_at: string;
  }[];
  window: string;
}

export interface Subscription {
  plan: "basic" | "premium" | "clinic";
  status: string;
  simulated: boolean;
}

export interface Overview {
  accounts: number;
  active_sessions: number;
  today: Record<string, number>;
  events: { action: string; created_at: string }[];
  mode: string;
}

export interface Engagement {
  face_present_ratio: number;
  too_close_ratio: number;
  median_distance_cm: number | null;
  auto_pauses: number;
  samples: number;
}

export interface GameResult {
  hits: number;
  attempts: number;
  duration_seconds: number;
  reaction_ms: number;
  status: "completed" | "abandoned";
  heatmap?: { hits: number[]; misses: number[] };
  engagement?: Engagement;
  metrics?: { contrast_threshold?: number; on_target_ratio?: number };
}

export interface StartedSession {
  id: string;
  settings: TrainingSettings;
}

export interface FinishedSession {
  score: number;
  status: string;
  contrast: { previous: number; current: number; reason: string } | null;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

let csrf = "";
export function setCsrf(value: string) {
  csrf = value;
}

export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new ApiError(
      typeof payload.detail === "string"
        ? payload.detail
        : `Request failed (${response.status}). Please check your input.`,
      response.status,
    );
  }
  return response.status === 204
    ? (undefined as T)
    : (response.json() as Promise<T>);
}

export interface GameInfo {
  id: GameId;
  name: string;
  skill: string;
  description: string;
  howTo: string;
  isNew?: boolean;
}

export const games: GameInfo[] = [
  {
    id: "star-catcher",
    name: "Star Catcher",
    skill: "Eye–hand coordination",
    description:
      "Stars fall for one eye, the basket appears to the other. Catch them all.",
    howTo: "Move with ← →, the mouse, a finger, or your hand.",
  },
  {
    id: "orbit-breaker",
    name: "Orbit Breaker",
    skill: "Timing and tracking",
    description:
      "Keep the comet in orbit and clear a two-colour constellation.",
    howTo: "Move the paddle with ← →, the mouse, a finger, or your hand.",
  },
  {
    id: "pattern-pairs",
    name: "Pattern Pairs",
    skill: "Binocular matching",
    description: "Each symbol appears once for each eye. Find the pairs.",
    howTo: "Arrows and Space, click or tap, or point and pinch.",
  },
  {
    id: "glow-finder",
    name: "Glow Finder",
    skill: "Contrast detection",
    description:
      "One tile hides a faint glow. It gets fainter as you get better.",
    howTo: "Arrows and Space, click or tap, or point and pinch.",
    isNew: true,
  },
  {
    id: "comet-tracker",
    name: "Comet Tracker",
    skill: "Smooth pursuit",
    description: "Keep your ring on the comet while decoys drift by.",
    howTo: "Follow with the mouse, a finger, arrow keys, or your hand.",
    isNew: true,
  },
];

export const gameName = (id: string) =>
  games.find((g) => g.id === id)?.name ?? id;
