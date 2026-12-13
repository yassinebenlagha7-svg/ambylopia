import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Eye,
  Glasses,
  Hand,
  Pause,
  Play,
  Square,
} from "lucide-react";
import {
  api,
  games,
  type FinishedSession,
  type GameId,
  type GameResult,
  type TrainingSettings,
} from "./api";
import { Banner, percent } from "./components/ui";
import { createGame } from "./game";
import type { BaseScene } from "./game/BaseScene";
import { displayParams } from "./game/dichoptic";
import { useHandTracking, type HandInput } from "./vision/hands";
import { useSessionMonitor } from "./vision/monitor";

const PROMPTS = {
  ok: "Great position",
  absent: "We can't see you",
  "too-close": "Move back a little",
  turned: "Face the screen",
} as const;

export default function GamePlayer({
  sessionId,
  gameId,
  difficulty,
  settings,
  onExit,
}: {
  sessionId: string;
  gameId: GameId;
  difficulty: number;
  settings: TrainingSettings;
  onExit: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<BaseScene | null>(null);
  const hand = useRef<HandInput>({
    x: 0.5,
    y: 0.5,
    pinch: false,
    active: false,
  });
  const [started, setStarted] = useState(false);
  const [handOn, setHandOn] = useState(false);
  const [monitorOn, setMonitorOn] = useState(false);
  const [paused, setPaused] = useState(false);
  const [absentPause, setAbsentPause] = useState(false);
  const [score, setScore] = useState(0);
  const [seconds, setSeconds] = useState(60);
  const [result, setResult] = useState<GameResult | null>(null);
  const [saved, setSaved] = useState<FinishedSession | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { video: handVideo, error: handError } = useHandTracking(handOn, hand);
  const {
    video: monitorVideo,
    prompt,
    distance,
    ready: monitorReady,
    error: monitorError,
    summary,
  } = useSessionMonitor(monitorOn && started && !result, () => {
    if (scene.current && !scene.current.finished) {
      scene.current.paused = true;
      setPaused(true);
      setAbsentPause(true);
    }
  });
  const game = games.find((g) => g.id === gameId)!;
  const fellowLens = settings.fellow_channel === "cyan" ? "cyan (blue)" : "red";
  const otherLens = settings.fellow_channel === "cyan" ? "red" : "cyan (blue)";

  useEffect(() => {
    const instance = createGame(host.current!, {
      game: gameId,
      difficulty,
      display: displayParams(settings),
      hand,
      onTick: (value, remaining) => {
        setScore(value);
        setSeconds(remaining);
      },
      onFinish: (value) => {
        setResult(value);
        setHandOn(false);
      },
    });
    scene.current = instance.scene;
    instance.scene.paused = true;
    const hide = () => {
      if (document.hidden && !instance.scene.finished) {
        instance.scene.paused = true;
        setPaused(true);
      }
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (!instance.scene.finished) event.preventDefault();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("beforeunload", unload);
    return () => {
      instance.game.destroy(true);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("beforeunload", unload);
    };
  }, [gameId, difficulty, settings]);

  const setPausedState = (value: boolean) => {
    if (scene.current) scene.current.paused = value;
    setPaused(value);
    if (!value) setAbsentPause(false);
  };

  async function save() {
    if (!result || saving) return;
    setSaving(true);
    setError("");
    try {
      const engagement = monitorOn ? summary() : undefined;
      setSaved(
        await api<FinishedSession>(`/sessions/${sessionId}/finish`, "POST", {
          ...result,
          engagement,
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const accuracy =
    result && result.attempts
      ? Math.round((result.hits / result.attempts) * 100)
      : null;

  return (
    <section className="play-page" aria-labelledby="game-title">
      <div className="hud">
        <div>
          <span className="eyebrow">{game.skill}</span>
          <h1 id="game-title" style={{ fontSize: "1.4rem" }}>
            {game.name}
          </h1>
        </div>
        <div className="row" style={{ gap: 18 }}>
          <span className="badge">Level {difficulty}</span>
          <span className="badge exp">
            Fellow eye {percent(settings.fellow_contrast)}
          </span>
          <span>
            <strong>{score}</strong> <span className="muted small">points</span>
          </span>
          <span aria-live="off">
            <strong>{seconds}</strong>{" "}
            <span className="muted small">s left</span>
          </span>
        </div>
      </div>

      <div className="game-stage">
        <div
          ref={host}
          className="game-canvas"
          tabIndex={0}
          role="application"
          aria-label={`${game.name}. ${game.howTo}`}
        />
        {monitorOn && started && !result && (
          <div
            className={`monitor-chip ${prompt === "ok" ? "" : "alert"}`}
            role="status"
          >
            <Eye size={14} aria-hidden="true" />
            {monitorReady ? PROMPTS[prompt] : "Starting monitor…"}
            {distance && monitorReady ? ` · ~${distance} cm` : ""}
          </div>
        )}
        {!started && (
          <div className="stage-overlay">
            <div className="card stack">
              <Glasses
                size={36}
                aria-hidden="true"
                style={{ margin: "0 auto", color: "var(--primary)" }}
              />
              <h2>Glasses on?</h2>
              <p className="muted">
                The stronger eye looks through the <strong>{fellowLens}</strong>{" "}
                lens, the other eye through the <strong>{otherLens}</strong>{" "}
                lens. Sit about an arm's length from the screen.
              </p>
              <p className="small muted">{game.howTo}</p>
              <button
                className="btn big"
                onClick={() => {
                  setStarted(true);
                  setPausedState(false);
                  host.current?.focus();
                }}
              >
                <Play size={20} aria-hidden="true" /> Start round
              </button>
            </div>
          </div>
        )}
        {absentPause && !result && (
          <div className="stage-overlay">
            <div className="card stack">
              <h2>Paused while you were away</h2>
              <p className="muted">
                Come back in front of the screen and press continue.
              </p>
              <button className="btn big" onClick={() => setPausedState(false)}>
                <Play size={20} aria-hidden="true" /> Continue
              </button>
            </div>
          </div>
        )}
        {result && (
          <div className="stage-overlay">
            <div className="card stack" role="status">
              <span className="eyebrow">
                {result.status === "completed"
                  ? "Round complete"
                  : "Round ended"}
              </span>
              <h2>
                {accuracy !== null && accuracy >= 80
                  ? "Brilliant play!"
                  : "Nice work, every round counts."}
              </h2>
              <p className="muted">
                {result.hits} of {result.attempts} actions successful
                {accuracy !== null ? ` (${accuracy}%)` : ""} in{" "}
                {result.duration_seconds} seconds.
              </p>
              {saved?.contrast && (
                <Banner
                  kind={
                    saved.contrast.current > saved.contrast.previous
                      ? "success"
                      : "info"
                  }
                >
                  {saved.contrast.reason}
                </Banner>
              )}
              {error && <Banner kind="error">{error}</Banner>}
              {saved ? (
                <button className="btn big" onClick={onExit}>
                  Back to games
                </button>
              ) : (
                <div className="row" style={{ justifyContent: "center" }}>
                  <button
                    className="btn"
                    disabled={saving}
                    onClick={() => void save()}
                  >
                    {saving ? "Saving…" : "Save results"}
                  </button>
                  <button className="btn secondary" onClick={onExit}>
                    Leave without saving
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="controls no-print">
        <button
          className="btn secondary"
          disabled={!started || !!result}
          onClick={() => setPausedState(!paused)}
        >
          {paused ? (
            <Play size={18} aria-hidden="true" />
          ) : (
            <Pause size={18} aria-hidden="true" />
          )}
          {paused ? "Resume" : "Pause"}
        </button>
        <button
          className="btn secondary"
          disabled={!started || !!result}
          onClick={() => scene.current?.finish("abandoned")}
        >
          <Square size={16} aria-hidden="true" /> End round
        </button>
        {settings.camera_features ? (
          <>
            <button
              className="btn secondary"
              disabled={!!result}
              aria-pressed={handOn}
              onClick={() => setHandOn(!handOn)}
            >
              {handOn ? (
                <CameraOff size={18} aria-hidden="true" />
              ) : (
                <Hand size={18} aria-hidden="true" />
              )}
              {handOn ? "Hand control off" : "Hand control"}
            </button>
            <button
              className="btn secondary"
              disabled={!!result}
              aria-pressed={monitorOn}
              onClick={() => setMonitorOn(!monitorOn)}
            >
              {monitorOn ? (
                <CameraOff size={18} aria-hidden="true" />
              ) : (
                <Camera size={18} aria-hidden="true" />
              )}
              {monitorOn ? "Monitor off" : "Session monitor"}
            </button>
          </>
        ) : (
          <span className="muted small row">
            <CameraOff size={16} aria-hidden="true" /> Camera features are off.
            A parent can allow them in Training settings.
          </span>
        )}
      </div>

      {(handOn || monitorOn) && (
        <div className="camera-row">
          {handOn && (
            <video
              ref={handVideo}
              muted
              playsInline
              aria-label="Hand tracking camera preview"
            />
          )}
          {monitorOn && (
            <video
              ref={monitorVideo}
              muted
              playsInline
              aria-label="Session monitor camera preview"
            />
          )}
          <p className="small muted" style={{ maxWidth: "52ch" }}>
            The camera image is analysed in this browser and immediately
            discarded. Nothing is recorded or uploaded; only summary numbers
            (such as how often a face was in view) are saved with the round.
          </p>
        </div>
      )}
      {handError && <Banner kind="warn">{handError}</Banner>}
      {monitorError && <Banner kind="warn">{monitorError}</Banner>}
    </section>
  );
}
