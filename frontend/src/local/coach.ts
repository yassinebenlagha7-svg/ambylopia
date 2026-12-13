/**
 * Personalisation coach (proposal §2.1 "AI-assisted personalisation").
 *
 * Two clearly labelled sources:
 *  - "algorithmic": deterministic rules over the child's real session data. Free,
 *    always available, reproducible, and the fallback for everything below.
 *  - "ai": an optional OpenAI call made from the browser with the user's own API
 *    key, only after the parent opts in. It receives anonymous aggregates (no
 *    nickname, no ids, no dates of birth), its output is validated, filtered for
 *    clinical claims, and it can never change training settings.
 *
 * Neither source diagnoses, measures vision or claims a treatment effect.
 */
import type { buildAnalytics } from "./analytics";

type Analytics = ReturnType<typeof buildAnalytics>;
type AgeBand = "4-6" | "7-9" | "10-12" | "13+";

export interface CoachReport {
  source: "algorithmic" | "ai";
  model?: string;
  generated_at: string;
  difficulty: { level: number; reason: string };
  summary: string[];
  engagement: string[];
  progress: string[];
  encouragement: string;
  note?: string;
}

const GAME_NAMES: Record<string, string> = {
  "star-catcher": "Star Catcher",
  "orbit-breaker": "Orbit Breaker",
  "pattern-pairs": "Pattern Pairs",
  "glow-finder": "Glow Finder",
  "comet-tracker": "Comet Tracker",
};

/** Anonymous aggregate input: the only data the optional AI call ever receives. */
export function coachInput(a: Analytics, ageBand: AgeBand) {
  const [prev, recent] = a.weekly.slice(-2);
  return {
    age_band: ageBand,
    rounds_completed: a.sessions,
    completion_rate_pct: a.completion_rate,
    overall_accuracy_pct: a.accuracy,
    this_week: recent ?? null,
    previous_week: prev ?? null,
    plan: {
      minutes_per_day: a.adherence.plan.minutes_per_day,
      days_per_week: a.adherence.plan.days_per_week,
    },
    adherence_pct: a.adherence.adherence,
    days_target_met_last_7: a.adherence.days_met,
    streak_days: a.streak,
    fellow_eye_contrast_pct:
      a.fellow_contrast == null ? null : Math.round(a.fellow_contrast * 100),
    rule_based_pace_level: a.recommendation.level,
    per_game_accuracy_pct: Object.fromEntries(
      Object.entries(a.per_game).map(([g, v]) => [
        GAME_NAMES[g] ?? g,
        v.accuracy,
      ]),
    ),
    camera_monitor: a.engagement
      ? {
          face_in_view_pct: a.engagement.face_present,
          too_close_pct: a.engagement.too_close,
        }
      : null,
  };
}
export type CoachInput = ReturnType<typeof coachInput>;

const ENCOURAGEMENT: Record<
  AgeBand,
  { start: string[]; streak: string[]; goal: string[]; keep: string[] }
> = {
  "4-6": {
    start: [
      "Pop on your magic glasses and let's find some stars! ⭐",
      "Your games are waiting. Ready, set, play!",
    ],
    streak: [
      "{n} days in a row! You are a super star! 🌟",
      "Wow, {n} days of play! High five! ✋",
    ],
    goal: ["You did your playtime today! Time to rest your eyes. 🎉"],
    keep: [
      "Great playing! Every game makes you a better explorer.",
      "You're doing great. Shall we play one more?",
    ],
  },
  "7-9": {
    start: [
      "Glasses on? Your first mission today is waiting!",
      "Pick a game and show those stars who's boss!",
    ],
    streak: [
      "{n}-day streak! Keep the chain going tomorrow.",
      "{n} days in a row: that's real explorer energy!",
    ],
    goal: ["Daily goal complete! Your eyes have earned a break."],
    keep: [
      "Nice work! Try to beat your best score in {game}.",
      "You're getting the hang of it. Keep going!",
    ],
  },
  "10-12": {
    start: [
      "New day, new high scores. Glasses on and go.",
      "Ready for today's session? Pick your favourite game.",
    ],
    streak: [
      "{n}-day streak. Consistency is your superpower.",
      "{n} days straight. Impressive focus!",
    ],
    goal: ["Today's goal is done. Nicely handled."],
    keep: [
      "Solid session. Can you top your {game} record?",
      "Good progress. A few more rounds and you'll hit today's goal.",
    ],
  },
  "13+": {
    start: [
      "Today's session is ready when you are.",
      "Pick a game to start today's session.",
    ],
    streak: [
      "{n}-day streak. Well done keeping it up.",
      "{n} days in a row. That consistency matters.",
    ],
    goal: ["Today's goal is complete. Good work."],
    keep: [
      "Good session. Your best game lately is {game}.",
      "Keep it up: you're close to today's goal.",
    ],
  },
};

function pick<T>(items: T[], seed: string): T {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return items[h % items.length];
}

function bestGame(a: Analytics): string | null {
  const entries = Object.entries(a.per_game).filter(([, v]) => v.sessions >= 2);
  if (!entries.length) return null;
  entries.sort((x, y) => y[1].accuracy - x[1].accuracy);
  return GAME_NAMES[entries[0][0]] ?? entries[0][0];
}

/** Deterministic, explainable report from real session data. */
export function coachReport(
  a: Analytics,
  ageBand: AgeBand,
  today = new Date(),
): CoachReport {
  const [prev, recent] = a.weekly.slice(-2);
  const adh = a.adherence;
  const best = bestGame(a);
  const summary: string[] = [];
  const engagement: string[] = [];
  const progress: string[] = [];

  if (!a.sessions) {
    summary.push("No completed rounds yet, so there is nothing to summarise.");
  } else {
    summary.push(
      `${a.sessions} completed rounds, with ${a.accuracy}% of targets caught overall.`,
    );
    if (recent?.accuracy != null && prev?.accuracy != null) {
      const d = recent.accuracy - prev.accuracy;
      summary.push(
        Math.abs(d) < 5
          ? `Accuracy this week (${recent.accuracy}%) is similar to last week (${prev.accuracy}%).`
          : `Accuracy this week is ${recent.accuracy}%, ${d > 0 ? "up" : "down"} from ${prev.accuracy}% last week.`,
      );
    }
    if (best)
      summary.push(`Highest accuracy so far: ${best} (at least two rounds).`);
  }

  engagement.push(
    `${adh.played_minutes} of ${adh.planned_minutes} planned minutes in the last 7 days (${adh.adherence}% of the plan); daily target met on ${adh.days_met} day${adh.days_met === 1 ? "" : "s"}.`,
  );
  if (a.sessions >= 3)
    engagement.push(
      a.completion_rate >= 70
        ? `${a.completion_rate}% of started rounds were finished.`
        : `Only ${a.completion_rate}% of started rounds were finished. Shorter or easier rounds may help.`,
    );
  if (adh.adherence < 50 && a.sessions > 0)
    engagement.push(
      "Play has been below plan. Short sessions at a fixed time of day often help.",
    );
  if (a.streak >= 3)
    engagement.push(`Current streak: ${a.streak} days in a row.`);
  if (a.engagement)
    engagement.push(
      `Camera monitor: face in view ${a.engagement.face_present}% of monitored time; too close ${a.engagement.too_close}%.`,
    );

  const minutes = a.weekly.map((w) => w.minutes);
  const firstActive = minutes.findIndex((m) => m > 0);
  if (firstActive >= 0 && minutes.length - firstActive >= 3) {
    const early =
      minutes.slice(firstActive, firstActive + 2).reduce((s, m) => s + m, 0) /
      2;
    const late = minutes.slice(-2).reduce((s, m) => s + m, 0) / 2;
    progress.push(
      `Weekly play time went from about ${Math.round(early)} to ${Math.round(late)} minutes per week.`,
    );
  }
  const history = [
    ...(a.contrast_history as { previous: number; current: number }[]),
  ].reverse();
  if (history.length)
    progress.push(
      `Fellow-eye contrast moved from ${Math.round(history[0].previous * 100)}% to ${Math.round((a.fellow_contrast ?? 0) * 100)}% over ${history.length} change${history.length === 1 ? "" : "s"}. This is a game setting, not a vision measurement.`,
    );
  const earned = a.achievements.filter((x) => x.earned).length;
  progress.push(
    `${earned} of ${a.achievements.length} badges earned; player level ${a.progress.level}.`,
  );

  const msgs = ENCOURAGEMENT[ageBand];
  const seed = today.toDateString();
  const encouragement = (
    a.progress.daily_goal_met
      ? pick(msgs.goal, seed)
      : a.streak >= 2
        ? pick(msgs.streak, seed)
        : a.sessions === 0 || a.today_minutes === 0
          ? pick(msgs.start, seed)
          : pick(msgs.keep, seed)
  )
    .replace("{n}", String(a.streak))
    .replace("{game}", best ?? "your favourite game");

  return {
    source: "algorithmic",
    generated_at: today.toISOString(),
    difficulty: {
      level: a.recommendation.level,
      reason: a.recommendation.reason,
    },
    summary,
    engagement,
    progress,
    encouragement,
  };
}

/* ---------------- optional OpenAI call ---------------- */

export const AI_ENDPOINT = "https://api.openai.com/v1/chat/completions";
export const DEFAULT_MODEL = "gpt-4o-mini";
const CALLS_PER_HOUR = 10;
const CLINICAL_CLAIMS =
  /diagnos|\bcured?\b|\btreat(s|ed|ment)?\b|prescri|visual acuity|eyesight (is|has|will)|vision (is|has|will) (improv|better|worse)|(improv|better)(ed|ing)? (vision|eyesight|sight)|recover/i;

const SYSTEM_PROMPT = `You write short progress notes for AmblyPlay, a student research prototype of dichoptic games for children. It is not a medical device.
Strict rules:
- Use ONLY the numbers in the user's JSON. Never invent data.
- Describe game play only. Never diagnose, never mention treatment, cure, prescription, visual acuity, or claim that vision improved or worsened.
- The difficulty level must be an integer 1-5 and differ by at most 1 from rule_based_pace_level.
- Encouragement must suit the child's age_band, be positive, max 25 words, no pressure.
Reply with JSON: {"difficulty":{"level":int,"reason":string},"summary":[string],"engagement":[string],"progress":[string],"encouragement":string}. Each list has 1-3 sentences, each under 40 words.`;

function strings(v: unknown, max: number): string[] | null {
  if (!Array.isArray(v) || !v.length || v.length > 4) return null;
  const out = v.filter(
    (s): s is string =>
      typeof s === "string" && s.length > 0 && s.length <= max,
  );
  return out.length === v.length ? out : null;
}

/** Validate an AI reply against the schema and safety rules; null when unusable. */
export function parseAiReply(
  text: string,
  input: CoachInput,
  model: string,
): CoachReport | null {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  const d = raw.difficulty as { level?: unknown; reason?: unknown } | undefined;
  const summary = strings(raw.summary, 300);
  const engagement = strings(raw.engagement, 300);
  const progress = strings(raw.progress, 300);
  const enc =
    typeof raw.encouragement === "string" ? raw.encouragement.trim() : "";
  if (
    !d ||
    !Number.isInteger(d.level) ||
    Math.abs((d.level as number) - input.rule_based_pace_level) > 1 ||
    (d.level as number) < 1 ||
    (d.level as number) > 5 ||
    typeof d.reason !== "string" ||
    !summary ||
    !engagement ||
    !progress ||
    !enc ||
    enc.length > 220
  )
    return null;
  const all = [d.reason, ...summary, ...engagement, ...progress, enc].join(" ");
  if (CLINICAL_CLAIMS.test(all)) return null;
  return {
    source: "ai",
    model,
    generated_at: new Date().toISOString(),
    difficulty: { level: d.level as number, reason: d.reason as string },
    summary,
    engagement,
    progress,
    encouragement: enc,
  };
}

function budget(): { ok: boolean; record: () => void } {
  const key = "amblyplay-ai-calls";
  const hourAgo = Date.now() - 3_600_000;
  const calls = (
    JSON.parse(sessionStorage.getItem(key) ?? "[]") as number[]
  ).filter((t) => t > hourAgo);
  return {
    ok: calls.length < CALLS_PER_HOUR,
    record: () =>
      sessionStorage.setItem(key, JSON.stringify([...calls, Date.now()])),
  };
}

/**
 * Ask OpenAI for a report. Always resolves: any failure (no key, network, rate
 * limit, invalid or unsafe output) returns the algorithmic report with a note.
 */
export async function aiCoach(
  input: CoachInput,
  fallback: CoachReport,
  config: { apiKey: string; model?: string },
  fetcher: typeof fetch = fetch,
): Promise<CoachReport> {
  const model = config.model || DEFAULT_MODEL;
  const cacheKey = `amblyplay-ai-cache:${model}:${JSON.stringify(input)}`;
  const cached = sessionStorage.getItem(cacheKey);
  if (cached) return JSON.parse(cached) as CoachReport;
  const back = (note: string): CoachReport => ({ ...fallback, note });
  if (!config.apiKey.startsWith("sk-"))
    return back("No valid OpenAI API key was provided.");
  const limit = budget();
  if (!limit.ok)
    return back(
      `AI limit reached (${CALLS_PER_HOUR} requests per hour). Showing the algorithmic report.`,
    );
  limit.record();
  try {
    const response = await fetcher(AI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 700,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: JSON.stringify(input) },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok)
      return back(
        `The AI service answered with an error (${response.status}). Showing the algorithmic report.`,
      );
    const payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const report = parseAiReply(
      payload.choices?.[0]?.message?.content ?? "",
      input,
      model,
    );
    if (!report)
      return back(
        "The AI reply did not pass validation or safety checks. Showing the algorithmic report.",
      );
    sessionStorage.setItem(cacheKey, JSON.stringify(report));
    return report;
  } catch {
    return back(
      "The AI service could not be reached. Showing the algorithmic report.",
    );
  }
}
