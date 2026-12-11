import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  Check,
  CircleHelp,
  CreditCard,
  Flame,
  Gamepad2,
  Glasses,
  Home,
  LayoutDashboard,
  LogOut,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  Users,
} from "lucide-react";
import { api, games, setCsrf } from "./api";
import type {
  Analytics,
  Calibration,
  GameId,
  Overview,
  Profile,
  Role,
  Subscription,
  User,
} from "./api";
const GamePlayer = lazy(() => import("./GamePlayer"));
const avatars: Record<string, string> = {
  fox: "🦊",
  owl: "🦉",
  bear: "🐻",
  cat: "🐱",
  panda: "🐼",
};
const roleNames: Record<Role, string> = {
  parent: "Family space",
  child: "My play space",
  clinician: "Clinician space",
  admin: "Administration",
};
type Page =
  "dashboard" | "games" | "profiles" | "settings" | "subscription" | "privacy";
const defaultCalibration: Calibration = { red: 1, blue: 1, swap: false };
function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <Glasses size={25} />
      </span>
      <span>
        Ambly<span className="brand-soft">Play</span>
        <small>A LITTLE PLAY. A NEW DISCOVERY.</small>
      </span>
    </div>
  );
}
function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [username, setUsername] = useState("demo-parent"),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="login-page">
      <div className="login-story">
        <Brand />
        <span className="pill light">A WORLD OF LITTLE DISCOVERIES</span>
        <h1>
          More wonder.
          <br />
          More play.
          <br />
          <em>Together.</em>
        </h1>
        <p>
          A thoughtful space for playful exploration, colorful challenges, and
          shared progress.
        </p>
        <div className="login-art" aria-hidden="true">
          <span className="planet">✦</span>
          <span className="orbit" />
          <span className="small-star">✦</span>
          <span className="moon">◒</span>
        </div>
        <p className="login-note">
          Research-informed engineering demonstrator.
          <br />
          Not a medical treatment. Synthetic profiles only.
        </p>
      </div>
      <section className="login-form">
        <span className="eyebrow">WELCOME TO AMBLYPLAY</span>
        <h2>
          Your next discovery
          <br />
          starts here.
        </h2>
        <p className="muted">Sign in to explore your demonstration space.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              const u = await api<User>("/auth/login", "POST", {
                username,
                password,
              });
              setCsrf(u.csrf);
              onLogin(u);
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Demo account
            <select
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            >
              <option value="demo-parent">Parent · Family dashboard</option>
              <option value="demo-child">Child · Play space</option>
              <option value="demo-clinician">
                Clinician · Assigned families
              </option>
              <option value="demo-admin">Administrator · Operations</option>
              <option value="demo-other-parent">
                Second parent · Isolated family
              </option>
            </select>
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              minLength={8}
              required
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="wide" disabled={busy}>
            {busy ? "Signing in…" : "Enter your space"}
            <ArrowRight size={18} />
          </button>
        </form>
        <div className="notice">
          <ShieldCheck size={20} />
          <p>
            Use the locally generated demo password supplied by your project
            operator. No real child or health information belongs here.
          </p>
        </div>
        <small>
          Camera access is optional and off by default. Payments are simulated.
        </small>
      </section>
    </main>
  );
}
export default function App() {
  const [user, setUser] = useState<User | null>(null),
    [loading, setLoading] = useState(true),
    [page, setPage] = useState<Page>("dashboard");
  const [profiles, setProfiles] = useState<Profile[]>([]),
    [selected, setSelected] = useState(""),
    [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null),
    [subscription, setSubscription] = useState<Subscription | null>(null);
  const [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [calibration, setCalibration] =
      useState<Calibration>(defaultCalibration),
    [difficulty, setDifficulty] = useState(1);
  const [activeGame, setActiveGame] = useState<{
    id: GameId;
    session: string;
    calibration: Calibration;
    difficulty: number;
  } | null>(null);
  const [newProfile, setNewProfile] = useState(false),
    [nickname, setNickname] = useState("Luna Owl"),
    [eraseId, setEraseId] = useState("");
  useEffect(() => {
    if (!newProfile && !eraseId) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), select, input, [tabindex="0"]',
        ) || [],
      );
    focusable()[0]?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNewProfile(false);
        setEraseId("");
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items.at(-1)?.focus();
      } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault();
        items[0]?.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      previous?.focus();
    };
  }, [newProfile, eraseId]);
  const refresh = useCallback(async (account: User, profileId?: string) => {
    if (account.role === "admin") {
      setOverview(await api<Overview>("/admin/overview"));
      return;
    }
    const items = await api<Profile[]>("/profiles");
    setProfiles(items);
    const id = items.some((p) => p.id === profileId)
      ? profileId!
      : items[0]?.id || "";
    setSelected(id);
    setAnalytics(id ? await api<Analytics>(`/profiles/${id}/analytics`) : null);
    if (account.role === "parent")
      setSubscription(await api<Subscription>("/subscription"));
  }, []);
  useEffect(() => {
    api<User>("/auth/me")
      .then(async (u) => {
        setCsrf(u.csrf);
        setUser(u);
        await refresh(u);
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, [refresh]);
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const profile = profiles.find((p) => p.id === selected),
    canPlay = user?.role === "parent" || user?.role === "child";
  const navigate = (target: Page) => {
    setPage(target);
    setMessage("");
    setError("");
  };
  const start = (id: GameId) =>
    void run(async () => {
      const result = await api<{ id: string }>(
        `/profiles/${selected}/sessions`,
        "POST",
        { game: id, difficulty },
      );
      setActiveGame({
        id,
        session: result.id,
        calibration: { ...calibration },
        difficulty,
      });
    });
  if (loading)
    return (
      <main className="loading">
        <Brand />
        <p>Opening your space…</p>
      </main>
    );
  if (!user)
    return (
      <Login
        onLogin={(u) => {
          setUser(u);
          setPage("dashboard");
          void run(() => refresh(u));
        }}
      />
    );
  const selector = (
    <ProfileSelect
      profiles={profiles}
      selected={selected}
      onChange={(id) => void run(() => refresh(user, id))}
    />
  );
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar" inert={newProfile || !!eraseId}>
        <Brand />
        <span className="sidebar-label">{roleNames[user.role]}</span>
        <nav aria-label="Main navigation">
          {(
            [
              { id: "dashboard", label: "Overview", icon: LayoutDashboard },
              { id: "games", label: "Game library", icon: Gamepad2 },
              {
                id: "profiles",
                label:
                  user.role === "clinician"
                    ? "Assigned profiles"
                    : "Family profiles",
                icon: Users,
              },
              { id: "settings", label: "Display & controls", icon: Settings2 },
              { id: "subscription", label: "Demo plans", icon: CreditCard },
              { id: "privacy", label: "Privacy & about", icon: CircleHelp },
            ] as const
          )
            .filter((i) =>
              user.role === "admin"
                ? ["dashboard", "privacy"].includes(i.id)
                : i.id !== "subscription" || user.role === "parent",
            )
            .map((i) => (
              <button
                key={i.id}
                disabled={!!activeGame}
                className={page === i.id ? "nav-item active" : "nav-item"}
                onClick={() => navigate(i.id)}
              >
                <i.icon size={20} />
                {i.label}
                {page === i.id && <span className="nav-dot" />}
              </button>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <Sparkles size={22} />
            <strong>Little moments matter.</strong>
            <p>
              Explore at your own pace.
              <br />A break is always okay.
            </p>
          </div>
          <button
            className="nav-item"
            disabled={!!activeGame || busy}
            onClick={() =>
              void run(async () => {
                await api("/auth/logout", "POST");
                setUser(null);
                setCsrf("");
                setProfiles([]);
                setAnalytics(null);
                setCalibration(defaultCalibration);
              })
            }
          >
            <LogOut size={20} />
            Sign out
          </button>
        </div>
      </aside>
      <div className="workspace" inert={newProfile || !!eraseId}>
        <header className="topbar">
          <div className="breadcrumb">
            <Home size={16} />
            <span>/</span>
            {roleNames[user.role]}
          </div>
          <div className="topbar-right">
            <span className="demo-badge">
              <span />
              Demo environment
            </span>
            <div className="account-avatar">{user.role[0].toUpperCase()}</div>
            <span className="account-name">
              {user.username}
              <small>{user.role}</small>
            </span>
          </div>
        </header>
        <main id="main" className="main" tabIndex={-1}>
          {error && (
            <div className="error banner" role="alert">
              {error}
            </div>
          )}
          {message && (
            <div className="success banner" role="status">
              {message}
            </div>
          )}
          {activeGame ? (
            <Suspense fallback={<p>Loading your play space…</p>}>
              <GamePlayer
                sessionId={activeGame.session}
                gameId={activeGame.id}
                difficulty={activeGame.difficulty}
                calibration={activeGame.calibration}
                onExit={() => {
                  setActiveGame(null);
                  void run(() => refresh(user, selected));
                }}
              />
            </Suspense>
          ) : (
            <>
              {page === "dashboard" && user.role === "admin" && (
                <>
                  <div className="section-heading">
                    <div>
                      <span className="eyebrow">OPERATIONS</span>
                      <h1>A clear view of the system.</h1>
                      <p className="muted">
                        Operational events without family gameplay records.
                      </p>
                    </div>
                    <button
                      className="secondary"
                      onClick={() => void run(() => refresh(user))}
                    >
                      Refresh
                    </button>
                  </div>
                  <div className="stats-grid">
                    <Stat
                      label="Demo accounts"
                      value={overview?.accounts || 0}
                      unit="accounts"
                      icon={Users}
                      color="mint"
                    />
                    <Stat
                      label="Signed-in sessions"
                      value={overview?.active_sessions || 0}
                      unit="sessions"
                      icon={Activity}
                      color="peach"
                    />
                  </div>
                  <section className="panel">
                    <h2>Recent audit events</h2>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Event</th>
                            <th>Time</th>
                          </tr>
                        </thead>
                        <tbody>
                          {overview?.events.map((e, i) => (
                            <tr key={i}>
                              <td>{e.action.replaceAll("_", " ")}</td>
                              <td>{new Date(e.created_at).toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}
              {page === "dashboard" && user.role !== "admin" && (
                <>
                  <div className="section-heading">
                    <div>
                      <span className="eyebrow">
                        A LITTLE PROGRESS, EVERY DAY
                      </span>
                      <h1>
                        {user.role === "child"
                          ? "Ready for a little adventure?"
                          : user.role === "clinician"
                            ? "See the story behind the play."
                            : "Hello, explorer’s family."}{" "}
                        <span className="greeting-star">✦</span>
                      </h1>
                      <p className="muted">
                        A happy place to play, discover, and celebrate the
                        little wins.
                      </p>
                    </div>
                    {selector}
                  </div>
                  <section className="hero">
                    <div className="hero-copy">
                      <span className="pill light">
                        <Sparkles size={14} />
                        MADE FOR CURIOUS MINDS
                      </span>
                      <h2>
                        Small adventures.
                        <br />
                        <em>Bright discoveries.</em>
                      </h2>
                      <p>
                        Three playful worlds, a pace that feels right,
                        <br />
                        and something new to explore each time.
                      </p>
                      <button
                        className="cream-button"
                        onClick={() => navigate(canPlay ? "games" : "profiles")}
                      >
                        {canPlay ? "Let’s play" : "Explore profiles"}
                        <ArrowRight size={19} />
                      </button>
                    </div>
                    <div className="hero-art" aria-hidden="true">
                      <div className="arc" />
                      <div className="arc arc-two" />
                      <div className="floating-card card-red">✦</div>
                      <div className="floating-card card-blue">◒</div>
                      <span className="art-star">✦</span>
                      <span className="art-dot" />
                      <div className="hero-caption">
                        ● A little play. A new discovery.
                      </div>
                    </div>
                  </section>
                  <div className="stats-grid">
                    <Stat
                      label="Time well played"
                      value={analytics?.minutes || 0}
                      unit="min"
                      icon={Timer}
                      color="mint"
                    />
                    <Stat
                      label="Rounds completed"
                      value={analytics?.sessions || 0}
                      unit="rounds"
                      icon={Gamepad2}
                      color="peach"
                    />
                    <Stat
                      label="Game accuracy"
                      value={analytics?.accuracy || 0}
                      unit="%"
                      icon={Target}
                      color="lavender"
                    />
                    <Stat
                      label="Play streak"
                      value={analytics?.streak || 0}
                      unit="days"
                      icon={Flame}
                      color="yellow"
                    />
                  </div>
                  <div className="dashboard-lower">
                    <section className="panel">
                      <div className="section-heading compact">
                        <div>
                          <span className="eyebrow">YOUR WEEK IN PLAY</span>
                          <h2>Little steps add up.</h2>
                        </div>
                        <span className="pill">Last 7 days</span>
                      </div>
                      <div
                        className="chart"
                        aria-label="Completed rounds per day"
                      >
                        {analytics?.daily.map((d) => (
                          <div className="chart-column" key={d.date}>
                            <span>{d.sessions}</span>
                            <div className="chart-track">
                              <div
                                className="chart-bar"
                                style={{
                                  height: `${d.sessions ? Math.max(8, (d.sessions / Math.max(1, ...analytics.daily.map((x) => x.sessions))) * 100) : 2}%`,
                                }}
                              />
                            </div>
                            <small>
                              {new Date(
                                `${d.date}T12:00:00`,
                              ).toLocaleDateString(undefined, {
                                weekday: "short",
                              })}
                            </small>
                          </div>
                        ))}
                      </div>
                      {!analytics?.sessions && (
                        <p className="chart-note">
                          Your first completed round starts the story.
                        </p>
                      )}
                    </section>
                    <section className="panel insight-panel">
                      <div className="icon-box lavender">
                        <Sparkles size={24} />
                      </div>
                      <span className="eyebrow">A PACE THAT FITS</span>
                      <h2>
                        Room to find
                        <br />
                        your rhythm.
                      </h2>
                      <p>
                        {analytics?.recommendation.reason ||
                          "Start with a gentle game pace."}
                      </p>
                      <div className="level-row">
                        <span>Suggested game level</span>
                        <strong>
                          {analytics?.recommendation.level || 1}
                          <small> / 5</small>
                        </strong>
                      </div>
                      {canPlay && (
                        <button
                          className="text-button"
                          onClick={() => {
                            setDifficulty(analytics?.recommendation.level || 1);
                            navigate("games");
                          }}
                        >
                          Use this pace
                          <ArrowRight size={17} />
                        </button>
                      )}
                      <small>
                        Game performance, never a health assessment.
                      </small>
                    </section>
                  </div>
                  <GameCards
                    canPlay={canPlay}
                    onPlay={() => navigate("games")}
                  />
                  <History analytics={analytics} />
                </>
              )}
              {page === "games" && (
                <>
                  <div className="section-heading">
                    <div>
                      <span className="eyebrow">PICK YOUR NEXT ADVENTURE</span>
                      <h1>A whole world of play.</h1>
                      <p className="muted">
                        Three different challenges. One comfortable pace.
                      </p>
                    </div>
                    {selector}
                  </div>
                  <div className="notice">
                    <Glasses size={24} />
                    <p>
                      Red and cyan channels support anaglyph exploration. Review
                      display settings with demonstration glasses. This is not
                      treatment or a vision test.
                    </p>
                    <button
                      className="text-button"
                      onClick={() => navigate("settings")}
                    >
                      Display settings
                      <ArrowRight size={16} />
                    </button>
                  </div>
                  <div className="game-options">
                    <label>
                      Game difficulty
                      <select
                        value={difficulty}
                        onChange={(e) => setDifficulty(Number(e.target.value))}
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>
                            Level {n}
                            {n === 1 ? " · Gentle" : n === 5 ? " · Quick" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <span className="muted">
                      60-second rounds · pause any time · no sound required
                    </span>
                  </div>
                  {!profile?.consent && (
                    <div className="notice">
                      <ShieldCheck size={22} />
                      <p>
                        A parent must enable demonstration consent in Family
                        profiles before play.
                      </p>
                      {user.role === "parent" && (
                        <button
                          className="text-button"
                          onClick={() => navigate("profiles")}
                        >
                          Manage consent
                        </button>
                      )}
                    </div>
                  )}
                  <GameCards
                    canPlay={canPlay && !!profile?.consent && !busy}
                    onPlay={start}
                  />
                </>
              )}
              {page === "profiles" && (
                <>
                  <div className="section-heading">
                    <div>
                      <span className="eyebrow">YOUR LITTLE EXPLORERS</span>
                      <h1>Meet your play team.</h1>
                      <p className="muted">
                        Synthetic characters only. No names, birthdays,
                        diagnoses, or health details.
                      </p>
                    </div>
                    {user.role === "parent" && (
                      <button
                        disabled={busy || profiles.length >= 5}
                        onClick={() => setNewProfile(true)}
                      >
                        <Plus size={18} />
                        Add demo profile
                      </button>
                    )}
                  </div>
                  <div className="profile-grid">
                    {profiles.map((p) => (
                      <section className="panel profile-card" key={p.id}>
                        <span className="profile-avatar">
                          {avatars[p.avatar]}
                        </span>
                        <h2>{p.nickname}</h2>
                        <span className="pill">Synthetic profile</span>
                        <p className={p.consent ? "consent-on" : "muted"}>
                          <ShieldCheck size={17} />
                          {p.consent
                            ? "Demonstration consent enabled"
                            : "Consent not enabled"}
                        </p>
                        <button
                          className="secondary wide"
                          onClick={() =>
                            void run(async () => {
                              await refresh(user, p.id);
                              navigate("dashboard");
                            })
                          }
                        >
                          View game progress
                          <ArrowRight size={17} />
                        </button>
                        {user.role === "parent" && (
                          <>
                            <button
                              className="text-button"
                              disabled={busy}
                              onClick={() =>
                                void run(async () => {
                                  await api(
                                    `/profiles/${p.id}/consent`,
                                    "POST",
                                    { granted: !p.consent },
                                  );
                                  await refresh(user, selected);
                                  setMessage(
                                    p.consent
                                      ? "Consent revoked. New play and result storage are blocked."
                                      : "Consent enabled for synthetic demonstration play.",
                                  );
                                })
                              }
                            >
                              {p.consent
                                ? "Revoke demo consent"
                                : "Enable demo consent"}
                            </button>
                            <button
                              className="danger-link"
                              onClick={() => setEraseId(p.id)}
                            >
                              Erase profile & results
                            </button>
                          </>
                        )}
                      </section>
                    ))}
                  </div>
                  <section className="notice">
                    <ShieldCheck size={24} />
                    <p>
                      Enabling consent acknowledges the synthetic-data
                      demonstration notice, version demo-2026-12. Revocation
                      blocks new rounds and result submissions. Erasure removes
                      the profile and its recorded play.
                    </p>
                  </section>
                </>
              )}
              {page === "settings" && (
                <>
                  <span className="eyebrow">MAKE YOURSELF COMFORTABLE</span>
                  <h1>Your display. Your pace.</h1>
                  <p className="muted">
                    Display exploration controls, not prescribed treatment
                    settings. Changes apply to the next round.
                  </p>
                  <div className="settings-grid">
                    <section className="panel">
                      <h2>Color channel preview</h2>
                      <div
                        className="calibration-preview"
                        aria-label="Red and cyan sample symbols"
                      >
                        <span
                          style={{
                            color: calibration.swap
                              ? `rgba(0,220,255,${calibration.blue})`
                              : `rgba(255,45,55,${calibration.red})`,
                          }}
                        >
                          ✦
                        </span>
                        <span
                          style={{
                            color: calibration.swap
                              ? `rgba(255,45,55,${calibration.red})`
                              : `rgba(0,220,255,${calibration.blue})`,
                          }}
                        >
                          ◒
                        </span>
                        <span className="neutral-cue">+</span>
                      </div>
                      <p>
                        Screens and glasses vary. This preview is not clinically
                        calibrated.
                      </p>
                      <label>
                        Red channel intensity ·{" "}
                        {Math.round(calibration.red * 100)}%
                        <input
                          type="range"
                          min="0.2"
                          max="1"
                          step="0.05"
                          value={calibration.red}
                          onChange={(e) =>
                            setCalibration({
                              ...calibration,
                              red: Number(e.target.value),
                            })
                          }
                        />
                      </label>
                      <label>
                        Cyan channel intensity ·{" "}
                        {Math.round(calibration.blue * 100)}%
                        <input
                          type="range"
                          min="0.2"
                          max="1"
                          step="0.05"
                          value={calibration.blue}
                          onChange={(e) =>
                            setCalibration({
                              ...calibration,
                              blue: Number(e.target.value),
                            })
                          }
                        />
                      </label>
                      <label className="check-label">
                        <input
                          type="checkbox"
                          checked={calibration.swap}
                          onChange={(e) =>
                            setCalibration({
                              ...calibration,
                              swap: e.target.checked,
                            })
                          }
                        />
                        Swap game elements between channels
                      </label>
                      <button
                        className="secondary"
                        onClick={() => setCalibration(defaultCalibration)}
                      >
                        Reset display settings
                      </button>
                    </section>
                    <section className="panel">
                      <h2>More than one way to play.</h2>
                      {[
                        [
                          "Keyboard",
                          "Arrow keys move the basket or paddle. In Pattern Pairs, arrows select a tile and Space or Enter chooses it.",
                        ],
                        [
                          "Mouse & touch",
                          "Move or touch the play area to guide the paddle. Tap matching symbols.",
                        ],
                        [
                          "Optional hand control",
                          "Enable inside a game. Point to move; pinch to select. Frames and landmarks stay in browser memory. Nothing is uploaded or recorded.",
                        ],
                        [
                          "Take a break",
                          "Pause any time. Switching tabs pauses play and turns the camera off. Stop if the display feels uncomfortable.",
                        ],
                      ].map(([title, text]) => (
                        <div className="control-description" key={title}>
                          <strong>{title}</strong>
                          <p>{text}</p>
                        </div>
                      ))}
                    </section>
                  </div>
                </>
              )}
              {page === "subscription" && user.role === "parent" && (
                <>
                  <span className="eyebrow">EXPLORE THE BUSINESS MODEL</span>
                  <h1>A plan for every kind of play.</h1>
                  <p className="muted">
                    Simulation only. No payment details, no transactions, no
                    shipments. All demo games remain available.
                  </p>
                  <div className="plan-grid">
                    {[
                      {
                        id: "basic",
                        title: "Basic",
                        price: "9.99",
                        items: [
                          "Three dichoptic games",
                          "Family progress overview",
                          "Keyboard, touch & mouse",
                        ],
                      },
                      {
                        id: "premium",
                        title: "Premium",
                        price: "19.99",
                        items: [
                          "Everything in Basic",
                          "Explainable pace suggestions",
                          "Detailed game history",
                        ],
                      },
                      {
                        id: "clinic",
                        title: "Clinic",
                        price: "49",
                        items: [
                          "Assigned-family overview",
                          "Multi-profile progress",
                          "Strict access boundaries",
                        ],
                      },
                    ].map((plan) => (
                      <section
                        className={`panel plan-card ${plan.id === "premium" ? "featured" : ""}`}
                        key={plan.id}
                      >
                        <span className="eyebrow">DEMONSTRATION PLAN</span>
                        <h2>{plan.title}</h2>
                        <div className="price">
                          ${plan.price}
                          <small>/month concept</small>
                        </div>
                        <ul>
                          {plan.items.map((item) => (
                            <li key={item}>
                              <Check size={17} />
                              {item}
                            </li>
                          ))}
                        </ul>
                        <button
                          className="wide"
                          disabled={
                            busy ||
                            (subscription?.plan === plan.id &&
                              subscription.status === "active")
                          }
                          onClick={() =>
                            void run(async () => {
                              setSubscription(
                                await api<Subscription>(
                                  "/subscription",
                                  "POST",
                                  { plan: plan.id, simulate_success: true },
                                ),
                              );
                              setMessage(
                                "Simulated plan updated. No money was charged.",
                              );
                            })
                          }
                        >
                          {subscription?.plan === plan.id &&
                          subscription.status === "active"
                            ? "Current demo plan"
                            : "Simulate this plan"}
                        </button>
                      </section>
                    ))}
                  </div>
                  <section className="panel">
                    <h2>Test the subscription flow</h2>
                    <p>
                      Current status:{" "}
                      <strong>{subscription?.status || "active"}</strong>. Plans
                      represent the business concept; paid entitlements are not
                      enforced in this demonstration.
                    </p>
                    <div className="button-row">
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            await api("/subscription", "POST", {
                              plan: "premium",
                              simulate_success: false,
                            });
                          })
                        }
                      >
                        Simulate declined payment
                      </button>
                      <button
                        className="secondary"
                        disabled={busy || subscription?.status === "cancelled"}
                        onClick={() =>
                          void run(async () => {
                            await api("/subscription", "DELETE");
                            setSubscription(
                              await api<Subscription>("/subscription"),
                            );
                            setMessage(
                              "Demo subscription cancelled. No charges or refunds occurred.",
                            );
                          })
                        }
                      >
                        Cancel demo subscription
                      </button>
                    </div>
                  </section>
                  <div className="notice">
                    <Glasses size={24} />
                    <p>
                      <strong>Starter Kit concept</strong> — red/cyan glasses,
                      proposed at $5–10 in the original business model. This
                      demo has no ordering, shipping, or purchase flow.
                    </p>
                  </div>
                </>
              )}
              {page === "privacy" && (
                <>
                  <span className="eyebrow">BUILT WITH CARE</span>
                  <h1>Playful by nature. Thoughtful by design.</h1>
                  <section className="panel prose">
                    <h2>A demonstrator, not treatment.</h2>
                    <p>
                      AmblyPlay does not diagnose, prescribe, measure visual
                      improvement, or claim clinically validated effectiveness.
                      Game accuracy describes game actions only.
                    </p>
                    <h2>Only imaginary explorers.</h2>
                    <p>
                      Use supplied synthetic characters and demo accounts. Never
                      enter real children's health information. We store
                      password hashes, demonstration consent decisions, and
                      aggregate game-session results.
                    </p>
                    <h2>Your camera stays with you.</h2>
                    <p>
                      MediaPipe processes webcam frames locally with self-hosted
                      model assets. Frames, recordings and biometric landmarks
                      are never uploaded or stored. Turning the camera off,
                      leaving a game or switching tabs stops camera tracks.
                    </p>
                    <h2>Understand and control your data.</h2>
                    <p>
                      Parents may export family data, revoke demo consent, or
                      erase profiles and results. Revocation does not erase
                      older records. Minimal security audit events remain;
                      backup retention and erasure require operator handling.
                    </p>
                    {user.role === "parent" && (
                      <button
                        onClick={() =>
                          void run(async () => {
                            const data = await api("/export");
                            const url = URL.createObjectURL(
                              new Blob([JSON.stringify(data, null, 2)], {
                                type: "application/json",
                              }),
                            );
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = "amblyplay-synthetic-export.json";
                            a.click();
                            URL.revokeObjectURL(url);
                            setMessage("Synthetic family export downloaded.");
                          })
                        }
                      >
                        <ArrowDownToLine size={18} />
                        Export my demo family data
                      </button>
                    )}
                    <h2>No purchases. No paid services.</h2>
                    <p>
                      Subscriptions and payment outcomes are simulations. Local
                      deployment requires no domain, cloud account, card, or
                      paid API.
                    </p>
                  </section>
                </>
              )}
            </>
          )}
          <footer className="footer">
            <span>
              <ShieldCheck size={15} />
              Synthetic data. Thoughtful play.
            </span>
            <span>Engineering demonstrator · Not a medical treatment</span>
          </footer>
        </main>
      </div>
      {newProfile && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-title"
          >
            <h2 id="new-title">Meet a new explorer.</h2>
            <p>Pick an imaginary character. Never use a real child's name.</p>
            <label>
              Demo character
              <select
                autoFocus
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
              >
                {[
                  "Nova Fox",
                  "Luna Owl",
                  "Milo Bear",
                  "Sunny Cat",
                  "Cosmo Panda",
                ].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <div className="button-row">
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await api("/profiles", "POST", {
                      nickname,
                      avatar: nickname.split(" ")[1].toLowerCase(),
                    });
                    await refresh(user, selected);
                    setNewProfile(false);
                    setMessage(
                      "Synthetic profile added. Consent is off by default.",
                    );
                  })
                }
              >
                Create demo profile
              </button>
              <button
                className="secondary"
                onClick={() => setNewProfile(false)}
              >
                Cancel
              </button>
            </div>
          </section>
        </div>
      )}
      {eraseId && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="erase-title"
          >
            <h2 id="erase-title">Erase this demo profile?</h2>
            <p>
              This removes its rounds and consent history and disables a linked
              child account. This cannot be undone here.
            </p>
            <div className="button-row">
              <button
                className="danger"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await api(`/profiles/${eraseId}`, "DELETE");
                    setEraseId("");
                    await refresh(user);
                    setMessage(
                      "Synthetic profile and gameplay records erased.",
                    );
                  })
                }
              >
                Erase profile
              </button>
              <button
                autoFocus
                className="secondary"
                onClick={() => setEraseId("")}
              >
                Keep profile
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
function ProfileSelect({
  profiles,
  selected,
  onChange,
}: {
  profiles: Profile[];
  selected: string;
  onChange: (id: string) => void;
}) {
  return profiles.length ? (
    <label className="profile-select">
      <span>Viewing explorer</span>
      <select value={selected} onChange={(e) => onChange(e.target.value)}>
        {profiles.map((p) => (
          <option key={p.id} value={p.id}>
            {avatars[p.avatar]} {p.nickname}
          </option>
        ))}
      </select>
    </label>
  ) : null;
}
function Stat({
  label,
  value,
  unit,
  icon: Icon,
  color,
}: {
  label: string;
  value: number;
  unit: string;
  icon: typeof Timer;
  color: string;
}) {
  return (
    <section className="stat">
      <div className={`icon-box ${color}`}>
        <Icon size={21} />
      </div>
      <span>{label}</span>
      <strong>
        {value}
        <small>{unit}</small>
      </strong>
    </section>
  );
}
function GameCards({
  canPlay,
  onPlay,
}: {
  canPlay: boolean;
  onPlay: (id: GameId) => void;
}) {
  return (
    <section className="game-library">
      <div className="section-heading compact">
        <div>
          <span className="eyebrow">A DIFFERENT KIND OF SCREEN TIME</span>
          <h2>Find your favorite adventure.</h2>
        </div>
        <span className="pill">3 little worlds</span>
      </div>
      <div className="game-grid">
        {games.map((g, i) => (
          <article className="game-card" key={g.id}>
            <div className={`game-art ${g.color}`} aria-hidden="true">
              <span className="game-art-orbit" />
              <span className="game-symbol">{g.icon}</span>
              <span className="game-spark">✦</span>
              <span className="game-number">0{i + 1}</span>
            </div>
            <div className="game-card-body">
              <span className="eyebrow">{g.tag}</span>
              <h3>{g.name}</h3>
              <p>{g.description}</p>
              <button
                className="text-button"
                disabled={!canPlay}
                onClick={() => onPlay(g.id)}
              >
                {canPlay ? "Explore this game" : "Play access required"}
                <ArrowRight size={18} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
function History({ analytics }: { analytics: Analytics | null }) {
  return (
    <section className="panel history">
      <div className="section-heading compact">
        <h2>The play journal</h2>
        <span className="muted">{analytics?.window || "No rounds yet"}</span>
      </div>
      {analytics?.history.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Adventure</th>
                <th>When</th>
                <th>Level</th>
                <th>Points</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {analytics.history.map((r) => (
                <tr key={r.id}>
                  <td>{games.find((g) => g.id === r.game)?.name}</td>
                  <td>{new Date(r.created_at).toLocaleString()}</td>
                  <td>{r.difficulty}</td>
                  <td>{r.score}</td>
                  <td>
                    <span className="pill">{r.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state">
          <Gamepad2 size={28} />
          <p>No rounds recorded yet. Your next adventure can be the first.</p>
        </div>
      )}
    </section>
  );
}
