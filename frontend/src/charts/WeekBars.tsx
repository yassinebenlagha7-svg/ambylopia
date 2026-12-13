import type { Analytics } from "../api";
import { shortDate } from "../components/ui";

type Week = NonNullable<Analytics["weekly"]>[number];

/** Minutes played per week against the planned weekly minutes, with a table fallback. */
export function WeekBars({
  weeks,
  planned,
}: {
  weeks: Week[];
  planned: number;
}) {
  const max = Math.max(planned, ...weeks.map((w) => w.minutes), 1);
  return (
    <figure className="weekbars" aria-label="Minutes played per week">
      <div className="weekbars-plot">
        <span
          className="weekbars-target"
          style={{ bottom: `${(planned / max) * 100}%` }}
        >
          <small>Plan {planned} min</small>
        </span>
        {weeks.map((w) => (
          <div key={w.week_start} className="weekbars-col">
            <span
              className={`weekbars-bar ${w.minutes >= planned ? "met" : ""}`}
              style={{ height: `${(w.minutes / max) * 100}%` }}
              title={`${w.minutes} min, ${w.rounds} rounds, accuracy ${w.accuracy ?? "—"}%`}
            />
            <small>{shortDate(w.week_start)}</small>
          </div>
        ))}
      </div>
      <details className="table-view">
        <summary>Show as table</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Week from</th>
                <th>Minutes</th>
                <th>Rounds</th>
                <th>Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {weeks.map((w) => (
                <tr key={w.week_start}>
                  <td>{shortDate(w.week_start)}</td>
                  <td>{w.minutes}</td>
                  <td>{w.rounds}</td>
                  <td>{w.accuracy === null ? "—" : `${w.accuracy}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
