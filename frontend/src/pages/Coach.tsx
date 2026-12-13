import { useState } from "react";
import {
  Bot,
  Calculator,
  Gauge,
  HeartHandshake,
  Sparkles,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { api, type Profile, type User } from "../api";
import {
  Banner,
  Card,
  Loading,
  PageHead,
  ProfilePicker,
} from "../components/ui";
import { useResource } from "../hooks";
import {
  aiCoach,
  DEFAULT_MODEL,
  type CoachInput,
  type CoachReport,
} from "../local/coach";

interface CoachPayload {
  report: CoachReport;
  ai_opt_in: boolean;
  input: CoachInput | null;
}

const KEY = "amblyplay-openai-key";

function Section({
  icon: Icon,
  title,
  items,
}: {
  icon: LucideIcon;
  title: string;
  items: string[];
}) {
  if (!items.length) return null;
  return (
    <div className="coach-section">
      <h3>
        <Icon size={18} aria-hidden="true" /> {title}
      </h3>
      <ul>
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

export function SourceBadge({ report }: { report: CoachReport }) {
  return report.source === "ai" ? (
    <span className="badge exp">
      <Bot size={14} aria-hidden="true" /> AI-generated · {report.model}
    </span>
  ) : (
    <span className="badge">
      <Calculator size={14} aria-hidden="true" /> Algorithmic (rule-based)
    </span>
  );
}

export function ReportView({ report }: { report: CoachReport }) {
  return (
    <div className="stack">
      <div className="row between">
        <SourceBadge report={report} />
        <span className="small muted">
          Generated {new Date(report.generated_at).toLocaleString()}
        </span>
      </div>
      {report.note && <Banner kind="info">{report.note}</Banner>}
      <div className="coach-encourage">
        <HeartHandshake size={20} aria-hidden="true" />
        <div>
          <small className="coach-caption">
            Message shown to the child (age-appropriate)
          </small>
          <p>{report.encouragement}</p>
        </div>
      </div>
      <div className="coach-section">
        <h3>
          <Gauge size={18} aria-hidden="true" /> Suggested game pace
        </h3>
        <p>
          <strong>Level {report.difficulty.level}</strong> ·{" "}
          {report.difficulty.reason}
        </p>
        <p className="small muted">
          A suggestion only. Contrast is still adapted by the bounded rules, and
          adults decide the settings.
        </p>
      </div>
      <Section
        icon={TrendingUp}
        title="Performance summary"
        items={report.summary}
      />
      <Section icon={Sparkles} title="Engagement" items={report.engagement} />
      <Section
        icon={TrendingUp}
        title="Progress over time"
        items={report.progress}
      />
    </div>
  );
}

export default function Coach({
  user,
  profiles,
  profile,
  onSelect,
}: {
  user: User;
  profiles: Profile[];
  profile?: Profile;
  onSelect: (id: string) => void;
}) {
  const { data, error, reload } = useResource<CoachPayload>(
    profile ? `/profiles/${profile.id}/coach` : null,
  );
  const [apiKey, setApiKey] = useState(() => sessionStorage.getItem(KEY) ?? "");
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [ai, setAi] = useState<{ profile: string; report: CoachReport } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const parent = user.role === "parent";

  if (!profile)
    return <Banner kind="info">Add or link a profile first.</Banner>;
  if (error)
    return (
      <>
        <PageHead eyebrow="Premium" title="AI coach" />
        <Banner kind="warn">
          {error} <a href="#/plans">Plans</a>
        </Banner>
      </>
    );
  if (!data) return <Loading label="Analysing play data…" />;
  const shown = ai?.profile === profile.id ? ai.report : data.report;

  async function generate() {
    if (!data?.input) return;
    setBusy(true);
    sessionStorage.setItem(KEY, apiKey);
    setAi({
      profile: profile!.id,
      report: await aiCoach(data.input, data.report, { apiKey, model }),
    });
    setBusy(false);
  }

  return (
    <>
      <PageHead
        eyebrow="Personalisation"
        title={`Coach report: ${profile.nickname}`}
        lead="Built from this child's recorded rounds only. It describes game play, never diagnoses, and does not change settings by itself."
      />
      <ProfilePicker
        profiles={profiles}
        selected={profile.id}
        onChange={onSelect}
      />
      <div className="grid cols-2 section align-start">
        <Card title="Report">
          <ReportView report={shown} />
          {ai?.profile === profile.id && (
            <button
              className="btn ghost"
              style={{ marginTop: 12 }}
              onClick={() => setAi(null)}
            >
              Show the algorithmic report
            </button>
          )}
        </Card>
        <Card
          title="AI-generated version (optional)"
          description="Uses the OpenAI API. Off unless a parent opts in."
        >
          <div className="stack">
            {failure && <Banner kind="error">{failure}</Banner>}
            {parent && (
              <label className="switch">
                <span className="small">
                  Allow sending anonymous totals (no nickname or IDs) to OpenAI
                  in the USA for this family
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={data.ai_opt_in}
                  onChange={async (e) => {
                    setFailure("");
                    try {
                      await api("/family/ai-consent", "POST", {
                        opt_in: e.target.checked,
                      });
                      if (!e.target.checked) setAi(null);
                      reload();
                    } catch (err) {
                      setFailure((err as Error).message);
                    }
                  }}
                />
              </label>
            )}
            {!data.ai_opt_in ? (
              <p className="small muted">
                {parent
                  ? "Switch this on to enable the AI version."
                  : "The family has not allowed AI processing. The algorithmic report is shown."}
              </p>
            ) : (
              <>
                <details>
                  <summary className="small">
                    Exactly what would be sent
                  </summary>
                  <pre className="code-block">
                    {JSON.stringify(data.input, null, 2)}
                  </pre>
                </details>
                <label className="field">
                  OpenAI API key
                  <input
                    type="password"
                    autoComplete="off"
                    value={apiKey}
                    placeholder="sk-…"
                    onChange={(e) => setApiKey(e.target.value.trim())}
                  />
                  <small>
                    Kept only for this browser tab (session storage). Usage is
                    billed to the key's owner. Maximum 10 requests per hour;
                    results are cached.
                  </small>
                </label>
                <label className="field">
                  Model
                  <input
                    value={model}
                    onChange={(e) => setModel(e.target.value.trim())}
                  />
                </label>
                <button
                  className="btn"
                  disabled={busy || !apiKey}
                  onClick={() => void generate()}
                >
                  <Bot size={18} aria-hidden="true" />{" "}
                  {busy ? "Asking the AI…" : "Generate AI version"}
                </button>
                <p className="small muted">
                  The reply is checked against a schema and against clinical
                  wording. If it fails any check, or the service is unavailable,
                  the algorithmic report is shown with a note.
                </p>
              </>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
