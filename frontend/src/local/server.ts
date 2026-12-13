/**
 * In-browser implementation of the AmblyPlay API for the static GitHub Pages
 * build (VITE_BACKEND=local). It mirrors backend/app/routers/* — same paths,
 * roles, consent gating, validation bounds and adaptive-contrast rules — and adds
 * the proposal features that the static build needs: registration, clinician
 * linking by parental invite, therapy plans, sandbox billing, surveys and
 * page-load logging.
 *
 * Security scope: every request is checked against the signed-in user's role,
 * family and parental authorisations. Because the data lives in this browser,
 * the checks protect families sharing a device from each other's mistakes;
 * they are not a defence against someone with full control of the device.
 * The Docker deployment enforces the same rules on the server and in PostgreSQL.
 */
import { ApiError } from "../api";
import {
  CLINICIAN_FREE_PATIENTS,
  planById,
  PLANS,
  STARTER_KITS,
  type PlanId,
} from "../plans";
import { clampContrast, nextFellowContrast } from "./adaptive";
import {
  buildAnalytics,
  GAMES,
  HEATMAP_CELLS,
  type SessionRow,
} from "./analytics";
import { coachReport, coachInput } from "./coach";
import {
  AUTH_KEY,
  CONSENT_VERSION,
  defaultPlan,
  defaultSettings,
  hashPassword,
  kv,
  load,
  newId,
  now,
  randomToken,
  sameDigest,
  save,
  type Database,
  type ProfileRow,
  type Role,
  type SettingsRow,
  type UserRow,
} from "./store";
import { seedDemo } from "./seed";

type Body = Record<string, unknown>;
const SESSION_HOURS = 12;
const MAX_FAILED_LOGINS = 5;
const LOCK_SECONDS = 60;
const CLINICIAN_FIELDS = [
  "red_gain",
  "cyan_gain",
  "fellow_channel",
  "contrast_mode",
  "fellow_contrast",
] as const;
export const CONSENT_ACKS = [
  "purpose",
  "data",
  "not-medical",
  "withdraw",
] as const;

const fail = (status: number, message: string): never => {
  throw new ApiError(message, status);
};

/* ---------------- validation helpers ---------------- */

function onlyKeys(body: Body, allowed: string[]) {
  const extra = Object.keys(body).filter((k) => !allowed.includes(k));
  if (extra.length) fail(422, `Unexpected field: ${extra[0]}`);
}
function num(
  body: Body,
  key: string,
  min: number,
  max: number,
  int = false,
): number {
  const v = body[key];
  if (
    typeof v !== "number" ||
    !Number.isFinite(v) ||
    v < min ||
    v > max ||
    (int && !Number.isInteger(v))
  )
    fail(
      422,
      `${key} must be ${int ? "a whole number" : "a number"} between ${min} and ${max}`,
    );
  return v as number;
}
function oneOf<T extends string>(
  body: Body,
  key: string,
  options: readonly T[],
): T {
  const v = body[key];
  if (typeof v !== "string" || !options.includes(v as T))
    fail(422, `${key} must be one of: ${options.join(", ")}`);
  return v as T;
}
function bool(body: Body, key: string): boolean {
  if (typeof body[key] !== "boolean") fail(422, `${key} must be true or false`);
  return body[key] as boolean;
}
const USERNAME = /^[a-z0-9_-]{3,32}$/;
function nickname(body: Body): string {
  const v =
    typeof body.nickname === "string"
      ? body.nickname.trim().replace(/\s+/g, " ")
      : "";
  if (!/^[\p{L}][\p{L} '-]{0,23}$/u.test(v))
    fail(
      422,
      "Nickname: 1–24 letters, spaces, hyphens or apostrophes. A nickname is enough; avoid full names.",
    );
  return v;
}
function passwordPolicy(password: unknown, username: string): string {
  if (
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 128
  )
    fail(422, "Password must be 10–128 characters.");
  const p = password as string;
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p))
    fail(422, "Password needs at least one letter and one number.");
  if (p.toLowerCase().includes(username))
    fail(422, "Password must not contain the username.");
  return p;
}

/* ---------------- access helpers ---------------- */

function audit(db: Database, user: UserRow | null, action: string) {
  db.audit.unshift({ action, user_id: user?.id ?? null, created_at: now() });
}

function currentUser(db: Database): UserRow {
  const raw = kv().getItem(AUTH_KEY);
  if (!raw) return fail(401, "Please sign in.");
  const auth = JSON.parse(raw) as { user_id: string; expires_at: string };
  const user = db.users.find((u) => u.id === auth.user_id && u.enabled);
  if (!user || auth.expires_at < now()) {
    kv().removeItem(AUTH_KEY);
    return fail(401, "Your session has ended. Please sign in again.");
  }
  return user;
}

function requireRole(user: UserRow, ...roles: Role[]) {
  if (!roles.includes(user.role))
    fail(403, "This action is not available for your account type.");
}

function visibleProfiles(db: Database, user: UserRow): ProfileRow[] {
  switch (user.role) {
    case "parent":
      return db.profiles.filter((p) => p.tenant_id === user.tenant_id);
    case "child":
      return db.profiles.filter((p) => p.id === user.profile_id);
    case "clinician": {
      // Only profiles a parent explicitly authorised through an invite code.
      const linked = new Set(
        db.links
          .filter((l) => l.clinician_id === user.id)
          .map((l) => l.profile_id),
      );
      return db.profiles.filter((p) => linked.has(p.id));
    }
    default:
      return [];
  }
}

function profileFor(db: Database, user: UserRow, id: string): ProfileRow {
  // 404 rather than 403, so the existence of other families' profiles is not revealed.
  return (
    visibleProfiles(db, user).find((p) => p.id === id) ??
    fail(404, "Profile not found")
  );
}

function consentRecord(db: Database, profileId: string) {
  return db.consents.find((c) => c.profile_id === profileId);
}
const consentGranted = (db: Database, profileId: string) =>
  consentRecord(db, profileId)?.granted === true;

function subscriptionOwner(user: UserRow): string {
  return user.role === "clinician" ? user.id : (user.tenant_id ?? user.id);
}
function activePlan(db: Database, owner: string): PlanId | null {
  const sub = db.subscriptions[owner];
  return sub?.status === "active" ? sub.plan : null;
}
export function entitlements(db: Database, user: UserRow) {
  const plan = planById(activePlan(db, subscriptionOwner(user)) ?? "");
  const list = plan?.entitlements ?? [];
  if (user.role === "clinician")
    return {
      plan: plan?.id ?? null,
      entitlements: list,
      limit: plan?.limit ?? CLINICIAN_FREE_PATIENTS,
    };
  return {
    plan: plan?.id ?? null,
    entitlements: list,
    limit: plan?.limit ?? 0,
  };
}
function requireEntitlement(
  db: Database,
  user: UserRow,
  feature: string,
  plan: string,
) {
  if (!entitlements(db, user).entitlements.includes(feature as never))
    fail(
      402,
      `This feature needs the ${plan} plan. You can switch plans (sandbox) on the Plans page.`,
    );
}

function settingsFor(db: Database, profile: ProfileRow): SettingsRow {
  db.settings[profile.id] ??= defaultSettings(profile.weaker_eye);
  return db.settings[profile.id];
}
const planFor = (db: Database, profileId: string) =>
  (db.plans[profileId] ??= defaultPlan());

function profileSummary(db: Database, p: ProfileRow) {
  const c = consentRecord(db, p.id);
  return {
    id: p.id,
    nickname: p.nickname,
    avatar: p.avatar,
    age_band: p.age_band,
    weaker_eye: p.weaker_eye,
    consent: c?.granted === true,
    consent_version: c?.granted ? c.version : null,
    consent_at: c?.granted ? c.created_at : null,
  };
}

function analyticsFor(db: Database, profile: ProfileRow) {
  const rows = db.sessions
    .filter((s) => s.profile_id === profile.id)
    .slice(0, 500);
  const settings = settingsFor(db, profile);
  return buildAnalytics(rows, new Date(), {
    contrast: settings.fellow_contrast,
    dailyLimit: settings.daily_minutes_limit,
    plan: planFor(db, profile.id),
    contrastHistory: db.contrast
      .filter((c) => c.profile_id === profile.id)
      .slice(0, 30),
  });
}

function startSession(db: Database, user: UserRow) {
  const token = randomToken(32);
  kv().setItem(
    AUTH_KEY,
    JSON.stringify({
      user_id: user.id,
      csrf: token,
      expires_at: new Date(
        Date.now() + SESSION_HOURS * 3_600_000,
      ).toISOString(),
    }),
  );
  audit(db, user, "login");
  return me(db, user, token);
}

function me(db: Database, user: UserRow, csrf = "") {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    csrf,
    demo: user.demo,
    ...entitlements(db, user),
  };
}

function eraseProfile(db: Database, id: string) {
  for (const u of db.users) if (u.profile_id === id) u.enabled = false;
  db.users = db.users.filter((u) => u.profile_id !== id);
  db.sessions = db.sessions.filter((s) => s.profile_id !== id);
  db.consents = db.consents.filter((c) => c.profile_id !== id);
  db.contrast = db.contrast.filter((c) => c.profile_id !== id);
  db.links = db.links.filter((l) => l.profile_id !== id);
  db.invites = db.invites.filter((i) => i.profile_id !== id);
  delete db.settings[id];
  delete db.plans[id];
  db.profiles = db.profiles.filter((p) => p.id !== id);
}

function familyRows(db: Database, user: UserRow) {
  return db.users.filter((u) => u.tenant_id && u.tenant_id === user.tenant_id);
}

/* ---------------- caseload ---------------- */

function caseloadRow(db: Database, p: ProfileRow) {
  const a = analyticsFor(db, p);
  const recent = a.weekly.at(-1);
  const before = a.weekly.at(-2);
  return {
    id: p.id,
    nickname: p.nickname,
    avatar: p.avatar,
    age_band: p.age_band,
    weaker_eye: p.weaker_eye,
    consent: consentGranted(db, p.id),
    last_played: a.adherence.last_played,
    week_minutes: a.adherence.played_minutes,
    planned_minutes: a.adherence.planned_minutes,
    adherence: a.adherence.adherence,
    days_missed: a.adherence.days_missed,
    completion_rate: a.completion_rate,
    accuracy: a.accuracy,
    accuracy_change:
      recent?.accuracy != null && before?.accuracy != null
        ? recent.accuracy - before.accuracy
        : null,
    fellow_contrast: a.fellow_contrast,
    sessions: a.sessions,
    flag:
      a.adherence.adherence < 50
        ? "Low adherence this week"
        : a.completion_rate < 70 && a.sessions >= 5
          ? "Many unfinished rounds"
          : null,
  };
}

/* ---------------- request router ---------------- */

type Handler = (ctx: {
  db: Database;
  body: Body;
  params: string[];
}) => unknown | Promise<unknown>;
const routes: [string, RegExp, Handler][] = [];
function route(method: string, pattern: string, handler: Handler) {
  routes.push([
    method,
    new RegExp(`^${pattern.replace(/:[a-z]+/g, "([^/]+)")}$`),
    handler,
  ]);
}

/* auth */

route("POST", "/auth/register", async ({ db, body }) => {
  onlyKeys(body, ["username", "password", "role", "accept_terms", "adult"]);
  const username = String(body.username ?? "").toLowerCase();
  if (!USERNAME.test(username))
    fail(422, "Username: 3–32 lowercase letters, numbers, - or _.");
  if (username.startsWith("demo"))
    fail(422, "Usernames starting with 'demo' are reserved.");
  const role = oneOf(body, "role", ["parent", "clinician"] as const);
  if (body.accept_terms !== true)
    fail(422, "Please accept the privacy notice and terms.");
  if (body.adult !== true)
    fail(422, "Accounts are for adults (parents, guardians or clinicians).");
  const password = passwordPolicy(body.password, username);
  if (db.users.some((u) => u.username === username))
    fail(409, "That username is taken.");
  const hashed = await hashPassword(password);
  const user: UserRow = {
    id: newId(),
    username,
    role,
    ...hashed,
    tenant_id: role === "parent" ? newId() : null,
    profile_id: null,
    demo: false,
    enabled: true,
    created_at: now(),
    failed: 0,
    locked_until: null,
  };
  db.users.push(user);
  if (role === "parent")
    db.subscriptions[user.tenant_id!] = {
      plan: "basic",
      status: "active",
      updated_at: now(),
    };
  audit(db, user, "registered");
  return startSession(db, user);
});

route("POST", "/auth/login", async ({ db, body }) => {
  onlyKeys(body, ["username", "password"]);
  const username = String(body.username ?? "").toLowerCase();
  const password = String(body.password ?? "");
  const user = db.users.find((u) => u.username === username && !u.demo);
  if (user?.locked_until && user.locked_until > now())
    fail(429, "Too many attempts. Please wait a minute and try again.");
  // Always derive a key so timing does not reveal whether the account exists.
  const derived = await hashPassword(
    password,
    user?.salt ?? "AAAAAAAAAAAAAAAAAAAAAA==",
    user?.iterations,
  );
  if (!user || !user.enabled || !sameDigest(derived.hash, user.hash)) {
    if (user) {
      user.failed += 1;
      if (user.failed >= MAX_FAILED_LOGINS) {
        user.locked_until = new Date(
          Date.now() + LOCK_SECONDS * 1000,
        ).toISOString();
        user.failed = 0;
      }
    }
    audit(db, user ?? null, "login_failed");
    fail(401, "Incorrect username or password.");
  }
  user!.failed = 0;
  user!.locked_until = null;
  return startSession(db, user!);
});

route("POST", "/auth/demo", ({ db, body }) => {
  onlyKeys(body, ["role"]);
  const role = oneOf(body, "role", [
    "parent",
    "child",
    "clinician",
    "admin",
  ] as const);
  seedDemo(db);
  const user = db.users.find(
    (u) => u.demo && u.role === role && u.username !== "demo-other-parent",
  );
  return startSession(db, user!);
});

route("GET", "/auth/me", ({ db }) => {
  const user = currentUser(db);
  const auth = JSON.parse(kv().getItem(AUTH_KEY)!) as { csrf: string };
  return me(db, user, auth.csrf);
});

route("POST", "/auth/logout", ({ db }) => {
  const user = currentUser(db);
  audit(db, user, "logout");
  kv().removeItem(AUTH_KEY);
});

route("DELETE", "/auth/account", async ({ db, body }) => {
  const user = currentUser(db);
  if (user.demo)
    fail(
      403,
      "Demo accounts cannot be deleted. Use “Erase all data on this device” instead.",
    );
  requireRole(user, "parent", "clinician");
  const derived = await hashPassword(
    String(body.password ?? ""),
    user.salt,
    user.iterations,
  );
  if (!sameDigest(derived.hash, user.hash)) fail(403, "Password incorrect.");
  if (user.role === "parent") {
    for (const p of visibleProfiles(db, user)) eraseProfile(db, p.id);
    delete db.subscriptions[user.tenant_id!];
    delete db.ai_opt_in[user.tenant_id!];
    db.users = db.users.filter((u) => u.tenant_id !== user.tenant_id);
  } else {
    db.links = db.links.filter((l) => l.clinician_id !== user.id);
    delete db.subscriptions[user.id];
    db.users = db.users.filter((u) => u.id !== user.id);
  }
  db.invoices = db.invoices.filter((i) => i.owner !== subscriptionOwner(user));
  audit(db, null, "account_deleted");
  kv().removeItem(AUTH_KEY);
});

/* profiles */

route("GET", "/profiles", ({ db }) => {
  const user = currentUser(db);
  requireRole(user, "parent", "child", "clinician");
  return visibleProfiles(db, user).map((p) => profileSummary(db, p));
});

function profileFields(body: Body, partial: boolean) {
  onlyKeys(body, ["nickname", "avatar", "age_band", "weaker_eye"]);
  const out: Partial<ProfileRow> = {};
  if (!partial || "nickname" in body) out.nickname = nickname(body);
  if (!partial || "avatar" in body)
    out.avatar = oneOf(body, "avatar", [
      "fox",
      "owl",
      "bear",
      "cat",
      "panda",
    ] as const);
  if (!partial || "age_band" in body)
    out.age_band = oneOf(body, "age_band", [
      "4-6",
      "7-9",
      "10-12",
      "13+",
    ] as const);
  if (!partial || "weaker_eye" in body)
    out.weaker_eye = oneOf(body, "weaker_eye", ["left", "right"] as const);
  return out;
}

route("POST", "/profiles", ({ db, body }) => {
  const user = currentUser(db);
  requireRole(user, "parent");
  const fields = profileFields(body, false) as Omit<
    ProfileRow,
    "id" | "tenant_id" | "created_at"
  >;
  const { limit, plan } = entitlements(db, user);
  if (visibleProfiles(db, user).length >= limit)
    fail(
      409,
      plan
        ? `Your ${planById(plan)!.title} plan includes up to ${limit} child profiles.`
        : "Choose a plan (sandbox) before adding profiles.",
    );
  const profile: ProfileRow = {
    id: newId(),
    tenant_id: user.tenant_id!,
    created_at: now(),
    ...fields,
  };
  db.profiles.push(profile);
  settingsFor(db, profile);
  planFor(db, profile.id);
  audit(db, user, "profile_created");
  return profileSummary(db, profile);
});

route("PATCH", "/profiles/:id", ({ db, body, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent");
  const profile = profileFor(db, user, params[0]);
  const fields = profileFields(body, true);
  if (!Object.keys(fields).length) fail(422, "Nothing to change.");
  if (fields.weaker_eye && fields.weaker_eye !== profile.weaker_eye) {
    const s = settingsFor(db, profile);
    s.fellow_channel = s.fellow_channel === "red" ? "cyan" : "red";
    s.updated_at = now();
  }
  Object.assign(profile, fields);
  audit(db, user, "profile_updated");
  return profileSummary(db, profile);
});

route("DELETE", "/profiles/:id", ({ db, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent");
  eraseProfile(db, profileFor(db, user, params[0]).id);
  audit(db, user, "profile_erased");
});

route("POST", "/profiles/:id/consent", ({ db, body, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent");
  onlyKeys(body, ["granted", "version", "acknowledgements"]);
  const profile = profileFor(db, user, params[0]);
  const granted = bool(body, "granted");
  if (granted) {
    if (body.version !== CONSENT_VERSION)
      fail(
        422,
        "Please read the current consent text before granting consent.",
      );
    const acks = Array.isArray(body.acknowledgements)
      ? body.acknowledgements
      : [];
    if (!CONSENT_ACKS.every((a) => acks.includes(a)))
      fail(422, "Every statement in the consent form must be confirmed.");
  }
  db.consents.unshift({
    profile_id: profile.id,
    granted,
    version: CONSENT_VERSION,
    actor_id: user.id,
    created_at: now(),
  });
  audit(db, user, granted ? "consent_granted" : "consent_revoked");
  return { granted, version: CONSENT_VERSION };
});

route("GET", "/profiles/:id/consent-history", ({ db, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent");
  const profile = profileFor(db, user, params[0]);
  return db.consents
    .filter((c) => c.profile_id === profile.id)
    .map(({ granted, version, created_at }) => ({
      granted,
      version,
      created_at,
    }));
});

/* training settings and therapy plan */

route("GET", "/profiles/:id/settings", ({ db, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent", "child", "clinician");
  return { ...settingsFor(db, profileFor(db, user, params[0])) };
});

route("PATCH", "/profiles/:id/settings", ({ db, body, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent", "clinician");
  const changes: Partial<SettingsRow> = {};
  onlyKeys(body, [
    ...CLINICIAN_FIELDS,
    "daily_minutes_limit",
    "camera_features",
  ]);
  if (!Object.keys(body).length) fail(422, "No settings to change");
  if (
    user.role === "clinician" &&
    !Object.keys(body).every((k) =>
      (CLINICIAN_FIELDS as readonly string[]).includes(k),
    )
  )
    fail(403, "Camera use and play limits are decided by the parent");
  if ("red_gain" in body) changes.red_gain = num(body, "red_gain", 0.2, 1);
  if ("cyan_gain" in body) changes.cyan_gain = num(body, "cyan_gain", 0.2, 1);
  if ("fellow_channel" in body)
    changes.fellow_channel = oneOf(body, "fellow_channel", [
      "red",
      "cyan",
    ] as const);
  if ("contrast_mode" in body)
    changes.contrast_mode = oneOf(body, "contrast_mode", [
      "adaptive",
      "manual",
    ] as const);
  if ("fellow_contrast" in body)
    changes.fellow_contrast = clampContrast(
      num(body, "fellow_contrast", 0.1, 1),
    );
  if ("daily_minutes_limit" in body)
    changes.daily_minutes_limit = num(body, "daily_minutes_limit", 5, 60, true);
  if ("camera_features" in body)
    changes.camera_features = bool(body, "camera_features");
  const profile = profileFor(db, user, params[0]);
  const row = settingsFor(db, profile);
  if (
    changes.fellow_contrast !== undefined &&
    changes.fellow_contrast !== row.fellow_contrast
  )
    db.contrast.unshift({
      profile_id: profile.id,
      created_at: now(),
      previous: row.fellow_contrast,
      current: changes.fellow_contrast,
      source: user.role as "parent" | "clinician",
      reason: `Set manually by the ${user.role}.`,
    });
  Object.assign(row, changes, { updated_at: now() });
  audit(db, user, "training_settings_changed");
  return { ...row };
});

route("GET", "/profiles/:id/plan", ({ db, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent", "child", "clinician");
  return { ...planFor(db, profileFor(db, user, params[0]).id) };
});

route("PUT", "/profiles/:id/plan", ({ db, body, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent", "clinician");
  onlyKeys(body, ["minutes_per_day", "days_per_week"]);
  const profile = profileFor(db, user, params[0]);
  const minutes = num(body, "minutes_per_day", 5, 60, true);
  const days = num(body, "days_per_week", 1, 7, true);
  const limit = settingsFor(db, profile).daily_minutes_limit;
  if (minutes > limit)
    fail(
      422,
      `The daily target cannot exceed the family's daily play limit (${limit} min).`,
    );
  db.plans[profile.id] = {
    minutes_per_day: minutes,
    days_per_week: days,
    set_by: user.role as "parent" | "clinician",
    updated_at: now(),
  };
  audit(db, user, "therapy_plan_changed");
  return { ...db.plans[profile.id] };
});

/* analytics and coach */

route("GET", "/profiles/:id/analytics", ({ db, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent", "child", "clinician");
  return analyticsFor(db, profileFor(db, user, params[0]));
});

route("GET", "/profiles/:id/coach", ({ db, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent", "child", "clinician");
  const profile = profileFor(db, user, params[0]);
  const analytics = analyticsFor(db, profile);
  const report = coachReport(analytics, profile.age_band);
  if (user.role === "child")
    return {
      report: { ...report, summary: [], engagement: [], progress: [] },
      ai_opt_in: false,
      input: null,
    };
  requireEntitlement(
    db,
    user,
    "ai-coach",
    user.role === "clinician" ? "Clinic" : "Premium",
  );
  return {
    report,
    ai_opt_in: db.ai_opt_in[profile.tenant_id] === true,
    input: coachInput(analytics, profile.age_band),
  };
});

route("POST", "/family/ai-consent", ({ db, body }) => {
  const user = currentUser(db);
  requireRole(user, "parent");
  onlyKeys(body, ["opt_in"]);
  db.ai_opt_in[user.tenant_id!] = bool(body, "opt_in");
  audit(db, user, db.ai_opt_in[user.tenant_id!] ? "ai_opt_in" : "ai_opt_out");
  return { opt_in: db.ai_opt_in[user.tenant_id!] };
});

route("GET", "/family/ai-consent", ({ db }) => {
  const user = currentUser(db);
  requireRole(user, "parent");
  return { opt_in: db.ai_opt_in[user.tenant_id!] === true };
});

/* game sessions */

route("POST", "/profiles/:id/sessions", ({ db, body, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent", "child");
  onlyKeys(body, ["game", "difficulty"]);
  const game = oneOf(body, "game", GAMES);
  const difficulty = num(body, "difficulty", 1, 5, true);
  const profile = profileFor(db, user, params[0]);
  if (!entitlements(db, user).entitlements.includes("games"))
    fail(402, "Choose a plan (sandbox) on the Plans page to play.");
  if (!consentGranted(db, profile.id))
    fail(403, "A parent must grant consent before play");
  const settings = settingsFor(db, profile);
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const today = db.sessions
    .filter(
      (s) =>
        s.profile_id === profile.id && s.created_at >= midnight.toISOString(),
    )
    .reduce((sum, s) => sum + s.duration_seconds, 0);
  if (today >= settings.daily_minutes_limit * 60)
    fail(
      409,
      "Today's play time is complete. Rest your eyes and come back tomorrow.",
    );
  const row: SessionRow & { tenant_id: string } = {
    id: newId(),
    profile_id: profile.id,
    tenant_id: profile.tenant_id,
    game,
    difficulty,
    score: 0,
    hits: 0,
    attempts: 0,
    duration_seconds: 0,
    status: "started",
    reaction_ms: 0,
    created_at: now(),
    fellow_contrast: settings.fellow_contrast,
    heatmap: null,
    engagement: null,
    metrics: null,
  };
  db.sessions.unshift(row);
  return { id: row.id, settings: { ...settings } };
});

function validateFinish(body: Body) {
  onlyKeys(body, [
    "hits",
    "attempts",
    "duration_seconds",
    "reaction_ms",
    "status",
    "heatmap",
    "engagement",
    "metrics",
  ]);
  const hits = num(body, "hits", 0, 1000, true);
  const attempts = num(body, "attempts", 0, 1000, true);
  const duration = num(body, "duration_seconds", 1, 300, true);
  const reaction = num(body, "reaction_ms", 0, 30000);
  const status = oneOf(body, "status", ["completed", "abandoned"] as const);
  if (hits > attempts) fail(422, "Hits cannot exceed attempts");
  let heatmap: SessionRow["heatmap"] = null;
  if (body.heatmap != null) {
    const h = body.heatmap as { hits?: unknown; misses?: unknown };
    const ok = (xs: unknown) =>
      Array.isArray(xs) &&
      xs.length === HEATMAP_CELLS &&
      xs.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000);
    if (!ok(h.hits) || !ok(h.misses)) fail(422, "Invalid heatmap");
    heatmap = { hits: h.hits as number[], misses: h.misses as number[] };
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    if (
      sum(heatmap.hits) > hits ||
      sum(heatmap.hits) + sum(heatmap.misses) > attempts
    )
      fail(422, "Heatmap totals exceed the reported round totals");
  }
  let engagement: SessionRow["engagement"] = null;
  if (body.engagement != null) {
    const e = body.engagement as Body;
    engagement = {
      face_present_ratio: num(e, "face_present_ratio", 0, 1),
      too_close_ratio: num(e, "too_close_ratio", 0, 1),
      median_distance_cm:
        e.median_distance_cm == null
          ? null
          : num(e, "median_distance_cm", 15, 150),
      auto_pauses: num(e, "auto_pauses", 0, 100, true),
      samples: num(e, "samples", 1, 100_000, true),
    };
  }
  let metrics: SessionRow["metrics"] = null;
  if (body.metrics != null) {
    const m = body.metrics as Body;
    metrics = {};
    if (m.contrast_threshold != null)
      metrics.contrast_threshold = num(m, "contrast_threshold", 0.01, 1);
    if (m.on_target_ratio != null)
      metrics.on_target_ratio = num(m, "on_target_ratio", 0, 1);
  }
  return {
    hits,
    attempts,
    duration_seconds: duration,
    reaction_ms: reaction,
    status,
    heatmap,
    engagement,
    metrics,
  };
}

route("POST", "/sessions/:id/finish", ({ db, body, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent", "child");
  const data = validateFinish(body);
  const session =
    db.sessions.find((s) => s.id === params[0]) ??
    fail(404, "Session not found");
  const profile = profileFor(db, user, session.profile_id);
  const fields = [
    "hits",
    "attempts",
    "duration_seconds",
    "reaction_ms",
    "status",
  ] as const;
  if (session.status !== "started") {
    if (fields.every((f) => session[f] === data[f]))
      return { score: session.score, status: session.status, contrast: null };
    fail(409, "Session already finalized with different results");
  }
  if (!consentGranted(db, profile.id))
    fail(403, "Consent was revoked; results cannot be stored");
  const elapsed = (Date.now() - new Date(session.created_at).getTime()) / 1000;
  if (data.duration_seconds > elapsed + 5)
    fail(422, "Duration exceeds elapsed session time");
  const settings = settingsFor(db, profile);
  if (data.engagement && !settings.camera_features)
    fail(403, "Camera features are turned off for this profile");
  Object.assign(session, data, { score: data.hits * 10 * session.difficulty });
  let contrast = null;
  if (data.status === "completed" && settings.contrast_mode === "adaptive") {
    const step = nextFellowContrast(
      settings.fellow_contrast,
      data.hits,
      data.attempts,
    );
    contrast = {
      previous: step.previous,
      current: step.current,
      reason: step.reason,
    };
    if (step.changed) {
      settings.fellow_contrast = step.current;
      settings.updated_at = now();
      db.contrast.unshift({
        profile_id: profile.id,
        created_at: now(),
        previous: step.previous,
        current: step.current,
        source: "adaptive",
        reason: step.reason,
      });
    }
  }
  audit(db, user, "session_finished");
  return { score: session.score, status: data.status, contrast };
});

/* clinician authorisation: parent-issued invite codes */

route("POST", "/profiles/:id/invites", ({ db, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent");
  const profile = profileFor(db, user, params[0]);
  const raw = randomToken(12)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .padEnd(8, "7")
    .slice(0, 8);
  const code = `${raw.slice(0, 4)}-${raw.slice(4)}`;
  const invite = {
    code,
    profile_id: profile.id,
    created_by: user.id,
    expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    used_by: null,
  };
  db.invites.unshift(invite);
  audit(db, user, "clinician_invite_created");
  return { code, expires_at: invite.expires_at };
});

route("GET", "/profiles/:id/clinicians", ({ db, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent");
  const profile = profileFor(db, user, params[0]);
  return {
    clinicians: db.links
      .filter((l) => l.profile_id === profile.id)
      .map((l) => ({
        id: l.clinician_id,
        username:
          db.users.find((u) => u.id === l.clinician_id)?.username ??
          "removed account",
        since: l.created_at,
      })),
    invites: db.invites
      .filter(
        (i) =>
          i.profile_id === profile.id && !i.used_by && i.expires_at > now(),
      )
      .map(({ code, expires_at }) => ({ code, expires_at })),
  };
});

route("DELETE", "/profiles/:id/clinicians/:cid", ({ db, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent");
  const profile = profileFor(db, user, params[0]);
  db.links = db.links.filter(
    (l) => !(l.profile_id === profile.id && l.clinician_id === params[1]),
  );
  audit(db, user, "clinician_access_revoked");
});

route("DELETE", "/profiles/:id/invites/:code", ({ db, params }) => {
  const user = currentUser(db);
  requireRole(user, "parent");
  const profile = profileFor(db, user, params[0]);
  db.invites = db.invites.filter(
    (i) =>
      !(
        i.profile_id === profile.id && i.code === decodeURIComponent(params[1])
      ),
  );
});

route("POST", "/clinic/link", ({ db, body }) => {
  const user = currentUser(db);
  requireRole(user, "clinician");
  onlyKeys(body, ["code"]);
  const code = String(body.code ?? "")
    .trim()
    .toUpperCase();
  const invite = db.invites.find(
    (i) => i.code === code && !i.used_by && i.expires_at > now(),
  );
  if (!invite)
    fail(
      404,
      "That code is not valid or has expired. Ask the parent for a new one.",
    );
  const { limit } = entitlements(db, user);
  const current = db.links.filter((l) => l.clinician_id === user.id).length;
  if (current >= limit)
    fail(
      402,
      `Your current access allows ${limit} linked patient${limit === 1 ? "" : "s"}. The Clinic plan (sandbox) allows more.`,
    );
  if (
    !db.links.some(
      (l) => l.clinician_id === user.id && l.profile_id === invite!.profile_id,
    )
  )
    db.links.push({
      clinician_id: user.id,
      profile_id: invite!.profile_id,
      granted_by: invite!.created_by,
      created_at: now(),
    });
  invite!.used_by = user.id;
  audit(db, user, "clinician_linked");
  const profile = db.profiles.find((p) => p.id === invite!.profile_id)!;
  return profileSummary(db, profile);
});

route("GET", "/clinic/caseload", ({ db }) => {
  const user = currentUser(db);
  requireRole(user, "clinician");
  const { limit, plan } = entitlements(db, user);
  return {
    plan,
    limit,
    patients: visibleProfiles(db, user).map((p) => caseloadRow(db, p)),
  };
});

route("DELETE", "/clinic/patients/:id", ({ db, params }) => {
  const user = currentUser(db);
  requireRole(user, "clinician");
  db.links = db.links.filter(
    (l) => !(l.clinician_id === user.id && l.profile_id === params[0]),
  );
  audit(db, user, "clinician_unlinked");
});

route("GET", "/clinic/export", ({ db }) => {
  const user = currentUser(db);
  requireRole(user, "clinician");
  requireEntitlement(db, user, "clinic-export", "Clinic");
  audit(db, user, "caseload_exported");
  return visibleProfiles(db, user).map((p) => ({
    ...caseloadRow(db, p),
    weekly: analyticsFor(db, p).weekly,
  }));
});

/* billing (sandbox) */

function subscriptionPayload(db: Database, user: UserRow) {
  const owner = subscriptionOwner(user);
  const sub = db.subscriptions[owner];
  return {
    ...entitlements(db, user),
    // The stored plan is reported even when cancelled; entitlements above stay empty then.
    plan: sub?.plan ?? null,
    status: sub?.status ?? "none",
    simulated: true,
    invoices: db.invoices.filter((i) => i.owner === owner).slice(0, 20),
  };
}

route("GET", "/subscription", ({ db }) => {
  const user = currentUser(db);
  requireRole(user, "parent", "clinician");
  return subscriptionPayload(db, user);
});

route("POST", "/subscription", ({ db, body }) => {
  const user = currentUser(db);
  requireRole(user, "parent", "clinician");
  onlyKeys(body, ["plan", "simulate_success"]);
  const plan = planById(
    oneOf(body, "plan", ["basic", "premium", "clinic"] as const),
  )!;
  if ((plan.audience === "clinic") !== (user.role === "clinician"))
    fail(
      422,
      user.role === "clinician"
        ? "Clinicians subscribe to the Clinic plan."
        : "The Clinic plan is for eye-care teams.",
    );
  const owner = subscriptionOwner(user);
  const ok = body.simulate_success !== false;
  db.invoices.unshift({
    id: `SBX-${randomToken(8).toUpperCase()}`,
    owner,
    item: `${plan.title} plan, 1 month`,
    amount: plan.price,
    status: ok ? "paid" : "declined",
    created_at: now(),
  });
  if (!ok) {
    audit(db, user, "sandbox_payment_declined");
    fail(402, "Sandbox payment declined. No money was charged.");
  }
  if (plan.audience === "family") {
    const count = visibleProfiles(db, user).length;
    if (count > plan.limit)
      fail(
        409,
        `You have ${count} profiles; ${plan.title} includes ${plan.limit}. Erase a profile first.`,
      );
  }
  db.subscriptions[owner] = {
    plan: plan.id,
    status: "active",
    updated_at: now(),
  };
  audit(db, user, "sandbox_plan_changed");
  return subscriptionPayload(db, user);
});

route("DELETE", "/subscription", ({ db }) => {
  const user = currentUser(db);
  requireRole(user, "parent", "clinician");
  const owner = subscriptionOwner(user);
  if (db.subscriptions[owner]) db.subscriptions[owner].status = "cancelled";
  audit(db, user, "subscription_cancelled");
});

route("POST", "/starter-kit/orders", ({ db, body }) => {
  const user = currentUser(db);
  requireRole(user, "parent", "clinician");
  onlyKeys(body, ["kit", "quantity", "simulate_success"]);
  const kit =
    STARTER_KITS.find((k) => k.id === body.kit) ?? fail(422, "Unknown kit");
  const quantity = num(body, "quantity", 1, 5, true);
  const ok = body.simulate_success !== false;
  const invoice = {
    id: `SBX-${randomToken(8).toUpperCase()}`,
    owner: subscriptionOwner(user),
    item: `${kit.title} × ${quantity}`,
    amount: Math.round(kit.price * quantity * 100) / 100,
    status: ok ? ("paid" as const) : ("declined" as const),
    created_at: now(),
  };
  db.invoices.unshift(invoice);
  audit(db, user, ok ? "sandbox_kit_ordered" : "sandbox_payment_declined");
  if (!ok) fail(402, "Sandbox payment declined. No money was charged.");
  return invoice;
});

/* data rights */

route("GET", "/export", ({ db }) => {
  const user = currentUser(db);
  requireRole(user, "parent");
  audit(db, user, "data_exported");
  return {
    exported_at: now(),
    storage: "This browser only (AmblyPlay static build)",
    account: {
      username: user.username,
      role: user.role,
      created_at: user.created_at,
    },
    subscription: subscriptionPayload(db, user),
    ai_opt_in: db.ai_opt_in[user.tenant_id!] === true,
    profiles: visibleProfiles(db, user).map((p) => ({
      ...profileSummary(db, p),
      settings: settingsFor(db, p),
      therapy_plan: planFor(db, p.id),
      consent_history: db.consents.filter((c) => c.profile_id === p.id),
      clinicians: db.links
        .filter((l) => l.profile_id === p.id)
        .map((l) => db.users.find((u) => u.id === l.clinician_id)?.username),
      analytics: analyticsFor(db, p),
    })),
    family_accounts: familyRows(db, user).map((u) => ({
      username: u.username,
      role: u.role,
    })),
  };
});

/* evaluation: questionnaires and page-load timings */

const LIKERT_ITEMS = { sus: 10, satisfaction: 6, clinician: 5 } as const;

export function susScore(answers: number[]) {
  // Brooke (1996): odd items contribute (x − 1), even items (5 − x); sum × 2.5.
  return (
    answers.reduce((s, a, i) => s + (i % 2 === 0 ? a - 1 : 5 - a), 0) * 2.5
  );
}

route("POST", "/surveys", ({ db, body }) => {
  const user = currentUser(db);
  onlyKeys(body, ["kind", "answers", "comment"]);
  const kind = oneOf(body, "kind", [
    "sus",
    "satisfaction",
    "clinician",
  ] as const);
  if (kind === "clinician") requireRole(user, "clinician");
  else requireRole(user, "parent", "clinician");
  const answers = body.answers;
  if (
    !Array.isArray(answers) ||
    answers.length !== LIKERT_ITEMS[kind] ||
    !answers.every((a) => Number.isInteger(a) && a >= 1 && a <= 5)
  )
    fail(422, "Please answer every statement (1–5).");
  const comment =
    typeof body.comment === "string" ? body.comment.trim().slice(0, 500) : "";
  const a = answers as number[];
  const score =
    kind === "sus"
      ? susScore(a)
      : Math.round((a.filter((x) => x >= 4).length / a.length) * 100);
  // Anonymous: the response is stored without the account id.
  db.surveys.unshift({
    id: newId(),
    kind,
    role: user.role,
    answers: a,
    comment,
    score,
    created_at: now(),
  });
  audit(db, user, `survey_${kind}`);
  return { score };
});

route("POST", "/perf", ({ db, body }) => {
  onlyKeys(body, ["page_load_ms", "dom_ready_ms", "lcp_ms"]);
  db.perf.unshift({
    page_load_ms: Math.round(num(body, "page_load_ms", 0, 120_000)),
    dom_ready_ms: Math.round(num(body, "dom_ready_ms", 0, 120_000)),
    lcp_ms:
      body.lcp_ms == null ? null : Math.round(num(body, "lcp_ms", 0, 120_000)),
    at: now(),
  });
});

export function evaluationSummary(db: Database) {
  const mean = (xs: number[]) =>
    xs.length
      ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10
      : null;
  const pick = (k: string) => db.surveys.filter((s) => s.kind === k);
  const sus = pick("sus");
  const sat = pick("satisfaction");
  const clin = pick("clinician");
  const loads = db.perf.map((p) => p.page_load_ms).sort((a, b) => a - b);
  const q = (p: number) =>
    loads.length
      ? loads[Math.min(loads.length - 1, Math.floor(p * loads.length))]
      : null;
  const finished = db.sessions.filter((s) => s.status === "completed").length;
  const demoTenants = new Set(
    db.users.filter((u) => u.demo).map((u) => u.tenant_id),
  );
  const real = db.sessions.filter((s) => !demoTenants.has(s.tenant_id));
  return {
    scope: "Responses and measurements stored in this browser only",
    sus: {
      responses: sus.length,
      mean: mean(sus.map((s) => s.score)),
      target: 70,
    },
    satisfaction: {
      responses: sat.length,
      positive: mean(sat.map((s) => s.score)),
      target: 75,
      target_responses: 20,
    },
    clinician: {
      responses: clin.length,
      positive: mean(clin.map((s) => s.score)),
      target_responses: 2,
    },
    completion: {
      started: db.sessions.length,
      completed: finished,
      rate: db.sessions.length
        ? Math.round((finished / db.sessions.length) * 100)
        : null,
      real_started: real.length,
      real_rate: real.length
        ? Math.round(
            (real.filter((s) => s.status === "completed").length /
              real.length) *
              100,
          )
        : null,
      target: 70,
    },
    page_load: {
      samples: loads.length,
      median_ms: q(0.5),
      p95_ms: q(0.95),
      target_ms: 3000,
    },
    responses: db.surveys.map(
      ({ kind, role, answers, comment, score, created_at }) => ({
        kind,
        role,
        answers,
        comment,
        score,
        created_at,
      }),
    ),
  };
}

route("GET", "/evaluation", ({ db }) => {
  const user = currentUser(db);
  requireRole(user, "admin");
  return evaluationSummary(db);
});

route("GET", "/admin/overview", ({ db }) => {
  const user = currentUser(db);
  requireRole(user, "admin");
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const today: Record<string, number> = {};
  for (const e of db.audit)
    if (e.created_at >= midnight.toISOString())
      today[e.action] = (today[e.action] ?? 0) + 1;
  return {
    accounts: db.users.length,
    active_sessions: 1,
    today,
    events: db.audit
      .slice(0, 50)
      .map(({ action, created_at }) => ({ action, created_at })),
    mode: "Static build: data stays in this browser; no medical claims",
  };
});

route("GET", "/plans", () => PLANS);

/* ---------------- entry point ---------------- */

let queue: Promise<unknown> = Promise.resolve();

/** Handle one API call. Calls are serialised so read-modify-write cycles never interleave. */
export function handle(
  method: string,
  path: string,
  body?: unknown,
): Promise<unknown> {
  const run = async () => {
    const clean = path.split("?")[0];
    const match = routes
      .filter(([m]) => m === method)
      .map(([, re, h]) => [clean.match(re), h] as const)
      .find(([m]) => m);
    if (!match) {
      const exists = routes.some(([, re]) => re.test(clean));
      return fail(
        exists ? 405 : 404,
        exists ? "Method not allowed" : "Not found",
      );
    }
    const db = load();
    const params = match[0]!.slice(1).map(decodeURIComponent);
    const payload = (body ?? {}) as Body;
    if (typeof payload !== "object" || Array.isArray(payload))
      fail(422, "Invalid request body");
    try {
      const result = await match[1]({ db, body: payload, params });
      save(db);
      return result === undefined ? undefined : structuredClone(result);
    } catch (error) {
      // Failed logins and declined sandbox payments must still be recorded.
      if (error instanceof ApiError && [401, 402, 429].includes(error.status))
        save(db);
      throw error;
    }
  };
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}
