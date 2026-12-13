import { useState } from "react";
import {
  KeyRound,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { api, type AgeBand, type Profile, type User } from "../api";
import { ConsentForm } from "../components/ConsentForm";
import {
  Banner,
  Card,
  Dialog,
  Empty,
  Loading,
  PageHead,
  avatars,
} from "../components/ui";
import { useResource } from "../hooks";
import { planById } from "../plans";

const AGE_BANDS: AgeBand[] = ["4-6", "7-9", "10-12", "13+"];

interface Draft {
  nickname: string;
  avatar: string;
  age_band: AgeBand;
  weaker_eye: "left" | "right";
}

interface Access {
  clinicians: { id: string; username: string; since: string }[];
  invites: { code: string; expires_at: string }[];
}

function ProfileForm({
  initial,
  busy,
  onSave,
  onCancel,
}: {
  initial: Draft;
  busy: boolean;
  onSave: (d: Draft) => void;
  onCancel: () => void;
}) {
  const [d, setD] = useState(initial);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(d);
      }}
    >
      <label className="field">
        Nickname
        <input
          value={d.nickname}
          maxLength={24}
          required
          onChange={(e) => setD({ ...d, nickname: e.target.value })}
        />
        <small>
          A nickname is enough. Please do not use the child's full name.
        </small>
      </label>
      <fieldset className="field-set">
        <legend>Avatar</legend>
        <div className="segmented">
          {Object.entries(avatars).map(([key, emoji]) => (
            <button
              key={key}
              type="button"
              aria-pressed={d.avatar === key}
              aria-label={key}
              onClick={() => setD({ ...d, avatar: key })}
            >
              <span aria-hidden="true">{emoji}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <label className="field">
        Age band
        <select
          value={d.age_band}
          onChange={(e) => setD({ ...d, age_band: e.target.value as AgeBand })}
        >
          {AGE_BANDS.map((a) => (
            <option key={a} value={a}>
              {a} years
            </option>
          ))}
        </select>
        <small>
          Used for age-appropriate messages. No birth date is stored.
        </small>
      </label>
      <fieldset className="field-set">
        <legend>Weaker eye (as advised by the eye-care professional)</legend>
        <div className="segmented">
          {(["left", "right"] as const).map((eye) => (
            <button
              key={eye}
              type="button"
              aria-pressed={d.weaker_eye === eye}
              onClick={() => setD({ ...d, weaker_eye: eye })}
            >
              {eye === "left" ? "Left eye" : "Right eye"}
            </button>
          ))}
        </div>
        <small className="muted">
          With the usual glasses (red lens on the left), the weaker eye gets the
          full-contrast colour automatically. You can fine-tune this in Training
          settings.
        </small>
      </fieldset>
      <div className="row">
        <button className="btn" disabled={busy}>
          Save profile
        </button>
        <button type="button" className="btn secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function ClinicianAccess({ profile }: { profile: Profile }) {
  const { data, error, reload } = useResource<Access>(
    `/profiles/${profile.id}/clinicians`,
  );
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const act = async (fn: () => Promise<unknown>, done: string) => {
    setFailure("");
    setMessage("");
    try {
      await fn();
      reload();
      setMessage(done);
    } catch (e) {
      setFailure((e as Error).message);
    }
  };
  if (error) return <Banner kind="error">{error}</Banner>;
  if (!data) return <Loading />;
  return (
    <div className="stack">
      <p className="small muted">
        Clinicians see nothing until you give them a one-time code. Each code
        links one clinician to {profile.nickname} only, expires in 7 days, and
        you can revoke access at any time.
      </p>
      {message && <Banner kind="success">{message}</Banner>}
      {failure && <Banner kind="error">{failure}</Banner>}
      <h3>Clinicians with access</h3>
      {data.clinicians.length ? (
        <ul className="plain-list">
          {data.clinicians.map((c) => (
            <li key={c.id} className="row between">
              <span>
                <strong>{c.username}</strong>
                <span className="small muted">
                  {" "}
                  · since {new Date(c.since).toLocaleDateString()}
                </span>
              </span>
              <button
                className="btn ghost"
                onClick={() =>
                  void act(
                    () =>
                      api(
                        `/profiles/${profile.id}/clinicians/${c.id}`,
                        "DELETE",
                      ),
                    `Access revoked for ${c.username}.`,
                  )
                }
              >
                Revoke
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="small muted">No clinician has access.</p>
      )}
      <h3>Open invite codes</h3>
      {data.invites.map((i) => (
        <div key={i.code} className="row between">
          <code className="invite-code">{i.code}</code>
          <span className="small muted">
            until {new Date(i.expires_at).toLocaleDateString()}
          </span>
          <button
            className="btn ghost"
            onClick={() =>
              void act(
                () =>
                  api(
                    `/profiles/${profile.id}/invites/${encodeURIComponent(i.code)}`,
                    "DELETE",
                  ),
                "Code cancelled.",
              )
            }
          >
            Cancel
          </button>
        </div>
      ))}
      <button
        className="btn secondary"
        onClick={() =>
          void act(
            () => api(`/profiles/${profile.id}/invites`, "POST"),
            "New code created. Give it to the clinician in person or by phone.",
          )
        }
      >
        <KeyRound size={18} aria-hidden="true" /> Create invite code
      </button>
    </div>
  );
}

export default function FamilyProfiles({
  user,
  profiles,
  onChanged,
  onOpen,
}: {
  user: User;
  profiles: Profile[];
  onChanged: () => Promise<void>;
  onOpen: (id: string) => void;
}) {
  const [editing, setEditing] = useState<Profile | "new" | null>(null);
  const [consenting, setConsenting] = useState<Profile | null>(null);
  const [access, setAccess] = useState<Profile | null>(null);
  const [erase, setErase] = useState<Profile | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const parent = user.role === "parent";
  const limit = user.limit ?? 0;
  const plan = planById(user.plan ?? "");

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      await onChanged();
      setMessage(done);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHead
        eyebrow={parent ? "Family" : "Caseload"}
        title={parent ? "Child profiles" : "Linked patients"}
        lead={
          parent
            ? `Play needs your consent for each child. ${plan ? `${plan.title} plan: up to ${limit} profiles.` : "Choose a plan to add profiles."}`
            : "Patients appear here after a parent gives you an invite code. You see only what the parent authorised."
        }
        actions={
          parent && (
            <button
              className="btn"
              onClick={() => setEditing("new")}
              disabled={profiles.length >= limit}
            >
              <Plus size={18} aria-hidden="true" /> Add child
            </button>
          )
        }
      />
      {error && <Banner kind="error">{error}</Banner>}
      {message && <Banner kind="success">{message}</Banner>}
      {parent && profiles.length >= limit && limit > 0 && (
        <Banner kind="info">
          Profile limit reached for your plan.{" "}
          <a href="#/plans">Compare plans</a>.
        </Banner>
      )}
      {!parent && (
        <Card title="Link a new patient" className="section">
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                () => api("/clinic/link", "POST", { code }),
                "Patient linked.",
              ).then((ok) => ok && setCode(""));
            }}
          >
            <input
              aria-label="Invite code"
              placeholder="ABCD-1234"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              style={{ maxWidth: 220 }}
              required
            />
            <button className="btn" disabled={busy}>
              Link patient
            </button>
          </form>
        </Card>
      )}
      {!profiles.length && (
        <Card className="section">
          <Empty
            icon={Users}
            title={parent ? "No child profiles yet" : "No linked patients yet"}
          >
            {parent
              ? "Add a child to start. Consent is asked separately."
              : "Ask the family to create an invite code under Profiles → Clinician access."}
          </Empty>
        </Card>
      )}
      <div className="grid cols-3 section">
        {profiles.map((p) => (
          <Card key={p.id}>
            <div className="row" style={{ marginBottom: 12 }}>
              <span
                className="avatar"
                style={{ width: 52, height: 52, fontSize: "1.7rem" }}
                aria-hidden="true"
              >
                {avatars[p.avatar] ?? "⭐"}
              </span>
              <div>
                <h2>{p.nickname}</h2>
                <span className="small muted">
                  {p.age_band} years · weaker eye: {p.weaker_eye}
                </span>
              </div>
            </div>
            <p className="small" style={{ marginBottom: 12 }}>
              <span className={`badge ${p.consent ? "good" : "warn"}`}>
                {p.consent ? "Consent given" : "No consent"}
              </span>
              {p.consent && p.consent_at && (
                <span className="muted">
                  {" "}
                  v{p.consent_version},{" "}
                  {new Date(p.consent_at).toLocaleDateString()}
                </span>
              )}
            </p>
            <div className="row wrap">
              <button className="btn secondary" onClick={() => onOpen(p.id)}>
                View progress
              </button>
              {parent && (
                <>
                  {p.consent ? (
                    <button
                      className="btn ghost"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () =>
                            api(`/profiles/${p.id}/consent`, "POST", {
                              granted: false,
                            }),
                          `Consent withdrawn for ${p.nickname}. Play is stopped.`,
                        )
                      }
                    >
                      Withdraw consent
                    </button>
                  ) : (
                    <button className="btn" onClick={() => setConsenting(p)}>
                      <ShieldCheck size={18} aria-hidden="true" /> Give consent
                    </button>
                  )}
                  <button className="btn ghost" onClick={() => setAccess(p)}>
                    <KeyRound size={18} aria-hidden="true" /> Clinician access
                  </button>
                  <button
                    className="btn ghost"
                    aria-label={`Edit ${p.nickname}`}
                    onClick={() => setEditing(p)}
                  >
                    <Pencil size={18} aria-hidden="true" /> Edit
                  </button>
                  <button
                    className="btn ghost"
                    aria-label={`Erase ${p.nickname}`}
                    onClick={() => setErase(p)}
                  >
                    <Trash2 size={18} aria-hidden="true" /> Erase
                  </button>
                </>
              )}
              {!parent && (
                <button
                  className="btn ghost"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () => api(`/clinic/patients/${p.id}`, "DELETE"),
                      `${p.nickname} removed from your caseload.`,
                    )
                  }
                >
                  Unlink
                </button>
              )}
            </div>
          </Card>
        ))}
      </div>

      {editing && (
        <Dialog
          title={editing === "new" ? "Add a child" : `Edit ${editing.nickname}`}
          onClose={() => setEditing(null)}
        >
          <ProfileForm
            busy={busy}
            initial={
              editing === "new"
                ? {
                    nickname: "",
                    avatar: "fox",
                    age_band: "7-9",
                    weaker_eye: "left",
                  }
                : {
                    nickname: editing.nickname,
                    avatar: editing.avatar,
                    age_band: editing.age_band ?? "7-9",
                    weaker_eye: editing.weaker_eye ?? "left",
                  }
            }
            onCancel={() => setEditing(null)}
            onSave={(d) =>
              void run(
                () =>
                  editing === "new"
                    ? api("/profiles", "POST", d)
                    : api(`/profiles/${editing.id}`, "PATCH", d),
                editing === "new"
                  ? `${d.nickname} added. Give consent to start playing.`
                  : "Profile updated.",
              ).then((ok) => ok && setEditing(null))
            }
          />
        </Dialog>
      )}
      {consenting && (
        <Dialog
          title={`Consent for ${consenting.nickname}`}
          onClose={() => setConsenting(null)}
        >
          <ConsentForm
            nickname={consenting.nickname}
            busy={busy}
            onCancel={() => setConsenting(null)}
            onAccept={(body) =>
              void run(
                () => api(`/profiles/${consenting.id}/consent`, "POST", body),
                `Consent recorded. ${consenting.nickname} can play.`,
              ).then((ok) => ok && setConsenting(null))
            }
          />
        </Dialog>
      )}
      {access && (
        <Dialog
          title={`Clinician access: ${access.nickname}`}
          onClose={() => setAccess(null)}
        >
          <ClinicianAccess profile={access} />
        </Dialog>
      )}
      {erase && (
        <Dialog
          title={`Erase ${erase.nickname}?`}
          onClose={() => setErase(null)}
        >
          <p>
            This permanently deletes the profile, all rounds, consent records,
            settings, plan, contrast history and clinician access. A linked
            child login is removed. This cannot be undone.
          </p>
          <div className="row">
            <button
              className="btn danger"
              disabled={busy}
              onClick={() =>
                void run(
                  () => api(`/profiles/${erase.id}`, "DELETE"),
                  "Profile and its data erased.",
                ).then(() => setErase(null))
              }
            >
              Erase permanently
            </button>
            <button className="btn secondary" onClick={() => setErase(null)}>
              Keep profile
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
