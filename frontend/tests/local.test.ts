/**
 * Tests for the in-browser backend used by the GitHub Pages build.
 * They call the same handler the UI calls, with an in-memory store.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../src/api";
import { nextFellowContrast, recommend } from "../src/local/adaptive";
import {
  adherence,
  buildAnalytics,
  streakDays,
  dayKey,
  type SessionRow,
} from "../src/local/analytics";
import {
  aiCoach,
  coachInput,
  coachReport,
  parseAiReply,
} from "../src/local/coach";
import { handle, susScore } from "../src/local/server";
import { CONSENT_VERSION, defaultPlan, load, wipe } from "../src/local/store";

const memory = new Map<string, string>();
globalThis.sessionStorage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: () => null,
  length: 0,
} as Storage;

const call = <T = Record<string, unknown>>(
  method: string,
  path: string,
  body?: unknown,
) => handle(method, path, body) as Promise<T>;

async function status(promise: Promise<unknown>): Promise<number> {
  try {
    await promise;
    return 200;
  } catch (e) {
    if (e instanceof ApiError) return e.status;
    throw e;
  }
}

const PASSWORD = "correct-horse-42";
const ACKS = ["purpose", "data", "not-medical", "withdraw"];
const signUp = (username: string, role = "parent") =>
  call("POST", "/auth/register", {
    username,
    password: PASSWORD,
    role,
    accept_terms: true,
    adult: true,
  });
const signIn = (username: string) =>
  call("POST", "/auth/login", { username, password: PASSWORD });
const child = {
  nickname: "Ada",
  avatar: "owl",
  age_band: "7-9",
  weaker_eye: "right",
};

async function parentWithConsentedChild(username = "parent-a") {
  await signUp(username);
  const p = await call<{ id: string }>("POST", "/profiles", child);
  await call("POST", `/profiles/${p.id}/consent`, {
    granted: true,
    version: CONSENT_VERSION,
    acknowledgements: ACKS,
  });
  return p.id;
}

beforeEach(() => {
  wipe();
  memory.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("adaptive rules match backend/app/services/adaptive.py", () => {
  it("raises, lowers and keeps fellow-eye contrast with stated reasons", () => {
    expect(nextFellowContrast(0.3, 9, 10)).toMatchObject({
      current: 0.4,
      changed: true,
    });
    expect(nextFellowContrast(0.3, 4, 10)).toMatchObject({
      current: 0.25,
      changed: true,
    });
    expect(nextFellowContrast(0.3, 6, 10)).toMatchObject({
      current: 0.3,
      changed: false,
    });
    expect(nextFellowContrast(0.3, 7, 7).reason).toMatch(
      /fewer than 8 attempts/,
    );
    expect(nextFellowContrast(1, 10, 10).current).toBe(1);
    expect(nextFellowContrast(0.1, 0, 10).current).toBe(0.1);
  });

  it("recommends a pace from recent rounds", () => {
    expect(recommend([]).level).toBe(1);
    expect(
      recommend([
        [9, 10, 2],
        [9, 10, 2],
        [9, 10, 2],
      ]).level,
    ).toBe(3);
    expect(recommend([[2, 10, 3]]).level).toBe(2);
  });
});

describe("analytics", () => {
  const row = (
    daysAgo: number,
    status: SessionRow["status"],
    seconds = 120,
  ): SessionRow => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return {
      id: crypto.randomUUID(),
      profile_id: "p",
      game: "star-catcher",
      difficulty: 1,
      score: 0,
      hits: 8,
      attempts: 10,
      duration_seconds: seconds,
      status,
      reaction_ms: 500,
      created_at: d.toISOString(),
      fellow_contrast: 0.3,
      heatmap: null,
      engagement: null,
      metrics: null,
    };
  };

  it("counts a streak back from today or yesterday", () => {
    const today = new Date();
    const days = new Map([
      [dayKey(new Date(Date.now() - 86_400_000)), 1],
      [dayKey(new Date(Date.now() - 2 * 86_400_000)), 1],
    ]);
    expect(streakDays(days, today)).toBe(2);
  });

  it("completion rate is completed over all started rounds (proposal §7.4)", () => {
    const a = buildAnalytics(
      [
        row(0, "completed"),
        row(0, "started"),
        row(1, "abandoned"),
        row(1, "completed"),
      ],
      new Date(),
      { plan: defaultPlan() },
    );
    expect(a.completion_rate).toBe(50);
  });

  it("measures adherence against the plan over seven days", () => {
    const plan = { ...defaultPlan(), minutes_per_day: 10, days_per_week: 5 };
    const rows = [
      row(0, "completed", 600),
      row(1, "completed", 300),
      row(9, "completed", 600),
    ];
    const a = adherence(rows, plan, new Date());
    expect(a.played_minutes).toBe(15);
    expect(a.planned_minutes).toBe(50);
    expect(a.adherence).toBe(30);
    expect(a.days_met).toBe(1);
    expect(a.days_missed).toBe(4);
  });
});

describe("accounts", () => {
  it("registers with a password policy and signs in", async () => {
    expect(
      await status(
        call("POST", "/auth/register", {
          username: "weak",
          password: "short",
          role: "parent",
          accept_terms: true,
          adult: true,
        }),
      ),
    ).toBe(422);
    expect(
      await status(
        call("POST", "/auth/register", {
          username: "demo-x",
          password: PASSWORD,
          role: "parent",
          accept_terms: true,
          adult: true,
        }),
      ),
    ).toBe(422);
    expect(
      await status(
        call("POST", "/auth/register", {
          username: "mum",
          password: PASSWORD,
          role: "parent",
          accept_terms: false,
          adult: true,
        }),
      ),
    ).toBe(422);
    const user = await signUp("mum");
    expect(user).toMatchObject({
      username: "mum",
      role: "parent",
      plan: "basic",
    });
    expect(await status(signUp("mum"))).toBe(409);
    await call("POST", "/auth/logout");
    expect(await status(call("GET", "/auth/me"))).toBe(401);
    expect(await signIn("mum")).toMatchObject({ username: "mum" });
    // Only a hash is stored.
    expect(JSON.stringify(load())).not.toContain(PASSWORD);
  });

  it("locks an account for a minute after five wrong passwords", async () => {
    await signUp("dad");
    for (let i = 0; i < 5; i++)
      expect(
        await status(
          call("POST", "/auth/login", {
            username: "dad",
            password: "wrong-password-1",
          }),
        ),
      ).toBe(401);
    expect(await status(signIn("dad"))).toBe(429);
  }, 30_000);

  it("rejects unknown fields and unknown routes", async () => {
    expect(
      await status(
        call("POST", "/auth/login", {
          username: "a",
          password: "b",
          admin: true,
        }),
      ),
    ).toBe(422);
    expect(await status(call("GET", "/nope"))).toBe(404);
  });
});

describe("profiles, consent and play", () => {
  it("validates profiles and enforces the plan's profile limit", async () => {
    await signUp("parent-a");
    expect(
      await status(
        call("POST", "/profiles", { ...child, nickname: "<script>" }),
      ),
    ).toBe(422);
    expect(
      await status(call("POST", "/profiles", { ...child, weaker_eye: "both" })),
    ).toBe(422);
    await call("POST", "/profiles", child);
    await call("POST", "/profiles", { ...child, nickname: "Bo" });
    expect(
      await status(call("POST", "/profiles", { ...child, nickname: "Cy" })),
    ).toBe(409); // Basic = 2
  });

  it("sets the fellow channel from the weaker eye and swaps it on edit", async () => {
    await signUp("parent-a");
    const p = await call<{ id: string }>("POST", "/profiles", child); // weaker right
    expect(
      (await call("GET", `/profiles/${p.id}/settings`)).fellow_channel,
    ).toBe("red");
    await call("PATCH", `/profiles/${p.id}`, { weaker_eye: "left" });
    expect(
      (await call("GET", `/profiles/${p.id}/settings`)).fellow_channel,
    ).toBe("cyan");
  });

  it("requires the current consent version and every statement before play", async () => {
    await signUp("parent-a");
    const p = await call<{ id: string }>("POST", "/profiles", child);
    expect(
      await status(
        call("POST", `/profiles/${p.id}/sessions`, {
          game: "glow-finder",
          difficulty: 1,
        }),
      ),
    ).toBe(403);
    expect(
      await status(
        call("POST", `/profiles/${p.id}/consent`, {
          granted: true,
          version: "old",
          acknowledgements: ACKS,
        }),
      ),
    ).toBe(422);
    expect(
      await status(
        call("POST", `/profiles/${p.id}/consent`, {
          granted: true,
          version: CONSENT_VERSION,
          acknowledgements: ACKS.slice(1),
        }),
      ),
    ).toBe(422);
    await call("POST", `/profiles/${p.id}/consent`, {
      granted: true,
      version: CONSENT_VERSION,
      acknowledgements: ACKS,
    });
    const list = await call<{ consent: boolean; consent_version: string }[]>(
      "GET",
      "/profiles",
    );
    expect(list[0]).toMatchObject({
      consent: true,
      consent_version: CONSENT_VERSION,
    });
  });

  it("records a round, applies one adaptive contrast step and refuses rewrites", async () => {
    const id = await parentWithConsentedChild();
    const s = await call<{ id: string }>("POST", `/profiles/${id}/sessions`, {
      game: "star-catcher",
      difficulty: 2,
    });
    const result = {
      hits: 9,
      attempts: 10,
      duration_seconds: 1,
      reaction_ms: 500,
      status: "completed",
    };
    expect(
      await status(
        call("POST", `/sessions/${s.id}/finish`, { ...result, hits: 11 }),
      ),
    ).toBe(422);
    expect(
      await status(
        call("POST", `/sessions/${s.id}/finish`, {
          ...result,
          duration_seconds: 200,
        }),
      ),
    ).toBe(422);
    const done = await call<{ score: number; contrast: { current: number } }>(
      "POST",
      `/sessions/${s.id}/finish`,
      result,
    );
    expect(done.score).toBe(180);
    expect(done.contrast.current).toBe(0.4);
    expect((await call("POST", `/sessions/${s.id}/finish`, result)).score).toBe(
      180,
    ); // idempotent
    expect(
      await status(
        call("POST", `/sessions/${s.id}/finish`, { ...result, hits: 1 }),
      ),
    ).toBe(409);
    const a = await call<{ sessions: number; fellow_contrast: number }>(
      "GET",
      `/profiles/${id}/analytics`,
    );
    expect(a).toMatchObject({ sessions: 1, fellow_contrast: 0.4 });
  });

  it("stops storing results once consent is withdrawn", async () => {
    const id = await parentWithConsentedChild();
    const s = await call<{ id: string }>("POST", `/profiles/${id}/sessions`, {
      game: "star-catcher",
      difficulty: 1,
    });
    await call("POST", `/profiles/${id}/consent`, { granted: false });
    expect(
      await status(
        call("POST", `/sessions/${s.id}/finish`, {
          hits: 1,
          attempts: 2,
          duration_seconds: 1,
          reaction_ms: 1,
          status: "completed",
        }),
      ),
    ).toBe(403);
  });

  it("refuses camera aggregates unless the parent enabled camera features", async () => {
    const id = await parentWithConsentedChild();
    const s = await call<{ id: string }>("POST", `/profiles/${id}/sessions`, {
      game: "star-catcher",
      difficulty: 1,
    });
    const engagement = {
      face_present_ratio: 1,
      too_close_ratio: 0,
      median_distance_cm: 50,
      auto_pauses: 0,
      samples: 10,
    };
    expect(
      await status(
        call("POST", `/sessions/${s.id}/finish`, {
          hits: 1,
          attempts: 2,
          duration_seconds: 1,
          reaction_ms: 1,
          status: "completed",
          engagement,
        }),
      ),
    ).toBe(403);
  });
});

describe("isolation and clinician authorisation", () => {
  it("hides one family's child from another family and from unlinked clinicians", async () => {
    const id = await parentWithConsentedChild("parent-a");
    await signUp("parent-b");
    expect(await call("GET", "/profiles")).toEqual([]);
    expect(await status(call("GET", `/profiles/${id}/analytics`))).toBe(404);
    expect(await status(call("DELETE", `/profiles/${id}`))).toBe(404);
    await signUp("dr-who", "clinician");
    expect(await call("GET", "/profiles")).toEqual([]);
    expect(await status(call("GET", `/profiles/${id}/settings`))).toBe(404);
  });

  it("links a clinician only through a parent's invite, within bounds, until revoked", async () => {
    const id = await parentWithConsentedChild("parent-a");
    const { code } = await call<{ code: string }>(
      "POST",
      `/profiles/${id}/invites`,
    );
    await signUp("dr-who", "clinician");
    expect(
      await status(call("POST", "/clinic/link", { code: "WRONG-CODE" })),
    ).toBe(404);
    await call("POST", "/clinic/link", { code });
    expect(await status(call("POST", "/clinic/link", { code }))).toBe(404); // single use
    const caseload = await call<{ patients: { id: string }[] }>(
      "GET",
      "/clinic/caseload",
    );
    expect(caseload.patients.map((p) => p.id)).toEqual([id]);
    // Display parameters yes; family decisions no; plan within the parent's limit.
    await call("PATCH", `/profiles/${id}/settings`, { fellow_contrast: 0.5 });
    expect(
      await status(
        call("PATCH", `/profiles/${id}/settings`, { daily_minutes_limit: 60 }),
      ),
    ).toBe(403);
    expect(
      await status(
        call("PATCH", `/profiles/${id}/settings`, { fellow_contrast: 5 }),
      ),
    ).toBe(422);
    expect(
      await status(
        call("PUT", `/profiles/${id}/plan`, {
          minutes_per_day: 45,
          days_per_week: 5,
        }),
      ),
    ).toBe(422);
    expect(
      await call("PUT", `/profiles/${id}/plan`, {
        minutes_per_day: 20,
        days_per_week: 5,
      }),
    ).toMatchObject({ set_by: "clinician" });
    expect(
      await status(
        call("POST", `/profiles/${id}/sessions`, {
          game: "star-catcher",
          difficulty: 1,
        }),
      ),
    ).toBe(403);
    expect(await status(call("GET", "/clinic/export"))).toBe(402); // needs Clinic plan
    const me = await call<{ id: string }>("GET", "/auth/me");
    await signIn("parent-a");
    await call("DELETE", `/profiles/${id}/clinicians/${me.id}`);
    await signIn("dr-who");
    expect(await call("GET", "/profiles")).toEqual([]);
  });
});

describe("plans, entitlements and sandbox billing", () => {
  it("gates the AI coach on Premium and records sandbox payments", async () => {
    const id = await parentWithConsentedChild();
    expect(await status(call("GET", `/profiles/${id}/coach`))).toBe(402);
    expect(
      await status(
        call("POST", "/subscription", {
          plan: "premium",
          simulate_success: false,
        }),
      ),
    ).toBe(402);
    expect(
      await status(call("POST", "/subscription", { plan: "clinic" })),
    ).toBe(422);
    const sub = await call<{
      plan: string;
      entitlements: string[];
      invoices: { status: string; amount: number }[];
    }>("POST", "/subscription", { plan: "premium" });
    expect(sub.plan).toBe("premium");
    expect(sub.entitlements).toContain("ai-coach");
    expect(sub.invoices.map((i) => [i.status, i.amount])).toEqual([
      ["paid", 19.99],
      ["declined", 19.99],
    ]);
    const coach = await call<{
      report: { source: string };
      input: Record<string, unknown>;
    }>("GET", `/profiles/${id}/coach`);
    expect(coach.report.source).toBe("algorithmic");
    expect(JSON.stringify(coach.input)).not.toContain("Ada"); // no nickname in AI input
    await call("DELETE", "/subscription");
    expect(await status(call("GET", `/profiles/${id}/coach`))).toBe(402);
    expect(
      await status(
        call("POST", `/profiles/${id}/sessions`, {
          game: "star-catcher",
          difficulty: 1,
        }),
      ),
    ).toBe(402);
  });

  it("orders a Starter Kit in sandbox mode", async () => {
    await signUp("parent-a");
    const order = await call<{ amount: number; status: string }>(
      "POST",
      "/starter-kit/orders",
      { kit: "kit-family", quantity: 2 },
    );
    expect(order).toMatchObject({ amount: 20, status: "paid" });
  });
});

describe("evaluation instruments", () => {
  it("scores the SUS like Brooke (1996)", () => {
    expect(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3])).toBe(50);
    expect(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1])).toBe(100);
    expect(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5])).toBe(0);
  });

  it("stores anonymous answers and shows them only to the research admin", async () => {
    await signUp("parent-a");
    expect(
      await status(
        call("POST", "/surveys", { kind: "sus", answers: [5, 1, 5] }),
      ),
    ).toBe(422);
    expect(
      await call("POST", "/surveys", {
        kind: "sus",
        answers: [4, 2, 4, 2, 4, 2, 4, 2, 4, 2],
      }),
    ).toEqual({ score: 75 });
    expect(
      await status(
        call("POST", "/surveys", {
          kind: "clinician",
          answers: [5, 5, 5, 5, 5],
        }),
      ),
    ).toBe(403);
    expect(await status(call("GET", "/evaluation"))).toBe(403);
    expect(JSON.stringify(load().surveys)).not.toContain("parent-a");
    await call("POST", "/auth/demo", { role: "admin" });
    const e = await call<{ sus: { responses: number; mean: number } }>(
      "GET",
      "/evaluation",
    );
    expect(e.sus).toMatchObject({ responses: 1, mean: 75 });
  });
});

describe("AI coach safety", () => {
  async function demoAnalytics() {
    await call("POST", "/auth/demo", { role: "parent" });
    const [p] = await call<{ id: string }[]>("GET", "/profiles");
    return call<{
      report: ReturnType<typeof coachReport>;
      input: ReturnType<typeof coachInput>;
    }>("GET", `/profiles/${p.id}/coach`);
  }

  it("rejects clinical claims, invented difficulty jumps and malformed replies", async () => {
    const { input } = await demoAnalytics();
    const good = {
      difficulty: {
        level: input.rule_based_pace_level,
        reason: "Accuracy was steady.",
      },
      summary: ["Most rounds were completed."],
      engagement: ["Play happened on four days."],
      progress: ["Weekly minutes rose."],
      encouragement: "Great playing this week!",
    };
    expect(parseAiReply(JSON.stringify(good), input, "m")?.source).toBe("ai");
    expect(
      parseAiReply(
        JSON.stringify({ ...good, summary: ["Her vision is improving."] }),
        input,
        "m",
      ),
    ).toBeNull();
    expect(
      parseAiReply(
        JSON.stringify({ ...good, summary: ["This treatment works."] }),
        input,
        "m",
      ),
    ).toBeNull();
    expect(
      parseAiReply(
        JSON.stringify({
          ...good,
          difficulty: { level: input.rule_based_pace_level + 2, reason: "x" },
        }),
        input,
        "m",
      ),
    ).toBeNull();
    expect(parseAiReply("not json", input, "m")).toBeNull();
  });

  it("falls back to the algorithmic report without a key, on errors and on unsafe output", async () => {
    const { report, input } = await demoAnalytics();
    expect((await aiCoach(input, report, { apiKey: "" })).source).toBe(
      "algorithmic",
    );
    const failing = (async () =>
      new Response("", { status: 500 })) as typeof fetch;
    expect(
      (await aiCoach(input, report, { apiKey: "sk-test" }, failing)).note,
    ).toMatch(/error \(500\)/);
    const unsafe = (async () =>
      Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                difficulty: { level: 1, reason: "We diagnose amblyopia." },
              }),
            },
          },
        ],
      })) as typeof fetch;
    expect(
      (await aiCoach(input, report, { apiKey: "sk-test" }, unsafe)).source,
    ).toBe("algorithmic");
  });

  it("writes age-appropriate encouragement without clinical wording", async () => {
    const { report } = await demoAnalytics();
    expect(report.encouragement.length).toBeGreaterThan(5);
    expect(JSON.stringify(report)).not.toMatch(/diagnos|cure|treatment/i);
  });
});

describe("data rights", () => {
  it("exports the family's data and deletes the account with everything in it", async () => {
    const id = await parentWithConsentedChild();
    const data = await call<{
      profiles: { id: string; consent_history: unknown[] }[];
    }>("GET", "/export");
    expect(data.profiles[0]).toMatchObject({ id });
    expect(data.profiles[0].consent_history).toHaveLength(1);
    expect(
      await status(
        call("DELETE", "/auth/account", { password: "wrong-password-9" }),
      ),
    ).toBe(403);
    await call("DELETE", "/auth/account", { password: PASSWORD });
    const db = load();
    expect(db.users).toHaveLength(0);
    expect(db.profiles).toHaveLength(0);
    expect(db.consents).toHaveLength(0);
  });

  it("seeds the synthetic demo once and never with a usable password", async () => {
    await call("POST", "/auth/demo", { role: "parent" });
    await call("POST", "/auth/demo", { role: "clinician" });
    const db = load();
    expect(db.users.filter((u) => u.demo)).toHaveLength(5);
    expect(
      await status(
        call("POST", "/auth/login", { username: "demo-parent", password: "" }),
      ),
    ).toBe(401);
  });
});

describe("child progress", () => {
  it("levels up quickly at first and more slowly later", async () => {
    const { playerLevel } = await import("../src/local/analytics");
    expect(playerLevel(0)).toMatchObject({ level: 1, xp_to_next: 150 });
    expect(playerLevel(150).level).toBe(2);
    expect(playerLevel(600).level).toBe(3);
    expect(playerLevel(7500).level).toBe(8);
  });
});

describe("visual safety", () => {
  it("refuses new rounds once today's play limit is used up", async () => {
    const id = await parentWithConsentedChild();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(new Date().setHours(9, 0, 0, 0)));
    await call("PATCH", `/profiles/${id}/settings`, { daily_minutes_limit: 5 });
    const result = {
      hits: 5,
      attempts: 10,
      duration_seconds: 0,
      reaction_ms: 500,
      status: "completed",
    };
    for (let i = 0; i < 5; i++) {
      const s = await call<{ id: string }>("POST", `/profiles/${id}/sessions`, {
        game: "star-catcher",
        difficulty: 1,
      });
      vi.setSystemTime(Date.now() + 61_000);
      await call("POST", `/sessions/${s.id}/finish`, {
        ...result,
        duration_seconds: 60,
      });
    }
    expect(
      await status(
        call("POST", `/profiles/${id}/sessions`, {
          game: "star-catcher",
          difficulty: 1,
        }),
      ),
    ).toBe(409);
  });
});
