import { useState } from "react";
import { Save } from "lucide-react";
import {
  api,
  LOCAL,
  type Profile,
  type TrainingSettings,
  type User,
} from "../api";
import { TrainingPlanCard } from "../components/TrainingPlanCard";
import {
  Banner,
  Card,
  Loading,
  PageHead,
  ProfilePicker,
  percent,
} from "../components/ui";
import { BACKGROUND, displayParams, eyeRgb, toCss } from "../game/dichoptic";
import { useResource } from "../hooks";

type Draft = Omit<TrainingSettings, "updated_at">;

export default function Settings({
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
  const path = profile ? `/profiles/${profile.id}/settings` : null;
  const { data, error, setData } = useResource<TrainingSettings>(path);
  // Edits are tied to the settings version they started from; a new load resets them.
  const [edit, setEdit] = useState<{
    base: TrainingSettings;
    values: Draft;
  } | null>(null);
  const [message, setMessage] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const parent = user.role === "parent";
  const draft: Draft | null = edit && edit.base === data ? edit.values : data;

  if (error) return <Banner kind="error">{error}</Banner>;
  if (!draft || !data || !profile) return <Loading label="Loading settings…" />;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setEdit({ base: data, values: { ...draft, [key]: value } });
    setMessage("");
  };
  const changed = (Object.keys(draft) as (keyof Draft)[]).filter(
    (k) => draft[k] !== data[k],
  );
  const params = displayParams({ ...data, ...draft });
  const fellowLens = draft.fellow_channel === "cyan" ? "cyan" : "red";
  const otherLens = draft.fellow_channel === "cyan" ? "red" : "cyan";

  async function save() {
    setSaving(true);
    setSaveError("");
    try {
      const body = Object.fromEntries(changed.map((k) => [k, draft![k]]));
      const updated = await api<TrainingSettings>(
        `/profiles/${profile!.id}/settings`,
        "PATCH",
        body,
      );
      setData(updated);
      setMessage("Settings saved. They apply from the next round.");
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHead
        eyebrow="Training settings"
        title={`Display and training for ${profile.nickname}`}
        lead="Calibrate the anaglyph colours for this screen and glasses, then choose how fellow-eye contrast is managed."
        actions={
          <button
            className="btn"
            disabled={!changed.length || saving}
            onClick={() => void save()}
          >
            <Save size={18} aria-hidden="true" />{" "}
            {saving ? "Saving…" : "Save changes"}
          </button>
        }
      />
      <ProfilePicker
        profiles={profiles}
        selected={profile.id}
        onChange={onSelect}
      />
      <div className="section">
        {message && <Banner kind="success">{message}</Banner>}
        {saveError && <Banner kind="error">{saveError}</Banner>}
        {user.role === "clinician" && (
          <Banner kind="info">
            You can adjust display and contrast parameters. Camera use and play
            limits are family decisions.
          </Banner>
        )}
      </div>
      {LOCAL && (
        <div className="section">
          <TrainingPlanCard
            user={user}
            profile={profile}
            dailyLimit={data.daily_minutes_limit}
          />
        </div>
      )}
      <div className="grid cols-2">
        <Card
          title="1 · Glasses check"
          description="With the glasses on, close one eye at a time."
        >
          <div
            className="calib-preview"
            style={{ background: toCss(BACKGROUND) }}
          >
            <div>
              <i style={{ background: toCss(eyeRgb("amblyopic", params)) }} />
              Amblyopic-eye square
            </div>
            <div>
              <i style={{ background: toCss(eyeRgb("fellow", params)) }} />
              Fellow-eye square ({percent(draft.fellow_contrast)})
            </div>
          </div>
          <ol className="steps" style={{ marginTop: 16 }}>
            <li>
              The stronger (fellow) eye looks through the {fellowLens} lens; the
              other eye through the {otherLens} lens.
            </li>
            <li>
              Close the fellow eye: only the left square should be visible.
            </li>
            <li>
              Close the other eye: only the right square should be visible.
            </li>
            <li>
              If a square still shows faintly through the wrong lens, lower that
              colour's gain below.
            </li>
          </ol>
        </Card>
        <Card
          title="2 · Colour calibration"
          description="Compensates for screen and glasses crosstalk."
        >
          <div className="stack">
            <div className="row between">
              <span className="field" style={{ fontWeight: 600 }}>
                Fellow eye sees
              </span>
              <div
                className="segmented"
                role="group"
                aria-label="Fellow eye channel"
              >
                {(["cyan", "red"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={draft.fellow_channel === c}
                    onClick={() => set("fellow_channel", c)}
                  >
                    {c === "cyan" ? "Cyan lens" : "Red lens"}
                  </button>
                ))}
              </div>
            </div>
            <label className="field">
              Red gain · {percent(draft.red_gain)}
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={draft.red_gain}
                onChange={(e) => set("red_gain", Number(e.target.value))}
              />
            </label>
            <label className="field">
              Cyan gain · {percent(draft.cyan_gain)}
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={draft.cyan_gain}
                onChange={(e) => set("cyan_gain", Number(e.target.value))}
              />
            </label>
          </div>
        </Card>
        <Card
          title={
            <>
              3 · Fellow-eye contrast{" "}
              <span className="badge exp">Experimental</span>
            </>
          }
          description="Fellow-eye objects are shown at reduced contrast so the amblyopic eye contributes to the task."
        >
          <div className="stack">
            <div className="segmented" role="group" aria-label="Contrast mode">
              {(["adaptive", "manual"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={draft.contrast_mode === m}
                  onClick={() => set("contrast_mode", m)}
                >
                  {m === "adaptive" ? "Adaptive" : "Manual"}
                </button>
              ))}
            </div>
            <label className="field">
              Current fellow-eye contrast · {percent(draft.fellow_contrast)}
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={draft.fellow_contrast}
                onChange={(e) => set("fellow_contrast", Number(e.target.value))}
              />
              <small>
                {draft.contrast_mode === "adaptive"
                  ? "Starting point. After each completed round with at least 8 attempts: +10 points at ≥80% accuracy, −5 points below 50%, otherwise unchanged."
                  : "Fixed. The game will not change it."}
              </small>
            </label>
            <p className="small muted">
              The rule follows the structure of published binocular game
              protocols, but these thresholds are engineering defaults and have
              not been clinically validated. Settings should be chosen with an
              eye-care professional.
            </p>
          </div>
        </Card>
        <Card title="4 · Family safety" description="Decided by the parent.">
          <div className="stack">
            <label className="field">
              Daily play limit · {draft.daily_minutes_limit} minutes
              <input
                type="range"
                min={5}
                max={60}
                step={5}
                disabled={!parent}
                value={draft.daily_minutes_limit}
                onChange={(e) =>
                  set("daily_minutes_limit", Number(e.target.value))
                }
              />
              <small>
                New rounds cannot start once today's play time reaches this
                limit.
              </small>
            </label>
            <label className="switch">
              <span>
                Allow camera features
                <br />
                <small className="muted" style={{ fontWeight: 400 }}>
                  Hand control and the session monitor. Video is processed only
                  in the browser; only summary numbers are saved.
                </small>
              </span>
              <input
                type="checkbox"
                role="switch"
                disabled={!parent}
                checked={draft.camera_features}
                onChange={(e) => set("camera_features", e.target.checked)}
              />
            </label>
          </div>
        </Card>
      </div>
      <p className="small muted section">
        Last updated {new Date(data.updated_at).toLocaleString()}.
      </p>
    </>
  );
}
