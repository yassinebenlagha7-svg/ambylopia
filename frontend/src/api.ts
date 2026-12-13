export type Role = "parent" | "child" | "clinician" | "admin";
export interface User {
  id: string;
  username: string;
  role: Role;
  email?: string;
  mfa_enabled: boolean;
  last_login?: string;
  created_at: string;
  csrf: string;
}
export interface Profile {
  id: string;
  tenant_id: string;
  nickname: string;
  avatar: string;
  theme: string;
  language: string;
  age_group?: string;
  accessibility: Record<string, any>;
  preferences: Record<string, any>;
  xp: number;
  level: number;
  streak_days: number;
  last_active?: string;
  consent: boolean;
  created_at: string;
  updated_at: string;
}
export interface Analytics {
  sessions: number;
  minutes: number;
  accuracy: number;
  streak: number;
  completion_rate: number;
  xp: number;
  level: number;
  recommendation: { level: number; reason: string; sample_size: number; features?: Record<string, number>; shap_values?: Record<string, number>; confidence?: number };
  daily: { date: string; sessions: number }[];
  history: {
    id: string;
    type: "game" | "exercise" | "assessment";
    game?: string;
    exercise?: string;
    assessment?: string;
    score: number;
    difficulty: number;
    status: string;
    duration_seconds: number;
    metric_value?: number;
    metric_unit?: string;
    created_at: string;
  }[];
  window: string;
  games_played: Record<string, number>;
  exercises_completed: Record<string, number>;
  assessments_completed: Record<string, number>;
  achievements_earned: number;
  total_achievements: number;
}
export interface Subscription {
  plan: "basic" | "premium" | "clinic" | "enterprise";
  status: string;
  simulated: boolean;
  trial_ends_at?: string;
  billing_cycle: string;
  price_cents: number;
  currency: string;
  entitlements: Record<string, boolean>;
  updated_at: string;
}
export interface Overview {
  accounts: number;
  active_sessions: number;
  events: { action: string; created_at: string; actor_id?: string }[];
  mode: string;
  system_health: Record<string, any>;
  storage_usage: Record<string, number>;
}
export type GameId =
  | "star-catcher"
  | "orbit-breaker"
  | "pattern-pairs"
  | "cosmic-collector"
  | "nebula-navigator"
  | "prism-puzzler"
  | "aurora-archer"
  | "galaxy-gardener"
  | "meteor-matcher"
  | "stellar-symphony";
export interface GameResult {
  hits: number;
  attempts: number;
  duration_seconds: number;
  reaction_ms: number;
  status: "completed" | "abandoned" | "paused";
  metrics?: Record<string, any>;
}
export interface Calibration {
  id: string;
  profile_id: string;
  name: string;
  screen_width_mm?: number;
  screen_height_mm?: number;
  screen_diagonal_inch?: number;
  ppi?: number;
  viewing_distance_cm?: number;
  red_gain: number;
  green_gain: number;
  blue_gain: number;
  cyan_gain: number;
  gamma: number;
  swap_channels: boolean;
  anaglyph_mode: string;
  validation_score?: number;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}
export interface Game {
  id: string;
  name: string;
  tag: string;
  description: string;
  category: string;
  icon: string;
  color: string;
  version: string;
  min_difficulty: number;
  max_difficulty: number;
  default_duration: number;
  config_schema: Record<string, any>;
  enabled: boolean;
  requires_consent: boolean;
}
export interface Exercise {
  id: string;
  name: string;
  type: string;
  description: string;
  instructions: string;
  target_metric: string;
  unit: string;
  min_value: number;
  max_value: number;
  config_schema: Record<string, any>;
  enabled: boolean;
  requires_consent: boolean;
}
export interface Assessment {
  id: string;
  name: string;
  type: string;
  description: string;
  protocol: Record<string, any>;
  target_metrics: string[];
  enabled: boolean;
  requires_clinician: boolean;
}
export interface ExerciseSession {
  id: string;
  exercise_id: string;
  difficulty: number;
  score: number;
  metric_value: number;
  metric_unit: string;
  duration_seconds: number;
  status: string;
  metrics: Record<string, any>;
  created_at: string;
  completed_at?: string;
}
export interface AssessmentSession {
  id: string;
  assessment_id: string;
  clinician_id?: string;
  status: string;
  results: Record<string, any>;
  raw_data: Record<string, any>;
  duration_seconds: number;
  created_at: string;
  completed_at?: string;
}
export interface CVSession {
  id: string;
  type: string;
  status: string;
  config: Record<string, any>;
  metrics: Record<string, any>;
  consent_given: boolean;
  started_at: string;
  ended_at?: string;
}
export interface AdaptationLog {
  id: string;
  session_type: string;
  session_id: string;
  previous_difficulty: number;
  recommended_difficulty: number;
  reason: string;
  shap_values: Record<string, number>;
  features: Record<string, number>;
  accepted?: boolean;
  created_at: string;
}
export interface Achievement {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  color: string;
  criteria: Record<string, any>;
  xp_reward: number;
  rarity: string;
  earned?: boolean;
  earned_at?: string;
  progress?: Record<string, any>;
}
export interface ExportJob {
  id: string;
  type: string;
  format: string;
  scope: Record<string, any>;
  status: string;
  file_path?: string;
  file_size?: number;
  expires_at?: string;
  error?: string;
  created_at: string;
  completed_at?: string;
}
export interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  data: Record<string, any>;
  read: boolean;
  read_at?: string;
  created_at: string;
}
export interface FeatureFlag {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  rollout_percentage: number;
  targeting_rules: Record<string, any>;
  created_at: string;
  updated_at: string;
}
export interface ResearchProtocol {
  id: string;
  name: string;
  description: string;
  hypothesis: string;
  design: Record<string, any>;
  inclusion_criteria: Record<string, any>;
  exclusion_criteria: Record<string, any>;
  primary_outcomes: string[];
  secondary_outcomes: string[];
  sample_size: number;
  randomization: Record<string, any>;
  blinding: string;
  irb_number?: string;
  irb_approval_date?: string;
  status: string;
  version: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}
export interface ResearchEnrollment {
  id: string;
  protocol_id: string;
  profile_id: string;
  clinician_id: string;
  group: string;
  consent_version: string;
  consented_at: string;
  status: string;
  completed_at?: string;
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
    description: "A sky full of little discoveries. Move your basket and catch the falling stars.",
    icon: "✦",
    color: "peach",
  },
  {
    id: "orbit-breaker",
    name: "Orbit Breaker",
    tag: "TIMING & FOCUS",
    description: "Keep the comet in orbit. Bounce, aim, and clear a colorful constellation.",
    icon: "◒",
    color: "lavender",
  },
  {
    id: "pattern-pairs",
    name: "Pattern Pairs",
    tag: "PATTERN PLAY",
    description: "Two colors, one connection. Find the matching symbols across the board.",
    icon: "▧",
    color: "mint",
  },
  {
    id: "cosmic-collector",
    name: "Cosmic Collector",
    tag: "COORDINATION",
    description: "Navigate the nebula and gather stellar crystals before they fade.",
    icon: "◆",
    color: "coral",
  },
  {
    id: "nebula-navigator",
    name: "Nebula Navigator",
    tag: "MAZE TRACKING",
    description: "Guide your ship through shifting nebula corridors using steady hands.",
    icon: "↗",
    color: "indigo",
  },
  {
    id: "prism-puzzler",
    name: "Prism Puzzler",
    tag: "PATTERN PLAY",
    description: "Align the prisms to split light into matching color sequences.",
    icon: "◇",
    color: "amber",
  },
  {
    id: "aurora-archer",
    name: "Aurora Archer",
    tag: "AIMING",
    description: "Draw your bow and strike shimmering targets in the polar lights.",
    icon: "➳",
    color: "rose",
  },
  {
    id: "galaxy-gardener",
    name: "Galaxy Gardener",
    tag: "NURTURING",
    description: "Plant and tend cosmic flowers across a growing stellar garden.",
    icon: "✿",
    color: "emerald",
  },
  {
    id: "meteor-matcher",
    name: "Meteor Matcher",
    tag: "MEMORY",
    description: "Remember the meteor shower pattern and recreate it from memory.",
    icon: "☄",
    color: "gold",
  },
  {
    id: "stellar-symphony",
    name: "Stellar Symphony",
    tag: "RHYTHM",
    description: "Tap along with the cosmic rhythm as stars pulse in harmony.",
    icon: "♪",
    color: "violet",
  },
];