import { useEffect, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { api, type AuthConfig, type User } from "../api";
import { PrivacyNotice } from "../components/PrivacyNotice";
import { Banner, Card, Dialog, PageHead } from "../components/ui";

export default function Privacy({
  user,
  onDeleted,
}: {
  user: User;
  onDeleted: () => void;
}) {
  const [error, setError] = useState("");
  const [version, setVersion] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [deleteError, setDeleteError] = useState("");
  useEffect(() => {
    api<AuthConfig>("/auth/config")
      .then((c) => setVersion(c.privacy_version))
      .catch(() => setVersion(""));
  }, []);
  const canDelete =
    user.role === "parent" && !user.username.startsWith("demo-");
  async function deleteAccount() {
    setDeleteError("");
    try {
      await api("/auth/delete-account", "POST", { password });
      onDeleted();
    } catch (e) {
      setDeleteError((e as Error).message);
    }
  }
  async function download() {
    setError("");
    try {
      const data = await api<unknown>("/export");
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `amblyplay-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <>
      <PageHead eyebrow="Privacy & about" title="Thoughtful by design." />
      <div className="grid cols-2">
        <Card>
          <div className="prose">
            <h2>A research demonstrator, not a treatment</h2>
            <p>
              AmblyPlay explores how dichoptic games, adaptive contrast and
              on-device computer vision could be engineered for home use. It is
              not a medical device, makes no diagnosis, and has not been
              clinically evaluated. Amblyopia care belongs with an eye-care
              professional.
            </p>
            <h2>What is experimental</h2>
            <ul>
              <li>
                Adaptive fellow-eye contrast: thresholds and step sizes are
                engineering defaults.
              </li>
              <li>
                Glow Finder's contrast estimate: a game mechanic, not a contrast
                sensitivity test.
              </li>
              <li>
                Viewing distance: estimated from iris size with an assumed
                camera field of view.
              </li>
              <li>
                Spatial heatmaps: where targets were caught in a game, not a
                visual-field measurement.
              </li>
            </ul>
          </div>
        </Card>
        <Card>
          <div className="prose">
            <h2>Data minimisation</h2>
            <ul>
              <li>
                Profiles use fixed synthetic nicknames; free-text names are
                rejected by the server.
              </li>
              <li>
                The camera is off by default and needs parent permission per
                profile.
              </li>
              <li>
                Camera frames never leave the browser. Only round-level
                summaries are stored.
              </li>
              <li>
                Each family's rows are isolated in PostgreSQL with forced
                row-level security.
              </li>
              <li>
                Parents can export everything and erase a profile with all its
                records.
              </li>
            </ul>
            {user.role === "parent" && (
              <>
                <h2>Your data</h2>
                {error && <Banner kind="error">{error}</Banner>}
                <button
                  className="btn secondary"
                  onClick={() => void download()}
                >
                  <Download size={18} aria-hidden="true" /> Export family data
                  (JSON)
                </button>
                {canDelete && (
                  <>
                    <h2>Delete account</h2>
                    <p className="muted">
                      Erase every child profile in Profiles first, then delete
                      your account and family record permanently.
                    </p>
                    <button
                      className="btn danger"
                      onClick={() => setConfirming(true)}
                    >
                      <Trash2 size={18} aria-hidden="true" /> Delete my account
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </Card>
      </div>
      <Card title="Privacy notice" className="section">
        <PrivacyNotice version={version} />
      </Card>
      {confirming && (
        <Dialog
          title="Delete account permanently?"
          onClose={() => setConfirming(false)}
        >
          <p>This cannot be undone. Enter your password to confirm.</p>
          <div className="field" style={{ display: "grid", gap: 6 }}>
            <label htmlFor="delete-password">Password</label>
            <input
              id="delete-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {deleteError && <Banner kind="error">{deleteError}</Banner>}
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button
              className="btn secondary"
              onClick={() => setConfirming(false)}
            >
              Cancel
            </button>
            <button
              className="btn danger"
              disabled={password.length < 8}
              onClick={() => void deleteAccount()}
            >
              Delete account
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
