import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { api, type User } from "../api";
import { Banner, Card, PageHead } from "../components/ui";

/** System Usability Scale (Brooke, 1996), with "the system" read as AmblyPlay. */
export const SUS_ITEMS = [
  "I think that I would like to use AmblyPlay frequently.",
  "I found AmblyPlay unnecessarily complex.",
  "I thought AmblyPlay was easy to use.",
  "I think that I would need the support of a technical person to be able to use AmblyPlay.",
  "I found the various functions in AmblyPlay were well integrated.",
  "I thought there was too much inconsistency in AmblyPlay.",
  "I would imagine that most people would learn to use AmblyPlay very quickly.",
  "I found AmblyPlay very cumbersome to use.",
  "I felt very confident using AmblyPlay.",
  "I needed to learn a lot of things before I could get going with AmblyPlay.",
];

export const SATISFACTION_ITEMS = [
  "My child enjoyed playing AmblyPlay.",
  "Setting up the glasses and the colour check was easy.",
  "The progress pages helped me see whether practice was happening.",
  "The amount of daily play felt manageable for our family.",
  "I felt my child's data was handled responsibly.",
  "I would recommend AmblyPlay to another family.",
];

export const CLINICIAN_ITEMS = [
  "The caseload view gives a useful picture of home practice.",
  "The adherence figures are clear and easy to interpret.",
  "The adjustable settings and their limits are sensible and safe.",
  "The reports would be useful in a clinic appointment.",
  "The way AmblyPlay describes its limits (not a medical device) is appropriate.",
];

const SCALE = [
  "Strongly disagree",
  "Disagree",
  "Neutral",
  "Agree",
  "Strongly agree",
];

function Questionnaire({
  kind,
  title,
  intro,
  items,
}: {
  kind: "sus" | "satisfaction" | "clinician";
  title: string;
  intro: string;
  items: string[];
}) {
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    items.map(() => null),
  );
  const [comment, setComment] = useState("");
  const [result, setResult] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (result !== null)
    return (
      <Card title={title}>
        <Banner kind="success">
          Thank you. Your answers were saved anonymously
          {kind === "sus" ? ` (SUS score ${result})` : ""}.
        </Banner>
      </Card>
    );
  return (
    <Card title={title} description={intro}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const r = await api<{ score: number }>("/surveys", "POST", {
              kind,
              answers,
              comment,
            });
            setResult(r.score);
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {items.map((item, i) => (
          <fieldset key={i} className="likert">
            <legend>
              {i + 1}. {item}
            </legend>
            <div className="likert-options">
              {SCALE.map((label, v) => (
                <label key={label}>
                  <input
                    type="radio"
                    name={`${kind}-${i}`}
                    required
                    checked={answers[i] === v + 1}
                    onChange={() =>
                      setAnswers((a) => a.map((x, j) => (j === i ? v + 1 : x)))
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <label className="field">
          Anything else? (optional, no personal details please)
          <textarea
            maxLength={500}
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </label>
        {error && <Banner kind="error">{error}</Banner>}
        <button className="btn" disabled={busy || answers.includes(null)}>
          <ClipboardCheck size={18} aria-hidden="true" /> Submit answers
        </button>
      </form>
    </Card>
  );
}

export default function Feedback({ user }: { user: User }) {
  return (
    <>
      <PageHead
        eyebrow="Research feedback"
        title="Help us evaluate AmblyPlay."
        lead="Short questionnaires from the project's evaluation plan. Answers are stored without your account name. On this website they stay in this browser until the research team collects them with your agreement."
      />
      <div className="stack">
        <Questionnaire
          kind="sus"
          title="System Usability Scale (SUS)"
          intro="Ten standard statements (Brooke, 1996). About two minutes."
          items={SUS_ITEMS}
        />
        {user.role === "parent" && (
          <Questionnaire
            kind="satisfaction"
            title="Family satisfaction"
            intro="Six statements about your family's experience."
            items={SATISFACTION_ITEMS}
          />
        )}
        {user.role === "clinician" && (
          <Questionnaire
            kind="clinician"
            title="Clinician feedback"
            intro="Five statements about usefulness and clarity."
            items={CLINICIAN_ITEMS}
          />
        )}
      </div>
    </>
  );
}
