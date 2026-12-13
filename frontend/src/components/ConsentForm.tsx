import { useState } from "react";
import { CONSENT_VERSION } from "../local/store";

export const CONSENT_STATEMENTS = [
  {
    id: "purpose",
    text: "I am this child's parent or legal guardian, and I want them to play AmblyPlay's red/blue games under my supervision.",
  },
  {
    id: "data",
    text: "I agree that AmblyPlay stores the nickname, age band, weaker eye and play results in this browser, as described in the privacy notice.",
  },
  {
    id: "not-medical",
    text: "I understand AmblyPlay is a student research prototype, not a medical device or a treatment, and does not replace an eye-care professional.",
  },
  {
    id: "withdraw",
    text: "I know I can withdraw consent at any time; play then stops, and I can erase the data.",
  },
] as const;

/** Versioned informed-consent form. The version and each statement are recorded. */
export function ConsentForm({
  nickname,
  busy,
  onAccept,
  onCancel,
}: {
  nickname: string;
  busy: boolean;
  onAccept: (body: {
    granted: true;
    version: string;
    acknowledgements: string[];
  }) => void;
  onCancel: () => void;
}) {
  const [checked, setChecked] = useState<string[]>([]);
  const all = checked.length === CONSENT_STATEMENTS.length;
  return (
    <div className="stack">
      <p className="small muted">
        Consent form version {CONSENT_VERSION}, for {nickname}. Please confirm
        each statement.
      </p>
      <fieldset className="checklist">
        <legend className="sr-only">Consent statements</legend>
        {CONSENT_STATEMENTS.map((s) => (
          <label key={s.id} className="check">
            <input
              type="checkbox"
              checked={checked.includes(s.id)}
              onChange={(e) =>
                setChecked((c) =>
                  e.target.checked ? [...c, s.id] : c.filter((x) => x !== s.id),
                )
              }
            />
            <span>{s.text}</span>
          </label>
        ))}
      </fieldset>
      <p className="small">
        <a href="#/privacy" target="_blank" rel="noreferrer">
          Read the privacy notice
        </a>
      </p>
      <div className="row">
        <button
          className="btn"
          disabled={!all || busy}
          onClick={() =>
            onAccept({
              granted: true,
              version: CONSENT_VERSION,
              acknowledgements: [...checked],
            })
          }
        >
          Give consent
        </button>
        <button className="btn secondary" onClick={onCancel}>
          Not now
        </button>
      </div>
    </div>
  );
}
