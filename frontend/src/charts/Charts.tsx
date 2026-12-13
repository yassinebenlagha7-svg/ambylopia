import { useState, type ReactNode } from "react";
import type { Analytics } from "../api";

const W = 600;
const H = 220;
const PAD = { top: 14, right: 12, bottom: 28, left: 36 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

interface Point {
  label: string;
  value: number | null;
  detail?: string;
}

function TableView({
  caption,
  head,
  rows,
}: {
  caption: string;
  head: string[];
  rows: ReactNode[][];
}) {
  return (
    <details className="table-view">
      <summary>Show as table</summary>
      <div className="table-wrap">
        <table>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * Single-series line on a fixed 0-100 % axis, with crosshair tooltip.
 * `step` draws a step line (for settings that change in discrete jumps).
 */
export function LineChart({
  points,
  label,
  unit = "%",
  step = false,
  empty,
}: {
  points: Point[];
  label: string;
  unit?: string;
  step?: boolean;
  empty: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const valid = points.filter((p) => p.value !== null);
  if (valid.length < 2) return <div className="chart-empty">{empty}</div>;
  const x = (i: number) =>
    PAD.left +
    (points.length === 1 ? PLOT_W / 2 : (i / (points.length - 1)) * PLOT_W);
  const y = (v: number) => PAD.top + PLOT_H - (v / 100) * PLOT_H;
  let path = "";
  let last: { x: number; y: number } | null = null;
  points.forEach((p, i) => {
    if (p.value === null) return;
    const px = x(i);
    const py = y(p.value);
    if (!last) path += `M${px},${py}`;
    else path += step ? `H${px}V${py}` : `L${px},${py}`;
    last = { x: px, y: py };
  });
  const lastIndex = points.map((p) => p.value !== null).lastIndexOf(true);
  const pick = (clientX: number, rect: DOMRect) => {
    const ratio = ((clientX - rect.left) / rect.width) * W;
    const i = Math.round(((ratio - PAD.left) / PLOT_W) * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  };
  const hovered = hover !== null ? points[hover] : null;
  return (
    <div className="chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${label}: ${valid.length} values, latest ${valid.at(-1)?.value}${unit}`}
        onPointerMove={(e) =>
          pick(e.clientX, e.currentTarget.getBoundingClientRect())
        }
        onPointerLeave={() => setHover(null)}
      >
        {[0, 25, 50, 75, 100].map((t) => (
          <g key={t}>
            <line
              className="grid-line"
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(t)}
              y2={y(t)}
            />
            <text
              className="axis-text"
              x={PAD.left - 8}
              y={y(t) + 4}
              textAnchor="end"
            >
              {t}
            </text>
          </g>
        ))}
        <text className="axis-text" x={PAD.left} y={H - 6}>
          {points[0].label}
        </text>
        <text
          className="axis-text"
          x={W - PAD.right}
          y={H - 6}
          textAnchor="end"
        >
          {points.at(-1)!.label}
        </text>
        <path className="line" d={path} />
        {lastIndex >= 0 && (
          <>
            <circle
              className="dot"
              cx={x(lastIndex)}
              cy={y(points[lastIndex].value!)}
              r={5}
            />
            <text
              className="axis-text"
              x={x(lastIndex) - 8}
              y={y(points[lastIndex].value!) - 10}
              textAnchor="end"
              style={{ fill: "var(--ink)", fontWeight: 700, fontSize: 12 }}
            >
              {points[lastIndex].value}
              {unit}
            </text>
          </>
        )}
        {hovered && hover !== null && (
          <>
            <line
              className="hover-line"
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.top}
              y2={PAD.top + PLOT_H}
            />
            {hovered.value !== null && (
              <circle
                className="dot"
                cx={x(hover)}
                cy={y(hovered.value)}
                r={5}
              />
            )}
          </>
        )}
        <rect className="hit" x={PAD.left} y={0} width={PLOT_W} height={H} />
      </svg>
      {hovered && hover !== null && (
        <div
          className="tooltip"
          style={{
            left: `${(x(hover) / W) * 100}%`,
            top: `${((hovered.value === null ? PAD.top : y(hovered.value)) / H) * 100}%`,
          }}
        >
          <strong>
            {hovered.value === null ? "—" : `${hovered.value}${unit}`}
          </strong>
          {hovered.label}
          {hovered.detail && <div className="muted">{hovered.detail}</div>}
        </div>
      )}
      <TableView
        caption={label}
        head={["Point", label]}
        rows={points.map((p) => [
          `${p.label}${p.detail ? ` · ${p.detail}` : ""}`,
          p.value === null ? "—" : `${p.value}${unit}`,
        ])}
      />
    </div>
  );
}

/** Rounds per day over the last 14 days; today's bar is a darker step. */
export function ActivityBars({ daily }: { daily: Analytics["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(3, ...daily.map((d) => d.sessions));
  const slot = PLOT_W / daily.length;
  const barW = Math.min(26, slot - 6);
  const h = 160;
  const plotH = h - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const day = (iso: string) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, {
      weekday: "short",
      day: "numeric",
    });
  return (
    <div className="chart">
      <svg
        viewBox={`0 0 ${W} ${h}`}
        role="img"
        aria-label={`Rounds per day, last ${daily.length} days`}
      >
        <line
          className="grid-line"
          x1={PAD.left}
          x2={W - PAD.right}
          y1={y(0)}
          y2={y(0)}
        />
        <line
          className="grid-line"
          x1={PAD.left}
          x2={W - PAD.right}
          y1={y(max)}
          y2={y(max)}
        />
        <text
          className="axis-text"
          x={PAD.left - 8}
          y={y(max) + 4}
          textAnchor="end"
        >
          {max}
        </text>
        <text
          className="axis-text"
          x={PAD.left - 8}
          y={y(0) + 4}
          textAnchor="end"
        >
          0
        </text>
        {daily.map((d, i) => {
          const cx = PAD.left + slot * i + slot / 2;
          const top = y(d.sessions);
          const height = y(0) - top;
          return (
            <g
              key={d.date}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
            >
              {d.sessions > 0 && (
                <path
                  className={`bar ${i === daily.length - 1 ? "today" : ""}`}
                  // 4px rounded data-end, square at the baseline.
                  d={`M${cx - barW / 2},${y(0)}V${top + 4}Q${cx - barW / 2},${top} ${cx - barW / 2 + 4},${top}H${cx + barW / 2 - 4}Q${cx + barW / 2},${top} ${cx + barW / 2},${top + 4}V${y(0)}Z`}
                />
              )}
              {height <= 0 && (
                <rect
                  x={cx - barW / 2}
                  y={y(0) - 2}
                  width={barW}
                  height={2}
                  rx={1}
                  fill="var(--surface-3)"
                />
              )}
              {(i % 2 === 1 || i === daily.length - 1) && (
                <text
                  className="axis-text"
                  x={cx}
                  y={h - 8}
                  textAnchor="middle"
                >
                  {i === daily.length - 1
                    ? "Today"
                    : (day(d.date).split(" ")[1] ?? day(d.date))}
                </text>
              )}
              <rect
                className="hit"
                x={cx - slot / 2}
                y={PAD.top}
                width={slot}
                height={plotH + 4}
              />
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div
          className="tooltip"
          style={{
            left: `${((PAD.left + slot * hover + slot / 2) / W) * 100}%`,
            top: `${(y(daily[hover].sessions) / h) * 100}%`,
          }}
        >
          <strong>
            {daily[hover].sessions} round
            {daily[hover].sessions === 1 ? "" : "s"}
          </strong>
          {day(daily[hover].date)}
        </div>
      )}
      <TableView
        caption="Rounds per day"
        head={["Day", "Rounds"]}
        rows={daily.map((d) => [day(d.date), d.sessions])}
      />
    </div>
  );
}

const RAMP = [
  "var(--seq-100)",
  "var(--seq-250)",
  "var(--seq-400)",
  "var(--seq-550)",
  "var(--seq-700)",
];

/** 4 x 3 screen grid; colour = share of targets caught in that area (sequential blue). */
export function SpatialHeatmap({
  heatmap,
}: {
  heatmap: NonNullable<Analytics["heatmap"]>;
}) {
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div className="chart">
      <div className="heatmap" role="img" aria-label="Accuracy by screen area">
        {heatmap.cells.map((cell, i) => {
          if (cell.accuracy === null)
            return (
              <div
                key={i}
                className="heat-cell none"
                title="No targets here yet"
              >
                –
              </div>
            );
          const step = Math.min(4, Math.floor(cell.accuracy / 20.01));
          return (
            <div
              key={i}
              className="heat-cell"
              style={{
                background: RAMP[step],
                color: step >= 3 ? "#fff" : "#0b1a33",
              }}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
            >
              {cell.accuracy}%
              {hover === i && (
                <div
                  className="tooltip"
                  style={{ left: "50%", top: 0, color: "var(--ink)" }}
                >
                  <strong>{cell.accuracy}% caught</strong>
                  {cell.hits} caught · {cell.misses} missed
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="legend-ramp" aria-hidden="true">
        <span>0%</span>
        <span className="ramp" />
        <span>100% caught</span>
        <span style={{ marginLeft: "auto" }}>Hatched: no targets yet</span>
      </div>
      <TableView
        caption="Accuracy by screen area"
        head={["Row", "Left", "Centre-left", "Centre-right", "Right"]}
        rows={[0, 1, 2].map((r) => [
          ["Top", "Middle", "Bottom"][r],
          ...heatmap.cells
            .slice(r * 4, r * 4 + 4)
            .map((c) =>
              c.accuracy === null
                ? "—"
                : `${c.accuracy}% (${c.hits + c.misses})`,
            ),
        ])}
      />
    </div>
  );
}
