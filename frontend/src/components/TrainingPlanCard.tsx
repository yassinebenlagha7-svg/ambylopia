import { useState } from "react";
import { CalendarCheck } from "lucide-react";
import { api, type Profile, type TherapyPlan, type User } from "../api";
import { useResource } from "../hooks";
import { Banner, Card, Loading } from "./ui";

/**
 * The agreed practice plan (minutes per day, days per week). Parents and linked
 * clinicians can set it; it can never exceed the parent's daily play limit,
 * which the server enforces. Adherence is measured against this plan.
 */
export function TrainingPlanCard({
  user,
  profile,
  dailyLimit,
}: {
  user: User;
  profile: Profile;
  dailyLimit: number;
}) {
  const { data, error, setData } = useResource<TherapyPlan>(
    `/profiles/${profile.id}/plan`,
  );
  const [draft, setDraft] = useState<{
    base: TherapyPlan;
    minutes: number;
    days: number;
  } | null>(null);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  if (error) return <Banner kind="error">{error}</Banner>;
  if (!data) return <Loading />;
  const current =
    draft && draft.base === data
      ? draft
      : { base: data, minutes: data.minutes_per_day, days: data.days_per_week };
  const dirty =
    current.minutes !== data.minutes_per_day ||
    current.days !== data.days_per_week;
  return (
    <Card
      title={
        <>
          <CalendarCheck size={18} aria-hidden="true" /> Practice plan
        </>
      }
      description={`Set by ${data.set_by === "default" ? "default" : `the ${data.set_by}`} on ${new Date(data.updated_at).toLocaleDateString()}. Adherence is measured against it.`}
    >
      <div className="stack">
        {message && <Banner kind="success">{message}</Banner>}
        {failure && <Banner kind="error">{failure}</Banner>}
        <label className="field">
          Minutes per day · {current.minutes}
          <input
            type="range"
            min={5}
            max={60}
            step={5}
            value={current.minutes}
            onChange={(e) =>
              setDraft({ ...current, minutes: Number(e.target.value) })
            }
          />
          <small>
            Safety limit: at most the family's daily play limit ({dailyLimit}{" "}
            min).
          </small>
        </label>
        <label className="field">
          Days per week · {current.days}
          <input
            type="range"
            min={1}
            max={7}
            value={current.days}
            onChange={(e) =>
              setDraft({ ...current, days: Number(e.target.value) })
            }
          />
        </label>
        <button
          className="btn secondary"
          disabled={!dirty}
          onClick={async () => {
            setMessage("");
            setFailure("");
            try {
              setData(
                await api<TherapyPlan>(`/profiles/${profile.id}/plan`, "PUT", {
                  minutes_per_day: current.minutes,
                  days_per_week: current.days,
                }),
              );
              setDraft(null);
              setMessage(
                user.role === "clinician"
                  ? "Plan saved. The family sees it on their dashboard."
                  : "Plan saved.",
              );
            } catch (e) {
              setFailure((e as Error).message);
            }
          }}
        >
          Save plan
        </button>
      </div>
    </Card>
  );
}
