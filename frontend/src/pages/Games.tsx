import { useState } from "react";
import { Play } from "lucide-react";
import {
  api,
  games,
  type Analytics,
  type GameId,
  type Profile,
  type StartedSession,
  type User,
} from "../api";
import { Banner, Card, PageHead, ProfilePicker } from "../components/ui";
import { useResource } from "../hooks";
import {
  BACKGROUND,
  eyeRgb,
  toCss,
  type DisplayParams,
} from "../game/dichoptic";

const PREVIEW: DisplayParams = {
  redGain: 1,
  cyanGain: 1,
  fellowChannel: "cyan",
  fellowContrast: 0.6,
};
const amb = toCss(eyeRgb("amblyopic", PREVIEW));
const fel = toCss(eyeRgb("fellow", PREVIEW));

/** Small static illustration of each game in its real anaglyph colours. */
function Preview({ id }: { id: GameId }) {
  const shapes: Record<GameId, React.CSSProperties[]> = {
    "star-catcher": [
      {
        left: "20%",
        top: "18%",
        width: 14,
        height: 14,
        background: amb,
        transform: "rotate(45deg)",
      },
      {
        left: "62%",
        top: "40%",
        width: 18,
        height: 18,
        background: amb,
        transform: "rotate(45deg)",
      },
      {
        left: "38%",
        bottom: 18,
        width: 90,
        height: 12,
        background: fel,
        borderRadius: 4,
      },
    ],
    "orbit-breaker": [
      ...[0, 1, 2, 3, 4].map((i) => ({
        left: `${12 + i * 16}%`,
        top: 18,
        width: "13%",
        height: 14,
        background: i % 2 ? fel : amb,
        borderRadius: 3,
      })),
      {
        left: "48%",
        top: "55%",
        width: 14,
        height: 14,
        background: amb,
        borderRadius: "50%",
      },
      {
        left: "40%",
        bottom: 16,
        width: 80,
        height: 10,
        background: fel,
        borderRadius: 4,
      },
    ],
    "pattern-pairs": [
      ...[0, 1, 2, 3].map((i) => ({
        left: `${10 + i * 21}%`,
        top: "26%",
        width: "17%",
        height: "48%",
        border: `2px solid ${toCss(eyeRgb("both", PREVIEW, 0.3))}`,
        borderRadius: 8,
        display: "grid",
        placeItems: "center",
        color: i % 2 ? fel : amb,
        fontSize: 26,
      })),
    ],
    "glow-finder": [
      ...[0, 1, 2, 3, 4, 5].map((i) => ({
        left: `${14 + (i % 3) * 25}%`,
        top: `${14 + Math.floor(i / 3) * 40}%`,
        width: "20%",
        height: "32%",
        border: `2px solid ${toCss(eyeRgb("both", PREVIEW, 0.25))}`,
        borderRadius: 8,
        background:
          i === 4 ? toCss(eyeRgb("amblyopic", PREVIEW, 0.35)) : "transparent",
      })),
    ],
    "comet-tracker": [
      {
        left: "55%",
        top: "38%",
        width: 18,
        height: 18,
        background: amb,
        borderRadius: "50%",
      },
      {
        left: "50%",
        top: "28%",
        width: 44,
        height: 44,
        border: `3px solid ${fel}`,
        borderRadius: "50%",
      },
      {
        left: "20%",
        top: "60%",
        width: 12,
        height: 12,
        background: toCss(eyeRgb("fellow", PREVIEW, 0.6)),
        borderRadius: "50%",
      },
    ],
  };
  const symbols = ["★", "●", "★", "●"];
  return (
    <div
      className="game-preview"
      style={{ background: toCss(BACKGROUND) }}
      aria-hidden="true"
    >
      {shapes[id].map((style, i) => (
        <i key={i} style={style}>
          {id === "pattern-pairs" ? symbols[i] : null}
        </i>
      ))}
    </div>
  );
}

export interface ActiveGame {
  id: GameId;
  difficulty: number;
  session: StartedSession;
}

export default function Games({
  user,
  profiles,
  profile,
  onSelect,
  onStart,
}: {
  user: User;
  profiles: Profile[];
  profile?: Profile;
  onSelect: (id: string) => void;
  onStart: (game: ActiveGame) => void;
}) {
  const analytics = useResource<Analytics>(
    profile ? `/profiles/${profile.id}/analytics` : null,
  );
  const suggested = analytics.data?.recommendation.level ?? 1;
  const [level, setLevel] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<GameId | null>(null);
  const difficulty = level ?? suggested;
  const canPlay =
    (user.role === "parent" || user.role === "child") && !!profile?.consent;

  async function start(id: GameId) {
    if (!profile) return;
    setBusy(id);
    setError("");
    try {
      const session = await api<StartedSession>(
        `/profiles/${profile.id}/sessions`,
        "POST",
        { game: id, difficulty },
      );
      onStart({ id, difficulty, session });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHead
        eyebrow="Game library"
        title="Five games, two eyes, one team."
        lead="Every game shows some objects only to the amblyopic eye and others only to the fellow eye, so both have to work together. Wear red/cyan glasses."
      />
      {user.role !== "child" && (
        <ProfilePicker
          profiles={profiles}
          selected={profile?.id ?? ""}
          onChange={onSelect}
        />
      )}
      <Card className="section">
        <div className="row between">
          <div>
            <h2>Game pace</h2>
            <p className="muted small">
              Suggested: level {suggested}
              {analytics.data
                ? ` · ${analytics.data.recommendation.reason}`
                : ""}
            </p>
          </div>
          <div className="segmented" role="group" aria-label="Game pace level">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={difficulty === n}
                onClick={() => setLevel(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </Card>
      <div className="section">
        {error && <Banner kind="error">{error}</Banner>}
        {!profile?.consent && profile && user.role !== "clinician" && (
          <Banner kind="warn">
            A parent must grant demo consent for {profile.nickname} before play.
          </Banner>
        )}
        {user.role === "clinician" && (
          <Banner kind="info">
            Clinicians can review games but not play as a child.
          </Banner>
        )}
      </div>
      <div className="grid cols-3">
        {games.map((g) => (
          <article className="card game-card" key={g.id}>
            <Preview id={g.id} />
            <div className="game-body">
              <div className="row between">
                <span className="eyebrow" style={{ margin: 0 }}>
                  {g.skill}
                </span>
                {g.isNew && <span className="badge new">New</span>}
              </div>
              <h3>{g.name}</h3>
              <p className="muted small">{g.description}</p>
              <p className="small" style={{ color: "var(--ink-3)" }}>
                {g.howTo}
              </p>
              <button
                className="btn"
                disabled={!canPlay || busy !== null}
                onClick={() => void start(g.id)}
              >
                <Play size={18} aria-hidden="true" />
                {busy === g.id ? "Starting…" : `Play ${g.name}`}
              </button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
