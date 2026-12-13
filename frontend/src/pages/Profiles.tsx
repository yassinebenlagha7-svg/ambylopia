import { useState } from "react";
import { Plus, Trash2, Users } from "lucide-react";
import { api, type Profile, type User } from "../api";
import {
  Banner,
  Card,
  Dialog,
  Empty,
  PageHead,
  avatars,
} from "../components/ui";

const NICKNAMES = [
  "Nova Fox",
  "Luna Owl",
  "Milo Bear",
  "Sunny Cat",
  "Cosmo Panda",
] as const;
const AVATAR_FOR: Record<string, string> = {
  "Nova Fox": "fox",
  "Luna Owl": "owl",
  "Milo Bear": "bear",
  "Sunny Cat": "cat",
  "Cosmo Panda": "panda",
};

export default function Profiles({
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
  const [adding, setAdding] = useState(false);
  const [nickname, setNickname] = useState<string>(NICKNAMES[1]);
  const [erase, setErase] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  // Optimistic consent state so the switch responds immediately; cleared after reload.
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const parent = user.role === "parent";

  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      await onChanged();
      setMessage(done);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setPending({});
    }
  };

  return (
    <>
      <PageHead
        eyebrow={parent ? "Family" : "Caseload"}
        title={parent ? "Explorer profiles" : "Assigned profiles"}
        lead={
          parent
            ? "Profiles use fixed synthetic nicknames so no real child's name is ever stored. Play needs your consent per profile."
            : "Profiles from families that assigned you. You can review progress and adjust contrast settings."
        }
        actions={
          parent && (
            <button
              className="btn"
              onClick={() => setAdding(true)}
              disabled={profiles.length >= 5}
            >
              <Plus size={18} aria-hidden="true" /> Add profile
            </button>
          )
        }
      />
      {error && <Banner kind="error">{error}</Banner>}
      {message && <Banner kind="success">{message}</Banner>}
      {!profiles.length && (
        <Card>
          <Empty icon={Users} title="No profiles yet" />
        </Card>
      )}
      <div className="grid cols-3">
        {profiles.map((p) => (
          <Card key={p.id}>
            <div className="row" style={{ marginBottom: 14 }}>
              <span
                className="avatar"
                style={{ width: 52, height: 52, fontSize: "1.7rem" }}
                aria-hidden="true"
              >
                {avatars[p.avatar]}
              </span>
              <div>
                <h2>{p.nickname}</h2>
                <span className={`badge ${p.consent ? "good" : "warn"}`}>
                  {p.consent ? "Play allowed" : "Consent off"}
                </span>
              </div>
            </div>
            {parent && (
              <label className="switch" style={{ marginBottom: 14 }}>
                <span className="small">
                  Demo consent for play and data storage
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={pending[p.id] ?? p.consent}
                  disabled={busy}
                  onChange={(e) => {
                    setPending({ [p.id]: e.target.checked });
                    void run(
                      () =>
                        api(`/profiles/${p.id}/consent`, "POST", {
                          granted: e.target.checked,
                        }),
                      e.target.checked
                        ? `Play allowed for ${p.nickname}.`
                        : `Consent withdrawn for ${p.nickname}.`,
                    );
                  }}
                />
              </label>
            )}
            <div className="row">
              <button className="btn secondary" onClick={() => onOpen(p.id)}>
                View progress
              </button>
              {parent && (
                <button
                  className="btn ghost"
                  onClick={() => setErase(p)}
                  aria-label={`Erase ${p.nickname}`}
                >
                  <Trash2 size={18} aria-hidden="true" /> Erase
                </button>
              )}
            </div>
          </Card>
        ))}
      </div>
      {adding && (
        <Dialog title="Add an explorer" onClose={() => setAdding(false)}>
          <label className="field">
            Synthetic nickname
            <select
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
            >
              {NICKNAMES.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <p className="small muted">
            Consent starts off. Switch it on when you are ready to play.
          </p>
          <div className="row">
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api("/profiles", "POST", {
                    nickname,
                    avatar: AVATAR_FOR[nickname],
                  });
                  setAdding(false);
                }, `${nickname} added.`)
              }
            >
              Add profile
            </button>
            <button className="btn secondary" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </Dialog>
      )}
      {erase && (
        <Dialog
          title={`Erase ${erase.nickname}?`}
          onClose={() => setErase(null)}
        >
          <p>
            This permanently deletes the profile, all rounds, consent records,
            training settings and contrast history. A linked child account is
            disabled. This cannot be undone.
          </p>
          <div className="row">
            <button
              className="btn danger"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api(`/profiles/${erase.id}`, "DELETE");
                  setErase(null);
                }, "Profile and its data erased.")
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
