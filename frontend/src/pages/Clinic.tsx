import { useState } from "react";
import { AlertTriangle, Download, Stethoscope } from "lucide-react";
import { api, can, type Analytics, type User } from "../api";
import { LineChart } from "../charts/Charts";
import { WeekBars } from "../charts/WeekBars";
import {
  Banner,
  Card,
  Empty,
  Loading,
  PageHead,
  avatars,
  percent,
  shortDate,
} from "../components/ui";
import { useResource } from "../hooks";

interface Row {
  id: string;
  nickname: string;
  avatar: string;
  age_band: string;
  weaker_eye: string;
  consent: boolean;
  last_played: string | null;
  week_minutes: number;
  planned_minutes: number;
  adherence: number;
  days_missed: number;
  completion_rate: number;
  accuracy: number;
  accuracy_change: number | null;
  fellow_contrast: number | null;
  sessions: number;
  flag: string | null;
}

interface Caseload {
  plan: string | null;
  limit: number;
  patients: Row[];
}

const daysAgo = (iso: string | null) => {
  if (!iso) return "Never";
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d === 0 ? "Today" : d === 1 ? "Yesterday" : `${d} days ago`;
};

function csv(rows: (Row & { weekly: NonNullable<Analytics["weekly"]> })[]) {
  const head = [
    "patient",
    "age_band",
    "weaker_eye",
    "last_played",
    "minutes_7d",
    "planned_minutes_7d",
    "adherence_pct",
    "days_missed",
    "completion_pct",
    "accuracy_pct",
    "fellow_contrast_pct",
    "rounds",
  ];
  const weeks =
    rows[0]?.weekly.map((w) => `minutes_week_${w.week_start}`) ?? [];
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((r) =>
    [
      r.nickname,
      r.age_band,
      r.weaker_eye,
      r.last_played ?? "",
      r.week_minutes,
      r.planned_minutes,
      r.adherence,
      r.days_missed,
      r.completion_rate,
      r.accuracy,
      r.fellow_contrast == null ? "" : Math.round(r.fellow_contrast * 100),
      r.sessions,
      ...r.weekly.map((w) => w.minutes),
    ]
      .map(esc)
      .join(","),
  );
  return [[...head, ...weeks].map(esc).join(","), ...lines].join("\n");
}

function PatientTrend({ id }: { id: string }) {
  const { data } = useResource<Analytics>(`/profiles/${id}/analytics`);
  if (!data?.weekly || !data.adherence) return <Loading />;
  return (
    <div className="grid cols-2">
      <div>
        <h3>Minutes per week vs plan</h3>
        <WeekBars
          weeks={data.weekly}
          planned={data.adherence.planned_minutes}
        />
      </div>
      <div>
        <h3>Accuracy per week</h3>
        <LineChart
          points={data.weekly.map((w) => ({
            label: shortDate(w.week_start),
            value: w.accuracy,
            detail: `${w.rounds} rounds`,
          }))}
          label="Weekly accuracy"
          empty="Needs two weeks with completed rounds."
        />
      </div>
    </div>
  );
}

export default function Clinic({
  user,
  onOpen,
}: {
  user: User;
  onOpen: (id: string, route: "dashboard" | "settings" | "report") => void;
}) {
  const { data, error } = useResource<Caseload>("/clinic/caseload");
  const [open, setOpen] = useState<string | null>(null);
  const [failure, setFailure] = useState("");
  if (error) return <Banner kind="error">{error}</Banner>;
  if (!data) return <Loading label="Loading caseload…" />;
  const sorted = [...data.patients].sort((a, b) => a.adherence - b.adherence);
  const flagged = sorted.filter((p) => p.flag).length;
  const avgAdh = sorted.length
    ? Math.round(sorted.reduce((s, p) => s + p.adherence, 0) / sorted.length)
    : null;

  async function exportCsv() {
    setFailure("");
    try {
      const rows =
        await api<(Row & { weekly: NonNullable<Analytics["weekly"]> })[]>(
          "/clinic/export",
        );
      const url = URL.createObjectURL(
        new Blob([csv(rows)], { type: "text/csv" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `amblyplay-caseload-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setFailure((e as Error).message);
    }
  }

  return (
    <>
      <PageHead
        eyebrow="Clinician"
        title="Caseload"
        lead="Adherence to each patient's plan and game performance over time. Sorted by lowest adherence first. Figures describe play only, not vision."
        actions={
          <button
            className="btn secondary"
            onClick={() => void exportCsv()}
            disabled={!can(user, "clinic-export")}
            title={
              can(user, "clinic-export") ? undefined : "Needs the Clinic plan"
            }
          >
            <Download size={18} aria-hidden="true" /> Export CSV
          </button>
        }
      />
      {failure && <Banner kind="error">{failure}</Banner>}
      {!data.plan && (
        <Banner kind="info">
          Without the Clinic plan you can follow {data.limit} patient.{" "}
          <a href="#/plans">See the Clinic plan (sandbox)</a>.
        </Banner>
      )}
      <div className="grid stats section">
        <div className="card stat">
          <span className="stat-label">Patients</span>
          <span className="stat-value">
            {sorted.length}
            <small>/ {data.limit}</small>
          </span>
        </div>
        <div className="card stat">
          <span className="stat-label">Average adherence, 7 days</span>
          <span className="stat-value">
            {avgAdh ?? "—"}
            <small>%</small>
          </span>
        </div>
        <div className="card stat">
          <span className="stat-label">Need attention</span>
          <span className="stat-value">{flagged}</span>
        </div>
      </div>
      <Card
        className="section"
        title="Patients"
        description="Select a row to compare weeks."
      >
        {!sorted.length ? (
          <Empty icon={Stethoscope} title="No linked patients">
            Ask a family for an invite code, then link it under{" "}
            <a href="#/profiles">Patients</a>.
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="caseload">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Last played</th>
                  <th>7-day minutes</th>
                  <th>Adherence</th>
                  <th>Completed</th>
                  <th>Accuracy</th>
                  <th>Fellow contrast</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((p) => (
                  <tr key={p.id} aria-selected={open === p.id}>
                    <td>
                      <button
                        className="link-btn"
                        onClick={() => setOpen(open === p.id ? null : p.id)}
                        aria-expanded={open === p.id}
                      >
                        <span aria-hidden="true">{avatars[p.avatar]}</span>{" "}
                        {p.nickname}
                      </button>
                      <div className="small muted">
                        {p.age_band} y · weaker {p.weaker_eye}
                        {!p.consent && " · consent withdrawn"}
                      </div>
                      {p.flag && (
                        <div className="small flag">
                          <AlertTriangle size={14} aria-hidden="true" />{" "}
                          {p.flag}
                        </div>
                      )}
                    </td>
                    <td>{daysAgo(p.last_played)}</td>
                    <td>
                      {p.week_minutes} / {p.planned_minutes}
                    </td>
                    <td>
                      <div
                        className="meter inline"
                        role="meter"
                        aria-label={`Adherence ${p.nickname}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={p.adherence}
                      >
                        <span
                          style={{ width: `${p.adherence}%` }}
                          className={p.adherence < 50 ? "low" : ""}
                        />
                      </div>
                      {p.adherence}%
                      {p.days_missed ? (
                        <span className="small muted">
                          {" "}
                          · {p.days_missed} missed
                        </span>
                      ) : null}
                    </td>
                    <td>{p.completion_rate}%</td>
                    <td>
                      {p.accuracy}%
                      {p.accuracy_change != null && (
                        <span
                          className={`small ${p.accuracy_change >= 0 ? "up" : "down"}`}
                        >
                          {" "}
                          {p.accuracy_change >= 0 ? "▲" : "▼"}{" "}
                          {Math.abs(p.accuracy_change)}
                        </span>
                      )}
                    </td>
                    <td>{percent(p.fellow_contrast)}</td>
                    <td>
                      <div className="row nowrap">
                        <button
                          className="btn ghost"
                          onClick={() => onOpen(p.id, "dashboard")}
                        >
                          Details
                        </button>
                        <button
                          className="btn ghost"
                          onClick={() => onOpen(p.id, "settings")}
                        >
                          Plan & settings
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {open && (
        <Card
          className="section"
          title={`Weekly comparison: ${sorted.find((p) => p.id === open)?.nickname}`}
          description="Last eight weeks, oldest first."
        >
          <PatientTrend id={open} />
        </Card>
      )}
    </>
  );
}
