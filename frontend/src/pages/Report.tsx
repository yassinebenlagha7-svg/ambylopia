import { Printer } from "lucide-react";
import {
  gameName,
  type Analytics,
  type Profile,
  type TrainingSettings,
} from "../api";
import { ActivityBars, LineChart, SpatialHeatmap } from "../charts/Charts";
import {
  Banner,
  Card,
  Loading,
  PageHead,
  ProfilePicker,
  percent,
} from "../components/ui";
import { useResource } from "../hooks";
import { Insights, accuracyPoints, contrastPoints } from "./Dashboard";

/** Printable progress summary for families and clinicians. */
export default function Report({
  profiles,
  profile,
  onSelect,
}: {
  profiles: Profile[];
  profile?: Profile;
  onSelect: (id: string) => void;
}) {
  const a = useResource<Analytics>(
    profile ? `/profiles/${profile.id}/analytics` : null,
  );
  const s = useResource<TrainingSettings>(
    profile ? `/profiles/${profile.id}/settings` : null,
  );
  if (a.error || s.error)
    return <Banner kind="error">{a.error || s.error}</Banner>;
  if (!a.data || !s.data || !profile)
    return <Loading label="Preparing report…" />;
  const data = a.data;
  const settings = s.data;
  return (
    <>
      <PageHead
        eyebrow={`Session report · ${new Date().toLocaleDateString(undefined, { dateStyle: "long" })}`}
        title={`Progress summary: ${profile.nickname}`}
        lead="Synthetic demonstration data. Game-performance figures only; not a clinical assessment."
        actions={
          <button className="btn no-print" onClick={() => window.print()}>
            <Printer size={18} aria-hidden="true" /> Print or save as PDF
          </button>
        }
      />
      <div className="no-print">
        <ProfilePicker
          profiles={profiles}
          selected={profile.id}
          onChange={onSelect}
        />
      </div>
      <Card title="Summary" className="section">
        <table>
          <tbody>
            <tr>
              <th>Completed rounds</th>
              <td>{data.sessions}</td>
              <th>Total play time</th>
              <td>{data.minutes} min</td>
            </tr>
            <tr>
              <th>Overall accuracy</th>
              <td>{data.accuracy}%</td>
              <th>Current streak</th>
              <td>{data.streak} days</td>
            </tr>
            <tr>
              <th>Fellow-eye contrast</th>
              <td>
                {percent(settings.fellow_contrast)} ({settings.contrast_mode})
              </td>
              <th>Fellow-eye lens</th>
              <td>{settings.fellow_channel}</td>
            </tr>
            <tr>
              <th>Calibration gains</th>
              <td>
                red {percent(settings.red_gain)}, cyan{" "}
                {percent(settings.cyan_gain)}
              </td>
              <th>Daily limit</th>
              <td>{settings.daily_minutes_limit} min</td>
            </tr>
          </tbody>
        </table>
      </Card>
      <div className="grid cols-2 section">
        <Card title="Accuracy per round">
          <LineChart
            points={accuracyPoints(data)}
            label="Accuracy"
            empty="Not enough rounds yet."
          />
        </Card>
        <Card title="Fellow-eye contrast over time">
          <LineChart
            points={contrastPoints(data)}
            label="Fellow-eye contrast"
            step
            empty="No contrast changes yet."
          />
        </Card>
        <Card title="Activity (14 days)">
          <ActivityBars daily={data.daily} />
        </Card>
        <Card title="Accuracy by screen area">
          {data.heatmap ? (
            <SpatialHeatmap heatmap={data.heatmap} />
          ) : (
            <p className="muted">No spatial data yet.</p>
          )}
        </Card>
      </div>
      <div className="grid cols-2 section">
        <Card title="Observations">
          <Insights items={data.insights} />
        </Card>
        <Card title="By game">
          <table>
            <thead>
              <tr>
                <th>Game</th>
                <th>Rounds</th>
                <th>Accuracy</th>
                <th>Best score</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(data.per_game).map(([id, g]) => (
                <tr key={id}>
                  <td>{gameName(id)}</td>
                  <td>{g!.sessions}</td>
                  <td>{g!.accuracy}%</td>
                  <td>{g!.best_score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
      <Card title="Contrast changes and reasons" className="section">
        {data.contrast_history.length ? (
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Change</th>
                <th>Source</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {data.contrast_history.slice(0, 15).map((c, i) => (
                <tr key={i}>
                  <td>
                    {new Date(c.created_at).toLocaleString(undefined, {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </td>
                  <td>
                    {percent(c.previous)} → {percent(c.current)}
                  </td>
                  <td>{c.source}</td>
                  <td>{c.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">No changes recorded.</p>
        )}
      </Card>
      <p className="small muted section">
        Generated by AmblyPlay, an engineering research demonstrator. Not a
        medical device. Adaptive contrast thresholds are engineering defaults
        and have not been clinically validated.
      </p>
    </>
  );
}
