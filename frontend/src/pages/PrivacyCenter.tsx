import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { api, type User } from "../api";
import { DataNotice } from "../components/DataNotice";
import { Banner, Card, Dialog, PageHead } from "../components/ui";
import { wipe } from "../local/store";

/** Privacy notice plus the data-subject rights: access, portability, erasure. */
export default function PrivacyCenter({
  user,
  onGone,
}: {
  user: User;
  onGone: () => void;
}) {
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<"account" | "device" | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function exportData() {
    setError("");
    try {
      const data = await api<unknown>("/export");
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `amblyplay-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <PageHead eyebrow="Privacy" title="Your data, your decisions." />
      <div className="grid cols-2 align-start">
        <Card>
          <DataNotice />
        </Card>
        <div className="stack">
          {error && <Banner kind="error">{error}</Banner>}
          {user.role === "parent" && (
            <Card
              title="Download everything"
              description="All profiles, consents, settings, plans, rounds and clinician access, as JSON."
            >
              <button
                className="btn secondary"
                onClick={() => void exportData()}
              >
                <Download size={18} aria-hidden="true" /> Export family data
              </button>
            </Card>
          )}
          {(user.role === "parent" || user.role === "clinician") &&
            !user.demo && (
              <Card
                title="Delete my account"
                description={
                  user.role === "parent"
                    ? "Deletes your account, every child profile and all their data."
                    : "Deletes your account and all patient links."
                }
              >
                <button
                  className="btn danger"
                  onClick={() => setDialog("account")}
                >
                  <Trash2 size={18} aria-hidden="true" /> Delete account
                </button>
              </Card>
            )}
          <Card
            title="Erase all data on this device"
            description="Removes every AmblyPlay account, profile and round stored in this browser, including demo data."
          >
            <button className="btn danger" onClick={() => setDialog("device")}>
              <Trash2 size={18} aria-hidden="true" /> Erase this browser's data
            </button>
          </Card>
        </div>
      </div>
      {dialog === "account" && (
        <Dialog title="Delete your account?" onClose={() => setDialog(null)}>
          <p>
            This cannot be undone. Export your data first if you want a copy.
          </p>
          <label className="field">
            Confirm with your password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <Banner kind="error">{error}</Banner>}
          <div className="row">
            <button
              className="btn danger"
              disabled={busy || !password}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await api("/auth/account", "DELETE", { password });
                  onGone();
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Delete permanently
            </button>
            <button className="btn secondary" onClick={() => setDialog(null)}>
              Keep account
            </button>
          </div>
        </Dialog>
      )}
      {dialog === "device" && (
        <Dialog
          title="Erase all AmblyPlay data in this browser?"
          onClose={() => setDialog(null)}
        >
          <p>
            Every account on this device is removed, not only yours. This cannot
            be undone.
          </p>
          <div className="row">
            <button
              className="btn danger"
              onClick={() => {
                wipe();
                onGone();
              }}
            >
              Erase everything
            </button>
            <button className="btn secondary" onClick={() => setDialog(null)}>
              Cancel
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
