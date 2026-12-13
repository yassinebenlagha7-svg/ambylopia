import {
  Activity,
  Award,
  Camera,
  Contrast,
  Flame,
  Gamepad2,
  Lightbulb,
  Play,
  Target,
  Timer,
  TrendingUp,
} from "lucide-react";
import {
  gameName,
  LOCAL,
  type Analytics,
  type Profile,
  type User,
} from "../api";
import { ActivityBars, LineChart, SpatialHeatmap } from "../charts/Charts";
import { WeekBars } from "../charts/WeekBars";
import type { CoachReport } from "../local/coach";
import {
  Banner,
  Card,
  Empty,
  Loading,
  PageHead,
  ProfilePicker,
  Stat,
  avatars,
  percent,
  shortDate,
} from "../components/ui";
import type { Route } from "../hooks";
import { useResource } from "../hooks";

interface Props {
  user: User;
  profiles: Profile[];
  profile?: Profile;
  onSelect: (id: string) => void;
  go: (route: Route) => void;
}

export function Achievements({ items }: { items: Analytics["achievements"] }) {
  return (
    <div className="achievements">
      {items.map((a) => (
        <div key={a.id} className={`achievement ${a.earned ? "earned" : ""}`}>
          <span className="medal">
            <Award size={22} aria-hidden="true" />
          </span>
          <strong>{a.title}</strong>
          <p>{a.description}</p>
          <span
            className={`badge ${a.earned ? "good" : ""}`}
            style={{ justifySelf: "center" }}
          >
            {a.earned ? "Earned" : `${a.progress}%`}
          </span>
        </div>
      ))}
    </div>
  );
}

const insightIcon = {
  trend: TrendingUp,
  spatial: Target,
  contrast: Contrast,
  info: Lightbulb,
} as Record<string, typeof TrendingUp>;

export function Insights({ items }: { items: Analytics["insights"] }) {
  return (
    <div>
      {items.map((note, i) => {
        const Icon = insightIcon[note.kind] ?? Lightbulb;
        return (
          <div className="insight" key={i}>
            <span className="insight-icon">
              <Icon size={18} aria-hidden="true" />
            </span>
            <p>{note.text}</p>
          </div>
        );
      })}
    </div>
  );
}

export function accuracyPoints(a: Analytics) {
  return a.trend.map((t) => ({
    label: shortDate(t.date),
    value: t.accuracy,
    detail: gameName(t.game),
  }));
}

export function contrastPoints(a: Analytics) {
  const history = [...a.contrast_history].reverse();
  if (!history.length) return [];
  return [
    {
      label: shortDate(history[0].created_at),
      value: Math.round(history[0].previous * 100),
      detail: "Start",
    },
    ...history.map((c) => ({
      label: shortDate(c.created_at),
      value: Math.round(c.current * 100),
      detail: c.source === "adaptive" ? "Adaptive step" : `Set by ${c.source}`,
    })),
  ];
}

function ChildHome({
  a,
  profile,
  go,
}: {
  a: Analytics;
  profile: Profile;
  go: Props["go"];
}) {
  const limit = a.daily_limit ?? 20;
  const left = Math.max(0, Math.round(limit - a.today_minutes));
  const goal = a.progress?.daily_goal_minutes ?? limit;
  return (
    <>
      <section className="hero">
        <div>
          <span className="eyebrow">Your play space</span>
          <h1>
            Ready to play, {profile.nickname.split(" ")[0]}?{" "}
            {avatars[profile.avatar]}
          </h1>
          <p>
            Put on your red and blue glasses. You have {left} minute
            {left === 1 ? "" : "s"} of play left today.
          </p>
          {LOCAL && <Encouragement profile={profile} />}
          <div className="row">
            <button
              className="btn big"
              onClick={() => go("games")}
              disabled={!profile.consent || left === 0}
            >
              <Play size={20} aria-hidden="true" /> Let's play
            </button>
          </div>
        </div>
        <HeroArt />
      </section>
      {!profile.consent && (
        <Banner kind="info">
          Ask a grown-up to switch on play for your profile.
        </Banner>
      )}
      <div className="grid stats section">
        <Stat
          label={a.progress ? "Today's goal" : "Played today"}
          value={a.today_minutes}
          unit={`of ${goal} min`}
          icon={Timer}
          meter={(a.today_minutes / goal) * 100}
          note={a.progress?.daily_goal_met ? "Goal reached! ⭐" : undefined}
        />
        {a.progress && (
          <Stat
            label="Explorer level"
            value={a.progress.level}
            icon={Award}
            meter={a.progress.level_progress}
            note={`${a.progress.xp_to_next} points to level ${a.progress.level + 1}`}
          />
        )}
        <Stat label="Day streak" value={a.streak} unit="days" icon={Flame} />
        <Stat label="Rounds" value={a.sessions} icon={Gamepad2} />
      </div>
      <Card title="Your badges" className="section">
        <Achievements items={a.achievements} />
      </Card>
    </>
  );
}

function Encouragement({ profile }: { profile: Profile }) {
  const { data } = useResource<{ report: CoachReport }>(
    `/profiles/${profile.id}/coach`,
  );
  if (!data) return null;
  return <p className="encourage">{data.report.encouragement}</p>;
}

function Adherence({ a }: { a: Analytics }) {
  if (!a.adherence || !a.weekly) return null;
  const adh = a.adherence;
  return (
    <div className="grid cols-2 section">
      <Card
        title="Practice plan, last 7 days"
        description={`Plan: ${adh.plan.minutes_per_day} min on ${adh.plan.days_per_week} days a week (set by ${adh.plan.set_by}).`}
      >
        <div className="adherence-head">
          <span className="stat-value">
            {adh.adherence}
            <small>%</small>
          </span>
          <span className="muted small">
            {adh.played_minutes} of {adh.planned_minutes} planned minutes ·
            target met on {adh.days_met} day{adh.days_met === 1 ? "" : "s"}
          </span>
        </div>
        <ol className="week-dots" aria-label="Daily target, last 7 days">
          {adh.week.map((d) => (
            <li
              key={d.date}
              className={d.met ? "met" : d.minutes ? "part" : ""}
            >
              <span>
                {new Date(d.date + "T12:00").toLocaleDateString(undefined, {
                  weekday: "narrow",
                })}
              </span>
              <small>{Math.round(d.minutes)}′</small>
              <span className="sr-only">
                {d.date}: {d.minutes} minutes,{" "}
                {d.met ? "target met" : "below target"}
              </span>
            </li>
          ))}
        </ol>
      </Card>
      <Card
        title="Weekly play compared"
        description="Minutes per week for the last eight weeks against the weekly plan."
      >
        <WeekBars weeks={a.weekly} planned={adh.planned_minutes} />
      </Card>
    </div>
  );
}

function HeroArt() {
  return (
    <div className="hero-art" aria-hidden="true">
      <span className="red" />
      <span className="cyan" />
      <span className="star" style={{ left: "78%", top: "12%" }} />
      <span
        className="star"
        style={{ left: "12%", top: "70%", width: 6, height: 6 }}
      />
      <span
        className="star"
        style={{ left: "70%", top: "78%", width: 7, height: 7 }}
      />
    </div>
  );
}

export default function Dashboard({
  user,
  profiles,
  profile,
  onSelect,
  go,
}: Props) {
  const {
    data: a,
    error,
    loading,
  } = useResource<Analytics>(
    profile ? `/profiles/${profile.id}/analytics` : null,
  );
  if (!profile)
    return (
      <Card>
        <Empty icon={Gamepad2} title="No profiles yet">
          {user.role === "parent"
            ? "Add a synthetic explorer profile to get started."
            : "No profiles are assigned to you."}
        </Empty>
        {user.role === "parent" && (
          <div className="row" style={{ justifyContent: "center" }}>
            <button className="btn" onClick={() => go("profiles")}>
              Add a profile
            </button>
          </div>
        )}
      </Card>
    );
  if (error) return <Banner kind="error">{error}</Banner>;
  if (!a || loading) return <Loading label="Loading progress…" />;
  if (user.role === "child")
    return <ChildHome a={a} profile={profile} go={go} />;

  const limit = a.daily_limit ?? 20;
  return (
    <>
      <PageHead
        eyebrow={
          user.role === "clinician" ? "Clinician view" : "Family overview"
        }
        title={
          <>
            {avatars[profile.avatar]} {profile.nickname}
          </>
        }
        lead="Game performance and training settings. Figures describe play only; they are not clinical measurements."
        actions={
          <>
            <button className="btn secondary" onClick={() => go("report")}>
              Session report
            </button>
            {user.role === "parent" && (
              <button
                className="btn"
                onClick={() => go("games")}
                disabled={!profile.consent}
              >
                <Play size={18} aria-hidden="true" /> Play
              </button>
            )}
          </>
        }
      />
      <ProfilePicker
        profiles={profiles}
        selected={profile.id}
        onChange={onSelect}
      />
      {!profile.consent && (
        <div className="section">
          <Banner kind="warn">
            Play is off for this profile until a parent grants demo consent.{" "}
            {user.role === "parent" && (
              <a href="#/profiles" onClick={() => go("profiles")}>
                Manage consent
              </a>
            )}
          </Banner>
        </div>
      )}
      <div className="grid stats section">
        <Stat
          label="Rounds completed"
          value={a.sessions}
          icon={Gamepad2}
          note={`${a.completion_rate}% of started rounds finished`}
        />
        <Stat
          label="Today"
          value={a.today_minutes}
          unit={`/ ${limit} min`}
          icon={Timer}
          meter={(a.today_minutes / limit) * 100}
        />
        <Stat
          label="Accuracy"
          value={a.accuracy}
          unit="%"
          icon={Target}
          note="All completed rounds"
        />
        <Stat label="Day streak" value={a.streak} unit="days" icon={Flame} />
        <Stat
          label="Fellow-eye contrast"
          value={percent(a.fellow_contrast)}
          icon={Contrast}
          meter={(a.fellow_contrast ?? 0) * 100}
          note="100% = both eyes see equal contrast"
        />
      </div>
      <Adherence a={a} />

      <div className="grid cols-2 section">
        <Card
          title="Accuracy per round"
          description="Share of targets caught in each of the last 30 completed rounds."
        >
          <LineChart
            points={accuracyPoints(a)}
            label="Accuracy"
            empty="Complete two rounds to see a trend."
          />
        </Card>
        <Card
          title={
            <>
              Fellow-eye contrast{" "}
              <span className="badge exp">Experimental</span>
            </>
          }
          description="Raised as performance holds up, lowered gently when a round is hard."
        >
          <LineChart
            points={contrastPoints(a)}
            label="Fellow-eye contrast"
            step
            empty="No contrast changes yet. Changes appear after completed rounds in adaptive mode."
          />
          {a.contrast_history[0] && (
            <p className="small muted">
              Latest: {a.contrast_history[0].reason}
            </p>
          )}
        </Card>
      </div>

      <div className="grid cols-2 section">
        <Card
          title="Where targets were caught"
          description="Accuracy by screen area over recent rounds. Describes game play, not vision."
        >
          {a.heatmap ? (
            <>
              <SpatialHeatmap heatmap={a.heatmap} />
              <div className="side-split">
                <div>
                  Left half
                  <strong>{a.heatmap.left.accuracy ?? "—"}%</strong>
                  {a.heatmap.left.events} targets
                </div>
                <div>
                  Right half
                  <strong>{a.heatmap.right.accuracy ?? "—"}%</strong>
                  {a.heatmap.right.events} targets
                </div>
              </div>
            </>
          ) : (
            <div className="chart-empty">
              Spatial data appears after the first completed round.
            </div>
          )}
        </Card>
        <div className="stack">
          <Card
            title="Insights"
            description="Each statement names the evidence behind it."
          >
            <Insights items={a.insights} />
          </Card>
          <Card title="Suggested pace">
            <p>
              <strong>Level {a.recommendation.level}</strong> ·{" "}
              {a.recommendation.reason}
            </p>
            <p className="small muted">
              Based on {a.recommendation.sample_size} recent rounds.
            </p>
          </Card>
        </div>
      </div>

      <div className="grid cols-2 section">
        <Card
          title="Activity"
          description="Completed rounds per day, last two weeks."
        >
          <ActivityBars daily={a.daily} />
        </Card>
        <Card
          title={
            <>
              Session monitor <span className="badge exp">On-device</span>
            </>
          }
          description="Aggregates from the optional camera monitor. No images are stored."
        >
          {a.engagement ? (
            <div className="grid stats">
              <Stat
                label="Face in view"
                value={a.engagement.face_present}
                unit="%"
                icon={Camera}
              />
              <Stat
                label="Median distance"
                value={a.engagement.median_distance_cm ?? "—"}
                unit="cm"
                icon={Activity}
                note="Approximate"
              />
              <Stat
                label="Too close"
                value={a.engagement.too_close}
                unit="%"
                icon={Target}
              />
              <Stat
                label="Auto-pauses"
                value={a.engagement.auto_pauses}
                icon={Timer}
              />
            </div>
          ) : (
            <Empty icon={Camera} title="No monitored rounds">
              A parent can allow camera features in Training settings; the
              monitor then runs during play.
            </Empty>
          )}
        </Card>
      </div>

      <Card title="Achievements" className="section">
        <Achievements items={a.achievements} />
      </Card>

      <Card
        title="Play journal"
        description="Latest rounds, newest first."
        className="section"
      >
        {a.history.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Game</th>
                  <th>Level</th>
                  <th>Accuracy</th>
                  <th>Fellow contrast</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {a.history.slice(0, 12).map((h) => (
                  <tr key={h.id}>
                    <td>
                      {new Date(h.created_at).toLocaleString(undefined, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </td>
                    <td>{gameName(h.game)}</td>
                    <td>{h.difficulty}</td>
                    <td>{h.accuracy === null ? "—" : `${h.accuracy}%`}</td>
                    <td>{percent(h.fellow_contrast)}</td>
                    <td>
                      <span
                        className={`badge ${h.status === "completed" ? "good" : ""}`}
                      >
                        {h.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon={Gamepad2} title="No rounds yet">
            Results appear here after the first saved round.
          </Empty>
        )}
      </Card>
    </>
  );
}
