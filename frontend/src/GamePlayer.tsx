import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Pause, Play, Square, RotateCcw } from "lucide-react";
import { api, games } from "./api";
import type { Calibration, GameId, GameResult } from "./api";
import { createGame } from "./game-engine";
import type { BaseGameScene } from "./game-engine";
import { useHandTracking } from "./vision";
import type { HandInput } from "./vision";

interface GamePlayerProps {
  sessionId: string;
  gameId: GameId;
  difficulty: number;
  calibration: Calibration;
  onExit: () => void;
}

export default function GamePlayer({
  sessionId,
  gameId,
  difficulty,
  calibration,
  onExit,
}: GamePlayerProps) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<BaseGameScene | null>(null);
  const hand = useRef<HandInput>({
    x: 0.5,
    y: 0.5,
    pinch: false,
    active: false,
  });
  const [camera, setCamera] = useState(false);
  const { video, error: cameraError, ready } = useHandTracking(camera, hand);
  const [score, setScore] = useState(0),
    [seconds, setSeconds] = useState(60);
  const [paused, setPaused] = useState(false),
    [result, setResult] = useState<GameResult | null>(null);
  const [saved, setSaved] = useState(false),
    [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const game = games.find((g) => g.id === gameId)!;

  useEffect(() => {
    const instance = createGame(host.current!, {
      game: gameId,
      difficulty,
      calibration,
      hand,
      onTick: (value, remaining) => {
        setScore(value);
        setSeconds(remaining);
      },
      onFinish: (value) => {
        setResult(value);
        setCamera(false);
      },
      config: { duration: 60 },
    });
    scene.current = instance.scene;
    const hide = () => {
      if (document.hidden) {
        instance.scene.paused = true;
        setPaused(true);
        setCamera(false);
      }
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (!instance.scene.finished) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("beforeunload", unload);
    return () => {
      instance.game.destroy(true);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("beforeunload", unload);
    };
  }, [gameId, difficulty, calibration]);

  async function save() {
    if (!result || saving) return;
    setSaving(true);
    setError("");
    try {
      await api(`/games/sessions/${sessionId}/finish`, "POST", result);
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function handleRestart() {
    setResult(null);
    setSaved(false);
    setScore(0);
    setSeconds(60);
    setPaused(false);
    if (scene.current) {
      scene.current.finished = false;
      scene.current.paused = false;
      scene.current.hits = 0;
      scene.current.attempts = 0;
      scene.current.elapsed = 0;
      scene.current.reactions = [];
      // Scene will restart on next tick
    }
  }

  return (
    <section className="play-page">
      <div className="section-heading">
        <div>
          <span className="eyebrow">YOUR PLAY SPACE</span>
          <h1>{game.name}</h1>
        </div>
        <span className="pill">Level {difficulty} · 60-second round</span>
      </div>
      <div className="game-hud">
        <strong>
          {score} <small>points</small>
        </strong>
        <span aria-live="off">{seconds}s remaining</span>
        <span>
          {paused ? "Paused" : result ? "Round ended" : "Ready, set, explore"}
        </span>
      </div>
      <div
        ref={host}
        className="game-canvas"
        tabIndex={0}
        role="application"
        aria-label={`${game.name}. ${gameId === "pattern-pairs" ? "Arrow keys to select, space to match." : "Left and right arrow keys to move. Mouse and touch also work."}`}
      />
      <div className="game-controls">
        <button
          className="secondary"
          disabled={!!result}
          onClick={() => {
            if (scene.current) scene.current.paused = !paused;
            setPaused(!paused);
          }}
        >
          {paused ? <Play size={18} /> : <Pause size={18} />}{" "}
          {paused ? "Resume" : "Pause"}
        </button>
        <button
          className="secondary"
          disabled={!!result}
          onClick={() => setCamera(!camera)}
        >
          {camera ? <CameraOff size={18} /> : <Camera size={18} />}{" "}
          {camera ? "Turn camera off" : "Enable hand control"}
        </button>
        <button
          className="secondary"
          disabled={!!result}
          onClick={() => scene.current?.finish("abandoned")}
        >
          <Square size={16} /> End round
        </button>
        <button
          className="secondary"
          onClick={() => setShowSettings(!showSettings)}
        >
          <RotateCcw size={16} /> Settings
        </button>
      </div>
      <p className="muted">
        {gameId === "pattern-pairs" || gameId === "prism-puzzler" || gameId === "meteor-matcher"
          ? "Use arrows + Space, click, tap, or point and pinch."
          : "Move with ← →, your mouse, a finger on the play area, or your hand."}{" "}
        Pause whenever you need a break.
      </p>
      {camera && (
        <div className="camera-panel">
          <video
            ref={video}
            muted
            playsInline
            aria-label="Local camera preview"
          />
          <p>
            {ready ? "Hand control is on." : "Starting local hand tracking…"}{" "}
            Frames stay in this browser. Nothing is recorded or uploaded.
          </p>
        </div>
      )}
      {cameraError && (
        <p role="status" className="notice">
          {cameraError}
        </p>
      )}
      {showSettings && (
        <div className="settings-modal">
          <div className="modal-content">
            <h3>Game Settings</h3>
            <div className="setting-row">
              <label>
                Difficulty
                <select
                  value={difficulty}
                  onChange={(e) => {
                    const newDiff = Number(e.target.value);
                    // Would need to restart game with new difficulty
                  }}
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <option key={n} value={n}>Level {n}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="setting-row">
              <label>
                <input type="checkbox" checked={camera} onChange={(e) => setCamera(e.target.checked)} />
                Hand Tracking
              </label>
            </div>
            <div className="setting-row">
              <button className="secondary" onClick={handleRestart}>
                <RotateCcw size={16} /> Restart Round
              </button>
            </div>
            <button className="secondary" onClick={() => setShowSettings(false)}>Close</button>
          </div>
        </div>
      )}
      {result && (
        <div className="result-card" role="status">
          <span className="eyebrow">
            {result.status === "completed" ? "ROUND COMPLETE" : "ROUND ENDED"}
          </span>
          <h2>A little play goes a long way.</h2>
          <p>
            {result.hits} successful actions from {result.attempts} attempts.{" "}
            {result.duration_seconds} seconds of play.
          </p>
          {error && <p className="error">{error}</p>}
          {saved ? (
            <>
              <p>Results saved to your dashboard.</p>
              <button onClick={onExit}>Back to dashboard</button>
            </>
          ) : (
            <>
              <button disabled={saving} onClick={() => void save()}>
                {saving ? "Saving…" : "Save results"}
              </button>
              <button className="secondary" onClick={onExit}>
                Leave without saving
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}