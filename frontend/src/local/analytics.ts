/**
 * Progress analytics, ported from backend/app/services/analytics.py, plus the
 * adherence, weekly comparison and child-progress (XP, daily goal) figures that
 * the proposal's parent and clinician dashboards need.
 *
 * Everything here describes *game play*. Heatmaps show where on the screen
 * targets were caught; they are not a visual-field test.
 */
import { recommend } from "./adaptive";

export const HEATMAP_COLS = 4;
export const HEATMAP_ROWS = 3;
export const HEATMAP_CELLS = HEATMAP_COLS * HEATMAP_ROWS;
export const GAMES = [
  "star-catcher",
  "orbit-breaker",
  "pattern-pairs",
  "glow-finder",
  "comet-tracker",
] as const;
/** Level n starts at XP_STEP·(n−1)² experience points: fast early levels, slower later. */
export const XP_STEP = 150;
export function playerLevel(xp: number) {
  const level = Math.floor(Math.sqrt(xp / XP_STEP)) + 1;
  const from = XP_STEP * (level - 1) ** 2;
  const to = XP_STEP * level ** 2;
  return {
    xp,
    level,
    level_progress: Math.round(((xp - from) / (to - from)) * 100),
    xp_to_next: to - xp,
  };
}

export interface SessionRow {
  id: string;
  profile_id: string;
  game: string;
  difficulty: number;
  score: number;
  hits: number;
  attempts: number;
  duration_seconds: number;
  status: "started" | "completed" | "abandoned";
  reaction_ms: number;
  created_at: string;
  fellow_contrast: number | null;
  heatmap: { hits: number[]; misses: number[] } | null;
  engagement: {
    face_present_ratio: number;
    too_close_ratio: number;
    median_distance_cm: number | null;
    auto_pauses: number;
    samples: number;
  } | null;
  metrics: { contrast_threshold?: number; on_target_ratio?: number } | null;
}

export interface TherapyPlan {
  minutes_per_day: number;
  days_per_week: number;
  set_by: "default" | "parent" | "clinician";
  updated_at: string;
}

const pctOf = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Local calendar day (YYYY-MM-DD): families think in their own days, not UTC. */
export function dayKey(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
}

export function streakDays(days: Map<string, number>, today: Date): number {
  let cursor = days.get(dayKey(today)) ? today : addDays(today, -1);
  let streak = 0;
  while (days.get(dayKey(cursor))) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function aggregateHeatmap(rows: SessionRow[], limit = 20) {
  const hits = new Array<number>(HEATMAP_CELLS).fill(0);
  const misses = new Array<number>(HEATMAP_CELLS).fill(0);
  let used = 0;
  for (const row of rows) {
    if (used >= limit) break;
    const grid = row.heatmap;
    if (!grid || grid.hits.length !== HEATMAP_CELLS) continue;
    used += 1;
    for (let i = 0; i < HEATMAP_CELLS; i++) {
      hits[i] += grid.hits[i];
      misses[i] += grid.misses[i];
    }
  }
  if (!used) return null;
  const half = HEATMAP_COLS / 2;
  const side = (from: number, to: number) => {
    let h = 0;
    let m = 0;
    for (let r = 0; r < HEATMAP_ROWS; r++)
      for (let c = from; c < to; c++) {
        h += hits[r * HEATMAP_COLS + c];
        m += misses[r * HEATMAP_COLS + c];
      }
    return { events: h + m, accuracy: h + m ? pctOf(h, h + m) : null };
  };
  return {
    cols: HEATMAP_COLS,
    rows: HEATMAP_ROWS,
    sessions: used,
    cells: hits.map((h, i) => ({
      hits: h,
      misses: misses[i],
      accuracy: h + misses[i] ? pctOf(h, h + misses[i]) : null,
    })),
    left: side(0, half),
    right: side(half, HEATMAP_COLS),
  };
}

export function engagementSummary(rows: SessionRow[]) {
  const samples = rows
    .flatMap((r) => (r.engagement ? [r.engagement] : []))
    .slice(0, 20);
  if (!samples.length) return null;
  const distances = samples.flatMap((s) =>
    s.median_distance_cm ? [s.median_distance_cm] : [],
  );
  return {
    sessions: samples.length,
    face_present: Math.round(
      median(samples.map((s) => s.face_present_ratio)) * 100,
    ),
    too_close: Math.round(
      median(samples.map((s) => s.too_close_ratio ?? 0)) * 100,
    ),
    median_distance_cm: distances.length ? Math.round(median(distances)) : null,
    auto_pauses: samples.reduce((s, e) => s + (e.auto_pauses ?? 0), 0),
  };
}

export function achievements(
  done: SessionRow[],
  streak: number,
  contrast: number | null,
) {
  const gamesPlayed = new Set(done.map((r) => r.game));
  const totalHits = done.reduce((s, r) => s + r.hits, 0);
  const best = Math.max(
    0,
    ...done.filter((r) => r.attempts >= 10).map((r) => r.hits / r.attempts),
  );
  const rules: [string, string, string, number, number][] = [
    [
      "first-round",
      "First discovery",
      "Complete your first round.",
      done.length,
      1,
    ],
    ["ten-rounds", "Regular explorer", "Complete ten rounds.", done.length, 10],
    ["streak-3", "Three-day rhythm", "Play on three days in a row.", streak, 3],
    ["streak-7", "Week of wonder", "Play on seven days in a row.", streak, 7],
    [
      "all-games",
      "Grand tour",
      "Try every game.",
      gamesPlayed.size,
      GAMES.length,
    ],
    [
      "hundred-hits",
      "Hundred sparks",
      "Collect 100 successful actions.",
      totalHits,
      100,
    ],
    [
      "sharp-round",
      "Sharp eyes",
      "Reach 90% accuracy in a round with 10+ attempts.",
      Math.round(best * 100),
      90,
    ],
    [
      "balanced",
      "Halfway to balance",
      "Fellow-eye contrast reaches 50%.",
      Math.round((contrast ?? 0) * 100),
      50,
    ],
  ];
  return rules.map(([id, title, description, value, target]) => ({
    id,
    title,
    description,
    earned: value >= target,
    progress: Math.min(100, pctOf(value, target)),
  }));
}

export function insights(
  done: SessionRow[],
  heatmap: ReturnType<typeof aggregateHeatmap>,
): { kind: string; text: string }[] {
  const notes: { kind: string; text: string }[] = [];
  const scored = done.filter((r) => r.attempts >= 5);
  if (scored.length >= 6) {
    const acc = (rs: SessionRow[]) =>
      pctOf(
        rs.reduce((s, r) => s + r.hits, 0),
        rs.reduce((s, r) => s + r.attempts, 0),
      );
    const nowAcc = acc(scored.slice(0, 3));
    const thenAcc = acc(scored.slice(3, 6));
    const delta = nowAcc - thenAcc;
    notes.push({
      kind: "trend",
      text:
        Math.abs(delta) >= 5
          ? `Accuracy ${delta > 0 ? "rose" : "fell"} from ${thenAcc}% to ${nowAcc}% comparing the last three rounds with the three before.`
          : `Accuracy is steady at about ${nowAcc}% recently.`,
    });
  }
  if (heatmap) {
    const { left, right } = heatmap;
    if (
      left.accuracy !== null &&
      right.accuracy !== null &&
      Math.min(left.events, right.events) >= 30 &&
      Math.abs(left.accuracy - right.accuracy) >= 15
    ) {
      const better = left.accuracy > right.accuracy ? "left" : "right";
      notes.push({
        kind: "spatial",
        text: `Targets on the ${better} side of the screen were caught more often (${left.accuracy}% left vs ${right.accuracy}% right). This describes game play only and is not a vision measurement.`,
      });
    }
  }
  const thresholds = done.flatMap((r) =>
    r.game === "glow-finder" && r.metrics?.contrast_threshold
      ? [r.metrics.contrast_threshold]
      : [],
  );
  if (thresholds.length >= 2) {
    const latest = thresholds[0];
    const first = thresholds[thresholds.length - 1];
    notes.push({
      kind: "contrast",
      text: `In Glow Finder, the faintest glow found went from ${Math.round(first * 100)}% to ${Math.round(latest * 100)}% contrast over ${thresholds.length} rounds (lower is finer).`,
    });
  }
  if (!notes.length)
    notes.push({
      kind: "info",
      text: "Play a few more rounds to unlock personal insights.",
    });
  return notes;
}

/** Played minutes against the therapy plan over the last seven days (today included). */
export function adherence(rows: SessionRow[], plan: TherapyPlan, today: Date) {
  const minutesByDay = new Map<string, number>();
  for (const r of rows) {
    const k = dayKey(r.created_at);
    minutesByDay.set(k, (minutesByDay.get(k) ?? 0) + r.duration_seconds / 60);
  }
  const week = [...Array(7).keys()].reverse().map((i) => {
    const date = dayKey(addDays(today, -i));
    const minutes = Math.round((minutesByDay.get(date) ?? 0) * 10) / 10;
    return { date, minutes, met: minutes >= plan.minutes_per_day };
  });
  const planned = plan.minutes_per_day * plan.days_per_week;
  const played = week.reduce((s, d) => s + d.minutes, 0);
  const daysMet = week.filter((d) => d.met).length;
  return {
    plan,
    week,
    played_minutes: Math.round(played * 10) / 10,
    planned_minutes: planned,
    adherence: Math.min(100, pctOf(played, planned)),
    days_met: daysMet,
    days_missed: Math.max(0, plan.days_per_week - daysMet),
    last_played: rows[0]?.created_at ?? null,
  };
}

/** Minutes, rounds and accuracy per week for the last `weeks` weeks, oldest first. */
export function weekly(rows: SessionRow[], today: Date, weeks = 8) {
  return [...Array(weeks).keys()].reverse().map((w) => {
    const end = addDays(today, -7 * w);
    const start = addDays(end, -6);
    const from = dayKey(start);
    const to = dayKey(end);
    const inWeek = rows.filter((r) => {
      const k = dayKey(r.created_at);
      return k >= from && k <= to;
    });
    const done = inWeek.filter((r) => r.status === "completed");
    const attempts = done.reduce((s, r) => s + r.attempts, 0);
    return {
      week_start: from,
      minutes:
        Math.round(
          (inWeek.reduce((s, r) => s + r.duration_seconds, 0) / 60) * 10,
        ) / 10,
      rounds: done.length,
      accuracy: attempts
        ? pctOf(
            done.reduce((s, r) => s + r.hits, 0),
            attempts,
          )
        : null,
    };
  });
}

export function buildAnalytics(
  rows: SessionRow[],
  today: Date,
  opts: {
    contrast?: number | null;
    contrastHistory?: unknown[];
    dailyLimit?: number | null;
    plan: TherapyPlan;
  },
) {
  const done = rows.filter((r) => r.status === "completed");
  const attempts = done.reduce((s, r) => s + r.attempts, 0);
  const daily = new Map<string, number>();
  for (const r of done)
    daily.set(dayKey(r.created_at), (daily.get(dayKey(r.created_at)) ?? 0) + 1);
  const streak = streakDays(daily, today);
  const todayKey = dayKey(today);
  const todaySeconds = rows
    .filter((r) => dayKey(r.created_at) === todayKey)
    .reduce((s, r) => s + r.duration_seconds, 0);
  const perGame: Record<
    string,
    { sessions: number; accuracy: number; best_score: number }
  > = {};
  for (const game of GAMES) {
    const played = done.filter((r) => r.game === game);
    if (played.length)
      perGame[game] = {
        sessions: played.length,
        accuracy: pctOf(
          played.reduce((s, r) => s + r.hits, 0),
          played.reduce((s, r) => s + r.attempts, 0),
        ),
        best_score: Math.max(...played.map((r) => r.score)),
      };
  }
  const heatmap = aggregateHeatmap(done);
  const contrast = opts.contrast ?? null;
  // One experience point per 10 game points (hits × pace level).
  const xp = Math.round(done.reduce((s, r) => s + r.score, 0) / 10);
  const todayMinutes = Math.round((todaySeconds / 60) * 10) / 10;
  const goal = Math.min(opts.plan.minutes_per_day, opts.dailyLimit ?? Infinity);
  return {
    sessions: done.length,
    minutes:
      Math.round((rows.reduce((s, r) => s + r.duration_seconds, 0) / 60) * 10) /
      10,
    accuracy: pctOf(
      done.reduce((s, r) => s + r.hits, 0),
      attempts,
    ),
    streak,
    // Proposal §7.4: share of *started* rounds that were completed (unfinished ones count).
    completion_rate: pctOf(done.length, rows.length),
    today_minutes: todayMinutes,
    daily_limit: opts.dailyLimit ?? null,
    recommendation: recommend(
      done.map((r) => [r.hits, r.attempts, r.difficulty]),
    ),
    fellow_contrast: contrast,
    daily: [...Array(14).keys()].reverse().map((i) => {
      const date = dayKey(addDays(today, -i));
      return { date, sessions: daily.get(date) ?? 0 };
    }),
    trend: done
      .slice(0, 30)
      .reverse()
      .map((r) => ({
        date: r.created_at,
        game: r.game,
        accuracy: r.attempts ? pctOf(r.hits, r.attempts) : null,
        fellow_contrast: r.fellow_contrast,
      })),
    per_game: perGame,
    heatmap,
    engagement: engagementSummary(done),
    contrast_history: opts.contrastHistory ?? [],
    achievements: achievements(done, streak, contrast),
    insights: insights(done, heatmap),
    history: rows.slice(0, 30).map((r) => ({
      id: r.id,
      game: r.game,
      score: r.score,
      difficulty: r.difficulty,
      status: r.status,
      duration_seconds: r.duration_seconds,
      accuracy: r.attempts ? pctOf(r.hits, r.attempts) : null,
      fellow_contrast: r.fellow_contrast,
      created_at: r.created_at,
    })),
    window: "Latest 500 sessions",
    adherence: adherence(rows, opts.plan, today),
    weekly: weekly(rows, today),
    progress: {
      ...playerLevel(xp),
      daily_goal_minutes: goal,
      daily_goal_met: todayMinutes >= goal,
    },
  };
}
