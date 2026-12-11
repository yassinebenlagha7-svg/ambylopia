export type Role = "parent" | "child" | "clinician" | "admin";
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
export interface Analytics {
  sessions: number;
  minutes: number;
  accuracy: number;
  streak: number;
  completion_rate: number;
  recommendation: { level: number; reason: string; sample_size: number };
  daily: { date: string; sessions: number }[];
  history: {
    id: string;
    game: string;
    score: number;
    difficulty: number;
    status: string;
    duration_seconds: number;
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
  events: { action: string; created_at: string }[];
  mode: string;
}
export type GameId = "star-catcher" | "orbit-breaker" | "pattern-pairs";
export interface GameResult {
  hits: number;
  attempts: number;
  duration_seconds: number;
  reaction_ms: number;
  status: "completed" | "abandoned";
}
export interface Calibration {
  red: number;
  blue: number;
  swap: boolean;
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
    throw new Error(
      typeof payload.detail === "string"
        ? payload.detail
        : `Request failed (${response.status}). Please check your input.`,
    );
  }
  return response.status === 204
    ? (undefined as T)
    : (response.json() as Promise<T>);
}
export const games: {
  id: GameId;
  name: string;
  tag: string;
  description: string;
  icon: string;
  color: string;
}[] = [
  {
    id: "star-catcher",
    name: "Star Catcher",
    tag: "COORDINATION",
    description:
      "A sky full of little discoveries. Move your basket and catch the falling stars.",
    icon: "✦",
    color: "peach",
  },
  {
    id: "orbit-breaker",
    name: "Orbit Breaker",
    tag: "TIMING & FOCUS",
    description:
      "Keep the comet in orbit. Bounce, aim, and clear a colorful constellation.",
    icon: "◒",
    color: "lavender",
  },
  {
    id: "pattern-pairs",
    name: "Pattern Pairs",
    tag: "PATTERN PLAY",
    description:
      "Two colors, one connection. Find the matching symbols across the board.",
    icon: "▧",
    color: "mint",
  },
];
