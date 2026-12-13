import { useState } from "react";
import { Download } from "lucide-react";
import { api, type User } from "../api";
import { Banner, Card, PageHead } from "../components/ui";

export default function Privacy({ user }: { user: User }) {
  const [error, setError] = useState("");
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
              </>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
