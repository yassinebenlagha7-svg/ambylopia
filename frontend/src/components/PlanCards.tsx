import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { money, PLANS, type Plan } from "../plans";

/** Pricing cards from the proposal's Business Model Canvas. */
export function PlanCards({
  current,
  action,
  audience,
}: {
  current?: string | null;
  action: (plan: Plan) => ReactNode;
  audience?: Plan["audience"];
}) {
  return (
    <div className="grid cols-3 plans">
      {PLANS.filter((p) => !audience || p.audience === audience).map((p) => (
        <section
          key={p.id}
          className={`card plan ${current === p.id ? "current" : ""} ${p.id === "premium" ? "featured" : ""}`}
        >
          <div className="row between">
            <h2>{p.title}</h2>
            {current === p.id ? (
              <span className="badge good">Current</span>
            ) : p.id === "premium" ? (
              <span className="badge new">Most complete</span>
            ) : null}
          </div>
          <p className="small muted">{p.summary}</p>
          <div className="price">
            {p.id === "clinic" ? "≈ " : ""}
            {money(p.price)}
            <small> / month</small>
          </div>
          <p className="small muted">{p.cadence}</p>
          <ul>
            {p.features.map((f) => (
              <li key={f}>
                <Check size={16} aria-hidden="true" /> {f}
              </li>
            ))}
          </ul>
          <div style={{ marginTop: "auto", paddingTop: 16 }}>{action(p)}</div>
        </section>
      ))}
    </div>
  );
}
