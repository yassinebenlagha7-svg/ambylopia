import { Activity, RefreshCw, ShieldCheck, Users } from "lucide-react";
import type { Overview } from "../api";
import { Banner, Card, Loading, PageHead, Stat } from "../components/ui";
import { useResource } from "../hooks";

export default function Admin() {
  const { data, error, reload, loading } =
    useResource<Overview>("/admin/overview");
  if (error) return <Banner kind="error">{error}</Banner>;
  if (!data) return <Loading />;
  const today = Object.entries(data.today).sort((a, b) => b[1] - a[1]);
  return (
    <>
      <PageHead
        eyebrow="Operations"
        title="System overview"
        lead="Administrators see accounts and audit events, never children's profiles or play data."
        actions={
          <button className="btn secondary" onClick={reload} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
        }
      />
      <div className="grid stats">
        <Stat label="Accounts" value={data.accounts} icon={Users} />
        <Stat
          label="Signed-in sessions"
          value={data.active_sessions}
          icon={Activity}
        />
        <Stat
          label="Events today"
          value={today.reduce((s, [, n]) => s + n, 0)}
          icon={ShieldCheck}
        />
      </div>
      <div className="grid cols-2 section">
        <Card title="Today by event">
          <table>
            <tbody>
              {today.map(([action, n]) => (
                <tr key={action}>
                  <td>{action.replaceAll("_", " ")}</td>
                  <td style={{ textAlign: "right" }}>{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Recent audit events">
          <div
            className="table-wrap"
            style={{ maxHeight: 420, overflowY: "auto" }}
          >
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {data.events.map((e, i) => (
                  <tr key={i}>
                    <td>{e.action.replaceAll("_", " ")}</td>
                    <td>{new Date(e.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
