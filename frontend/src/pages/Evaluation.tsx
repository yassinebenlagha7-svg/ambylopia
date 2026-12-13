import { Download } from "lucide-react";
import { Banner, Card, Loading, PageHead } from "../components/ui";
import { useResource } from "../hooks";

interface Summary {
  scope: string;
  sus: { responses: number; mean: number | null; target: number };
  satisfaction: {
    responses: number;
    positive: number | null;
    target: number;
    target_responses: number;
  };
  clinician: {
    responses: number;
    positive: number | null;
    target_responses: number;
  };
  completion: {
    started: number;
    completed: number;
    rate: number | null;
    real_started: number;
    real_rate: number | null;
    target: number;
  };
  page_load: {
    samples: number;
    median_ms: number | null;
    p95_ms: number | null;
    target_ms: number;
  };
  responses: {
    kind: string;
    role: string;
    answers: number[];
    comment: string;
    score: number;
    created_at: string;
  }[];
}

function Metric({
  label,
  value,
  unit,
  target,
  met,
  n,
  needed,
}: {
  label: string;
  value: number | null;
  unit: string;
  target: string;
  met: boolean | null;
  n: string;
  needed?: string;
}) {
  return (
    <div className="card stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">
        {value ?? "—"}
        {value !== null && <small>{unit}</small>}
      </span>
      <span className="stat-note">
        Target {target} · {n}
      </span>
      <span className={`badge ${met === null ? "" : met ? "good" : "warn"}`}>
        {met === null
          ? (needed ?? "No data yet")
          : met
            ? "Meets target"
            : "Below target"}
      </span>
    </div>
  );
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Evaluation() {
  const { data, error } = useResource<Summary>("/evaluation");
  if (error) return <Banner kind="error">{error}</Banner>;
  if (!data) return <Loading />;
  const s = data;
  const csv = [
    "kind,role,score,created_at,answers,comment",
    ...s.responses.map((r) =>
      [
        r.kind,
        r.role,
        r.score,
        r.created_at,
        r.answers.join(" "),
        `"${r.comment.replace(/"/g, '""')}"`,
      ].join(","),
    ),
  ].join("\n");
  return (
    <>
      <PageHead
        eyebrow="TÜBİTAK evaluation"
        title="Success measures (proposal §7.4)"
        lead={`${s.scope}. Values are computed from what is actually recorded here; nothing is estimated or filled in.`}
        actions={
          <>
            <button
              className="btn secondary"
              onClick={() =>
                download("amblyplay-survey-responses.csv", csv, "text/csv")
              }
              disabled={!s.responses.length}
            >
              <Download size={18} aria-hidden="true" /> Responses CSV
            </button>
            <button
              className="btn secondary"
              onClick={() =>
                download(
                  "amblyplay-evaluation.json",
                  JSON.stringify(s, null, 2),
                  "application/json",
                )
              }
            >
              <Download size={18} aria-hidden="true" /> Summary JSON
            </button>
          </>
        }
      />
      <Banner kind="info">
        On the static website, each participant's answers are stored in their
        own browser. To pool a study, participants export or hand over their
        responses (or the team runs sessions on a study device). Demo data is
        synthetic and excluded where marked.
      </Banner>
      <div className="grid stats section">
        <Metric
          label="Usability (SUS mean)"
          value={s.sus.mean}
          unit="/100"
          target="≥ 70"
          met={s.sus.responses ? (s.sus.mean ?? 0) >= 70 : null}
          n={`${s.sus.responses} responses`}
        />
        <Metric
          label="Family satisfaction"
          value={s.satisfaction.positive}
          unit="% positive"
          target="≥ 75%, ≥ 20 responses"
          met={
            s.satisfaction.responses >= s.satisfaction.target_responses
              ? (s.satisfaction.positive ?? 0) >= 75
              : null
          }
          n={`${s.satisfaction.responses} responses`}
          needed={
            s.satisfaction.responses
              ? `Needs ${s.satisfaction.target_responses - s.satisfaction.responses} more responses`
              : undefined
          }
        />
        <Metric
          label="Clinician feedback"
          value={s.clinician.positive}
          unit="% positive"
          target="2–3 clinicians"
          met={
            s.clinician.responses >= s.clinician.target_responses
              ? (s.clinician.positive ?? 0) >= 75
              : null
          }
          n={`${s.clinician.responses} responses`}
          needed={
            s.clinician.responses
              ? `Needs ${s.clinician.target_responses - s.clinician.responses} more`
              : undefined
          }
        />
        <Metric
          label="Session completion (real accounts)"
          value={s.completion.real_rate}
          unit="%"
          target="≥ 70%"
          met={
            s.completion.real_started
              ? (s.completion.real_rate ?? 0) >= 70
              : null
          }
          n={`${s.completion.real_started} rounds started`}
        />
        <Metric
          label="Page load (median)"
          value={
            s.page_load.median_ms === null
              ? null
              : Math.round(s.page_load.median_ms) / 1000
          }
          unit=" s"
          target="< 3 s"
          met={s.page_load.samples ? (s.page_load.p95_ms ?? 0) < 3000 : null}
          n={`${s.page_load.samples} loads, p95 ${s.page_load.p95_ms === null ? "—" : `${(s.page_load.p95_ms / 1000).toFixed(2)} s`}`}
        />
      </div>
      <div className="grid cols-2 section">
        <Card title="Uptime (target 99%)">
          <p className="small">
            Availability cannot be measured from inside the page. The
            repository's scheduled <code>uptime</code> GitHub Actions workflow
            requests the live site every hour and fails when it is down; its run
            history is the uptime record. The proposal's target is evaluated
            from that history over the study period.
          </p>
        </Card>
        <Card title="Feature completeness, privacy and security">
          <p className="small">
            The checklists are in <code>docs/PAGES_TRACEABILITY.md</code> and{" "}
            <code>docs/PAGES_SECURITY.md</code>, each item linked to the code
            and the automated test that verifies it.
          </p>
        </Card>
      </div>
      <Card
        className="section"
        title="All rounds on this device"
        description="Including synthetic demo data."
      >
        <p>
          {s.completion.completed} of {s.completion.started} started rounds
          completed ({s.completion.rate ?? "—"}%).
        </p>
      </Card>
    </>
  );
}
