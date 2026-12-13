/**
 * Browser-side data store for the static (GitHub Pages) build.
 *
 * Everything is kept in this browser's localStorage under one versioned key.
 * Nothing is sent to any server. Retention: rounds older than RETENTION_DAYS
 * are deleted on load, and each profile keeps at most MAX_SESSIONS rounds.
 */
import type { SessionRow, TherapyPlan } from "./analytics";
import type { PlanId } from "../plans";

export const DB_KEY = "amblyplay-local-db-v1";
export const AUTH_KEY = "amblyplay-local-auth-v1";
export const RETENTION_DAYS = 365;
export const MAX_SESSIONS = 500;
export const CONSENT_VERSION = "2026-12-v1";

export type Role = "parent" | "child" | "clinician" | "admin";

export interface UserRow {
  id: string;
  username: string;
  role: Role;
  salt: string;
  hash: string;
  iterations: number;
  tenant_id: string | null;
  profile_id: string | null;
  demo: boolean;
  enabled: boolean;
  created_at: string;
  failed: number;
  locked_until: string | null;
}

export interface ProfileRow {
  id: string;
  tenant_id: string;
  nickname: string;
  avatar: string;
  age_band: "4-6" | "7-9" | "10-12" | "13+";
  weaker_eye: "left" | "right";
  created_at: string;
}

export interface SettingsRow {
  red_gain: number;
  cyan_gain: number;
  fellow_channel: "red" | "cyan";
  contrast_mode: "adaptive" | "manual";
  fellow_contrast: number;
  daily_minutes_limit: number;
  camera_features: boolean;
  updated_at: string;
}

export interface ContrastRow {
  profile_id: string;
  created_at: string;
  previous: number;
  current: number;
  source: "adaptive" | "parent" | "clinician";
  reason: string;
}

export interface Database {
  version: 1;
  users: UserRow[];
  profiles: ProfileRow[];
  consents: {
    profile_id: string;
    granted: boolean;
    version: string;
    actor_id: string;
    created_at: string;
  }[];
  settings: Record<string, SettingsRow>;
  plans: Record<string, TherapyPlan>;
  sessions: (SessionRow & { tenant_id: string })[];
  contrast: ContrastRow[];
  subscriptions: Record<
    string,
    {
      plan: PlanId | null;
      status: "active" | "cancelled" | "none";
      updated_at: string;
    }
  >;
  invoices: {
    id: string;
    owner: string;
    item: string;
    amount: number;
    status: "paid" | "declined";
    created_at: string;
  }[];
  invites: {
    code: string;
    profile_id: string;
    created_by: string;
    expires_at: string;
    used_by: string | null;
  }[];
  links: {
    clinician_id: string;
    profile_id: string;
    granted_by: string;
    created_at: string;
  }[];
  ai_opt_in: Record<string, boolean>;
  surveys: {
    id: string;
    kind: "sus" | "satisfaction" | "clinician";
    role: Role;
    answers: number[];
    comment: string;
    score: number;
    created_at: string;
  }[];
  perf: {
    page_load_ms: number;
    dom_ready_ms: number;
    lcp_ms: number | null;
    at: string;
  }[];
  audit: { action: string; user_id: string | null; created_at: string }[];
}

export const now = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();

export function emptyDb(): Database {
  return {
    version: 1,
    users: [],
    profiles: [],
    consents: [],
    settings: {},
    plans: {},
    sessions: [],
    contrast: [],
    subscriptions: {},
    invoices: [],
    invites: [],
    links: [],
    ai_opt_in: {},
    surveys: [],
    perf: [],
    audit: [],
  };
}

/** Pluggable storage so unit tests can run without a browser. */
export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

let storage: KeyValue | null =
  typeof localStorage === "undefined" ? null : localStorage;
const memory = new Map<string, string>();
const fallback: KeyValue = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => void memory.set(k, v),
  removeItem: (k) => void memory.delete(k),
};
export const setStorage = (kv: KeyValue) => {
  storage = kv;
};
export const kv = () => storage ?? fallback;

export function applyRetention(db: Database, today = new Date()): Database {
  const cutoff = new Date(
    today.getTime() - RETENTION_DAYS * 86_400_000,
  ).toISOString();
  db.sessions = db.sessions.filter((s) => s.created_at >= cutoff);
  const perProfile = new Map<string, number>();
  // Sessions are stored newest first; keep the newest MAX_SESSIONS per profile.
  db.sessions = db.sessions.filter((s) => {
    const n = (perProfile.get(s.profile_id) ?? 0) + 1;
    perProfile.set(s.profile_id, n);
    return n <= MAX_SESSIONS;
  });
  db.audit = db.audit.slice(0, 200);
  db.perf = db.perf.slice(0, 500);
  return db;
}

export function load(): Database {
  const raw = kv().getItem(DB_KEY);
  if (!raw) return emptyDb();
  try {
    const parsed = JSON.parse(raw) as Database;
    return parsed.version === 1
      ? applyRetention({ ...emptyDb(), ...parsed })
      : emptyDb();
  } catch {
    return emptyDb();
  }
}

export function save(db: Database) {
  try {
    kv().setItem(DB_KEY, JSON.stringify(db));
  } catch {
    throw Object.assign(
      new Error("This browser's storage is full. Export and erase old data."),
      {
        status: 507,
      },
    );
  }
}

export function wipe() {
  kv().removeItem(DB_KEY);
  kv().removeItem(AUTH_KEY);
}

/* ---------- Passwords: PBKDF2-SHA-256 via WebCrypto ---------- */

export const PBKDF2_ITERATIONS = 310_000;
const b64 = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)));

export async function hashPassword(
  password: string,
  salt = b64(crypto.getRandomValues(new Uint8Array(16))),
  iterations = PBKDF2_ITERATIONS,
) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: Uint8Array.from(atob(salt), (c) => c.charCodeAt(0)),
      iterations,
    },
    key,
    256,
  );
  return { salt, hash: b64(bits), iterations };
}

/** Constant-time comparison of two base64 digests. */
export function sameDigest(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const randomToken = (bytes = 24) =>
  b64(crypto.getRandomValues(new Uint8Array(bytes)))
    .replace(/[+/=]/g, "")
    .slice(0, bytes);

export function defaultSettings(weakerEye: "left" | "right"): SettingsRow {
  return {
    red_gain: 1,
    cyan_gain: 1,
    // Standard glasses: red lens over the left eye. The weaker eye must receive
    // the high-contrast (amblyopic) channel, so the fellow eye gets the other one.
    fellow_channel: weakerEye === "left" ? "cyan" : "red",
    contrast_mode: "adaptive",
    fellow_contrast: 0.3,
    daily_minutes_limit: 30,
    camera_features: false,
    updated_at: now(),
  };
}

export const defaultPlan = (): TherapyPlan => ({
  minutes_per_day: 15,
  days_per_week: 5,
  set_by: "default",
  updated_at: now(),
});
