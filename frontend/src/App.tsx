import { Suspense, useCallback, useEffect, useState } from "react";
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
  Brain,
  Eye,
  Microscope,
  BarChart3,
  Trophy,
  FlaskConical,
  Cog,
  Layers,
  BookOpen,
  Briefcase,
  Bell,
  Moon,
  Sun,
  Globe,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { ThemeProvider, useTheme } from "./ThemeContext";
import { useAppStore } from "./store";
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
  Achievement,
} from "./api";
import { GamePlayer } from "./GamePlayer";
import { Layout, PageLayout, Section, Grid } from "./components/layout/PageLayout";
import { Header } from "./components/layout/Header";
import { Sidebar, SidebarHeader, SidebarContent, SidebarFooter } from "./components/layout/Sidebar";
import { Button } from "./components/ui/Button";
import { Card, CardHeader, CardTitle, CardContent } from "./components/ui/Card";
import { Badge } from "./components/ui/Badge";
import { Progress } from "./components/ui/Badge";
import { Modal, ConfirmDialog } from "./components/ui/Modal";
import { Input, Select, Textarea } from "./components/ui/Input";
import { Tabs, TabsList, TabTrigger, TabPanel } from "./components/ui/Tabs";
import { Avatar } from "./components/ui/Badge";
import { cn } from "./utils/cn";
import "./styles.css";

const GamePlayerLazy = Suspense.lazy(() => import("./GamePlayer"));

const avatars: Record<string, string> = {
  fox: "🦊",
  owl: "🦉",
  bear: "🐻",
  cat: "🐱",
  panda: "🐼",
  rabbit: "🐰",
  deer: "🦌",
  wolf: "🐺",
};

const themes: Record<string, { label: string; icon: string }> = {
  default: { label: "Default", icon: "🎨" },
  space: { label: "Space", icon: "🚀" },
  forest: { label: "Forest", icon: "🌲" },
  ocean: { label: "Ocean", icon: "🌊" },
  sunset: { label: "Sunset", icon: "🌅" },
  neon: { label: "Neon", icon: "🌈" },
};

const roleNames: Record<Role, string> = {
  parent: "Family Dashboard",
  child: "My Play Space",
  clinician: "Clinician Space",
  admin: "Administration",
};

type Page =
  | "dashboard"
  | "games"
  | "exercises"
  | "assessments"
  | "calibration"
  | "ai-engine"
  | "adaptive"
  | "profiles"
  | "settings"
  | "subscription"
  | "privacy"
  | "research"
  | "business"
  | "notifications";

const defaultCalibration: Calibration = {
  id: "",
  profile_id: "",
  name: "default",
  red_gain: 1,
  green_gain: 1,
  blue_gain: 1,
  cyan_gain: 1,
  gamma: 2.2,
  swap_channels: false,
  anaglyph_mode: "red-cyan",
  is_default: true,
  created_at: "",
  updated_at: "",
};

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
  const { t } = useTranslation();
  const [username, setUsername] = useState("demo-parent");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <main className="login-page">
      <div className="login-story">
        <Brand />
        <span className="pill light">{t("common.welcome")}</span>
        <h1>
          {t("auth.welcome_title_line1")}<br />
          {t("auth.welcome_title_line2")}<br />
          <em>{t("auth.welcome_title_line3")}</em>
        </h1>
        <p>{t("auth.welcome_subtitle")}</p>
        <div className="login-art" aria-hidden="true">
          <span className="planet">✦</span>
          <span className="orbit" />
          <span className="small-star">✦</span>
          <span className="moon">◒</span>
        </div>
        <p className="login-note">
          {t("auth.research_note")}<br />
          {t("auth.synthetic_only")}
        </p>
      </div>
      <section className="login-form">
        <span className="eyebrow">{t("auth.welcome_to")}</span>
        <h2>
          {t("auth.next_discovery")}<br />
          {t("auth.starts_here")}.
        </h2>
        <p className="muted">{t("auth.sign_in_explore")}</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              const u = await api<User>("/auth/login", "POST", { username, password });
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
            {t("auth.demo_account")}
            <select value={username} onChange={(e) => setUsername(e.target.value)}>
              <option value="demo-parent">{t("auth.parent_dashboard")}</option>
              <option value="demo-child">{t("auth.child_dashboard")}</option>
              <option value="demo-clinician">{t("auth.clinician_dashboard")}</option>
              <option value="demo-admin">{t("auth.admin_dashboard")}</option>
              <option value="demo-other-parent">{t("auth.other_parent")}</option>
            </select>
          </label>
          <label>
            {t("auth.password")}
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              minLength={8}
              required
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="wide" disabled={busy}>
            {busy ? t("auth.signing_in") : t("auth.sign_in_button")}
            <ArrowRight size={18} />
          </button>
        </form>
        <div className="notice">
          <ShieldCheck size={20} />
          <p>{t("auth.demo_notice")}</p>
        </div>
        <small>{t("auth.camera_optional")}</small>
      </section>
    </main>
  );
}

export default function App() {
  const { t, i18n } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const {
    user,
    profiles,
    selectedProfileId,
    analytics,
    gameSessions,
    notifications,
    unreadCount,
    isLoading,
    error,
    message,
    setUser,
    setProfiles,
    setSelectedProfile,
    setAnalytics,
    setGameSessions,
    setNotifications,
    setUnreadCount,
    setLoading,
    setError,
    setMessage,
    clearAuth,
  } = useAppStore();

  const [page, setPage] = useState<Page>("dashboard");
  const [selected, setSelected] = useState("");
  const [localAnalytics, setLocalAnalytics] = useState<Analytics | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [localError, setLocalError] = useState("");
  const [localMessage, setLocalMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [calibration, setCalibration] = useState<Calibration>(defaultCalibration);
  const [difficulty, setDifficulty] = useState(1);
  const [activeGame, setActiveGame] = useState<{
    id: GameId;
    session: string;
    calibration: Calibration;
    difficulty: number;
  } | null>(null);
  const [newProfile, setNewProfile] = useState(false);
  const [nickname, setNickname] = useState("Luna Owl");
  const [eraseId, setEraseId] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const refresh = useCallback(async (account: User, profileId?: string) => {
    if (account.role === "admin") {
      const ov = await api<Overview>("/admin/overview");
      setOverview(ov);
      return;
    }
    const items = await api<Profile[]>("/profiles");
    setProfiles(items);
    const id = items.some((p) => p.id === profileId) ? profileId! : items[0]?.id || "";
    setSelected(id);
    setSelectedProfile(id);
    const an = id ? await api<Analytics>(`/profiles/${id}/analytics`) : null;
    setAnalytics(an);
    setLocalAnalytics(an);
    if (account.role === "parent") {
      const sub = await api<Subscription>("/subscription");
      setSubscription(sub);
    }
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
    setLocalError("");
    setLocalMessage("");
    try {
      await action();
    } catch (e) {
      setLocalError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const profile = profiles.find((p) => p.id === selected);
  const canPlay = user?.role === "parent" || user?.role === "child";

  const navigate = (target: Page) => {
    setPage(target);
    setLocalMessage("");
    setLocalError("");
  };

  const start = (id: GameId) =>
    void run(async () => {
      const result = await api<{ id: string }>(`/profiles/${selected}/sessions`, "POST", { game_id: id, difficulty });
      setActiveGame({
        id,
        session: result.id,
        calibration: { ...calibration },
        difficulty,
      });
    });

  if (isLoading)
    return (
      <main className="loading">
        <Brand />
        <p>{t("common.loading")}</p>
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
    <label className="profile-select">
      <span>{t("profiles.viewing_explorer")}</span>
      <select value={selected} onChange={(e) => void run(() => refresh(user, e.target.value))}>
        {profiles.map((p) => (
          <option key={p.id} value={p.id}>
            {avatars[p.avatar]} {p.nickname}
          </option>
        ))}
      </select>
    </label>
  );

  const sidebarNavigation = (
    <>
      <nav aria-label={t("common.main_navigation")}>
        {(
          [
            { id: "dashboard", label: t("navigation.overview"), icon: LayoutDashboard },
            { id: "games", label: t("navigation.game_library"), icon: Gamepad2 },
            { id: "exercises", label: t("navigation.vision_lab"), icon: Eye },
            { id: "assessments", label: t("navigation.assessment_center"), icon: Microscope },
            { id: "calibration", label: t("navigation.calibration_center"), icon: Cog },
            { id: "ai-engine", label: t("navigation.ai_engine"), icon: Brain },
            { id: "adaptive", label: t("navigation.adaptive_engine"), icon: BarChart3 },
            {
              id: "profiles",
              label: user.role === "clinician" ? t("navigation.assigned_profiles") : t("navigation.family_profiles"),
              icon: Users,
            },
            { id: "settings", label: t("navigation.display_controls"), icon: Settings2 },
            { id: "subscription", label: t("navigation.demo_plans"), icon: CreditCard },
            { id: "research", label: t("navigation.research_center"), icon: BookOpen },
            { id: "business", label: t("navigation.business_center"), icon: Briefcase },
            { id: "privacy", label: t("navigation.privacy_about"), icon: CircleHelp },
          ] as const
        )
          .filter((i) =>
            user.role === "admin"
              ? ["dashboard", "privacy", "research", "business"].includes(i.id)
              : user.role === "clinician"
              ? ["dashboard", "profiles", "assessments", "calibration", "adaptive", "research", "privacy"].includes(i.id)
              : user.role === "child"
              ? ["dashboard", "games", "exercises", "settings", "privacy"].includes(i.id)
              : i.id !== "subscription" || user.role === "parent",
          )
          .map((i) => (
            <button
              key={i.id}
              disabled={!!activeGame}
              className={cn(
                "nav-item",
                page === i.id && "active",
                sidebarCollapsed && "icon-only"
              )}
              onClick={() => navigate(i.id)}
              title={sidebarCollapsed ? i.label : undefined}
            >
              <i.icon size={20} />
              {!sidebarCollapsed && <span>{i.label}</span>}
              {page === i.id && <span className="nav-dot" />}
            </button>
          ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-tip">
          <Sparkles size={22} />
          <strong>{t("common.little_moments")}</strong>
          <p>{t("common.explore_pace")}<br />{t("common.break_okay")}</p>
        </div>
        <Button
          variant="ghost"
          className="nav-item"
          disabled={!!activeGame || busy}
          onClick={() =>
            void run(async () => {
              await api("/auth/logout", "POST");
              clearAuth();
              setCalibration(defaultCalibration);
            })
          }
        >
          <LogOut size={20} />
          {!sidebarCollapsed && <span>{t("common.sign_out")}</span>}
        </Button>
        {!sidebarCollapsed && (
          <Button variant="ghost" size="sm" onClick={toggleTheme} className="w-full justify-start">
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            <span>{theme === "dark" ? t("common.light_mode") : t("common.dark_mode")}</span>
          </Button>
        )}
      </div>
    </>
  );

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">{t("common.skip_content")}</a>
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)}>
        <SidebarHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-lg">A</span>
              </div>
              {!sidebarCollapsed && (
                <span className="font-semibold text-gray-900 dark:text-white">AmblyPlay</span>
              )}
            </div>
            <Button variant="ghost" size="sm" onClick={() => setSidebarCollapsed(!sidebarCollapsed)} aria-label={sidebarCollapsed ? "Expand" : "Collapse"}>
              {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
            </Button>
          </div>
        </SidebarHeader>
        <SidebarContent>{sidebarNavigation}</SidebarContent>
        <SidebarFooter>
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2 p-2">
              <Globe size={18} />
              <select
                value={i18n.language}
                onChange={(e) => i18n.changeLanguage(e.target.value)}
                className="flex-1 bg-transparent border-none text-sm text-gray-700 dark:text-gray-300 focus:outline-none"
              >
                <option value="en">🇺🇸 English</option>
                <option value="fr">🇫🇷 Français</option>
                <option value="ar">🇸🇦 العربية</option>
                <option value="tr">🇹🇷 Türkçe</option>
              </select>
            </div>
          )}
        </SidebarFooter>
      </Sidebar>

      <div className={cn("lg:pl-64 flex flex-col min-h-screen", sidebarCollapsed && "lg:pl-16")}>
        <Header
          showMobileMenuButton
          onMobileMenuClick={() => setSidebarOpen(true)}
          user={user ? { name: user.username, role: user.role } : null}
          onProfileClick={() => navigate("profiles")}
          onSettingsClick={() => navigate("settings")}
          onLogoutClick={() =>
            void run(async () => {
              await api("/auth/logout", "POST");
              clearAuth();
              setCalibration(defaultCalibration);
            })
          }
          notifications={unreadCount}
          onNotificationsClick={() => navigate("notifications")}
        >
          <div className="breadcrumb">
            <Home size={16} />
            <span>/</span>
            <span>{roleNames[user.role]}</span>
          </div>
        </Header>

        <main id="main" className="flex-1 p-4 lg:p-6" tabIndex={-1}>
          {localError && <div className="error banner" role="alert">{localError}</div>}
          {localMessage && <div className="success banner" role="status">{localMessage}</div>}

          {activeGame ? (
            <Suspense fallback={<p className="text-center py-12">{t("common.loading_play_space")}</p>}>
              <GamePlayerLazy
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
                  <PageLayout
                    title={t("navigation.admin_dashboard")}
                    subtitle={t("admin.system_overview")}
                    actions={<Button onClick={() => void run(() => refresh(user))}><ArrowRight size={16} /> Refresh</Button>}
                  >
                    <Grid columns={4} gap="md">
                      <Card>
                        <CardContent className="flex items-center gap-4">
                          <div className="icon-box mint"><Users size={24} /></div>
                          <div>
                            <p className="text-sm text-gray-500 dark:text-gray-400">{t("admin.total_users")}</p>
                            <p className="text-2xl font-bold">{overview?.accounts || 0}</p>
                          </div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="flex items-center gap-4">
                          <div className="icon-box peach"><Activity size={24} /></div>
                          <div>
                            <p className="text-sm text-gray-500 dark:text-gray-400">{t("admin.active_sessions")}</p>
                            <p className="text-2xl font-bold">{overview?.active_sessions || 0}</p>
                          </div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="flex items-center gap-4">
                          <div className="icon-box lavender"><FlaskConical size={24} /></div>
                          <div>
                            <p className="text-sm text-gray-500 dark:text-gray-400">{t("admin.total_families")}</p>
                            <p className="text-2xl font-bold">{overview?.system_health?.total_families || 0}</p>
                          </div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="flex items-center gap-4">
                          <div className="icon-box yellow"><BarChart3 size={24} /></div>
                          <div>
                            <p className="text-sm text-gray-500 dark:text-gray-400">{t("admin.database_status")}</p>
                            <p className="text-2xl font-bold capitalize">{overview?.system_health?.database || "unknown"}</p>
                          </div>
                        </CardContent>
                      </Card>
                    </Grid>
                    <Section title={t("admin.audit_logs")} className="mt-6">
                      <div className="table-wrap">
                        <table>
                          <thead>
                            <tr>
                              <th>{t("common.action")}</th>
                              <th>{t("common.time")}</th>
                              <th>{t("admin.actor")}</th>
                              <th>{t("admin.risk_level")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {overview?.events.slice(0, 20).map((e, i) => (
                              <tr key={i}>
                                <td>{e.action.replaceAll("_", " ")}</td>
                                <td>{new Date(e.created_at).toLocaleString()}</td>
                                <td>{e.actor_id?.slice(0, 8) || "system"}</td>
                                <td><Badge variant="default">{e.risk_level || "low"}</Badge></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </Section>
                  </>
                </>
              )}
              {page === "dashboard" && user.role !== "admin" && (
                <>
                  <PageLayout
                    title={user.role === "child" ? t("child_dashboard.ready_for_adventure") : t("parent_dashboard.hello_explorer")}
                    subtitle={user.role === "child" ? t("child_dashboard.little_adventure") : t("parent_dashboard.happy_place")}
                  >
                    <Section action={selector}>
                      <Grid columns={4} gap="md">
                        <Card>
                          <CardContent className="flex items-center gap-4">
                            <div className="icon-box mint"><Timer size={24} /></div>
                            <div>
                              <p className="text-sm text-gray-500 dark:text-gray-400">{t("analytics.time_played")}</p>
                              <p className="text-2xl font-bold">{localAnalytics?.minutes || 0} min</p>
                            </div>
                          </CardContent>
                        </Card>
                        <Card>
                          <CardContent className="flex items-center gap-4">
                            <div className="icon-box peach"><Gamepad2 size={24} /></div>
                            <div>
                              <p className="text-sm text-gray-500 dark:text-gray-400">{t("analytics.rounds_completed")}</p>
                              <p className="text-2xl font-bold">{localAnalytics?.sessions || 0}</p>
                            </div>
                          </CardContent>
                        </Card>
                        <Card>
                          <CardContent className="flex items-center gap-4">
                            <div className="icon-box lavender"><Target size={24} /></div>
                            <div>
                              <p className="text-sm text-gray-500 dark:text-gray-400">{t("analytics.accuracy")}</p>
                              <p className="text-2xl font-bold">{localAnalytics?.accuracy || 0}%</p>
                            </div>
                          </CardContent>
                        </Card>
                        <Card>
                          <CardContent className="flex items-center gap-4">
                            <div className="icon-box yellow"><Flame size={24} /></div>
                            <div>
                              <p className="text-sm text-gray-500 dark:text-gray-400">{t("analytics.streak")}</p>
                              <p className="text-2xl font-bold">{localAnalytics?.streak || 0} days</p>
                            </div>
                          </CardContent>
                        </Card>
                      </Grid>

                      <Grid columns={2} gap="md" className="mt-6">
                        <Card>
                          <CardHeader>
                            <CardTitle>{t("analytics.weekly_progress")}</CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div className="chart" aria-label={t("analytics.completed_rounds_per_day")}>
                              {localAnalytics?.daily.map((d) => (
                                <div className="chart-column" key={d.date}>
                                  <span>{d.sessions}</span>
                                  <div className="chart-track">
                                    <div
                                      className="chart-bar"
                                      style={{
                                        height: `${d.sessions ? Math.max(8, (d.sessions / Math.max(1, ...(localAnalytics?.daily.map((x) => x.sessions) || [1]))) * 100) : 2}%`,
                                      }}
                                    />
                                  </div>
                                  <small>{new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" })}</small>
                                </div>
                              ))}
                            </div>
                            {!localAnalytics?.sessions && <p className="chart-note">{t("analytics.first_round_starts")}</p>}
                          </CardContent>
                        </Card>
                        <Card>
                          <CardHeader>
                            <CardTitle>{t("adaptive.pace_that_fits")}</CardTitle>
                          </CardHeader>
                          <CardContent className="insight-panel">
                            <div className="icon-box lavender"><Sparkles size={24} /></div>
                            <span className="eyebrow">{t("adaptive.room_to_find")}</span>
                            <h2>{t("adaptive.your_rhythm")}</h2>
                            <p>{localAnalytics?.recommendation?.reason || t("adaptive.start_gentle")}</p>
                            <div className="level-row">
                              <span>{t("adaptive.suggested_game_level")}</span>
                              <strong>{localAnalytics?.recommendation?.level || 1} <small>/ 10</small></strong>
                            </div>
                            {canPlay && (
                              <Button
                                onClick={() => {
                                  setDifficulty(localAnalytics?.recommendation?.level || 1);
                                  navigate("games");
                                }}
                              >
                                {t("adaptive.use_this_pace")} <ArrowRight size={17} />
                              </Button>
                            )}
                            <small>{t("adaptive.not_health_assessment")}</small>
                          </CardContent>
                        </Card>
                      </Grid>

                      <Section title={t("analytics.achievements")} action={<Button variant="ghost" size="sm" onClick={() => navigate("analytics")}>View All</Button>}>
                        <div className="flex gap-4 overflow-x-auto pb-4">
                          {localAnalytics?.achievements_earned ? (
                            Array.from({ length: Math.min(5, localAnalytics.achievements_earned) }, (_, i) => (
                              <Card variant="outlined" className="w-32 flex-shrink-0">
                                <CardContent className="text-center py-4">
                                  <Trophy className="h-8 w-8 mx-auto text-yellow-500" />
                                  <p className="text-xs font-medium mt-1">Achievement {i + 1}</p>
                                </CardContent>
                              </Card>
                            ))
                          ) : (
                            <p className="text-gray-500 dark:text-gray-400 text-center py-8 w-full">{t("analytics.no_achievements_yet")}</p>
                          )}
                        </div>
                      </Section>

                      <Section title={t("games.game_library")} action={<Button onClick={() => navigate("games")}>{t("common.view_all")} <ArrowRight size={16} /></Button>}>
                        <Grid columns={3} gap="md">
                          {games.slice(0, 3).map((g, i) => (
                            <Card key={g.id} hover onClick={() => navigate("games")}>
                              <CardContent className="flex flex-col items-center text-center p-6">
                                <div className={`game-art ${g.color} w-16 h-16 mb-4 flex items-center justify-center rounded-xl`}>
                                  <span className="game-symbol text-3xl">{g.icon}</span>
                                </div>
                                <span className="eyebrow">{g.tag}</span>
                                <CardTitle className="text-center">{g.name}</CardTitle>
                                <p className="text-sm text-gray-500 dark:text-gray-400 text-center mt-1">{g.description}</p>
                              </CardContent>
                            </Card>
                          ))}
                        </Grid>
                      </Section>

                      <Section title={t("analytics.play_journal")}>
                        <div className="table-wrap">
                          <table>
                            <thead>
                              <tr>
                                <th>{t("analytics.adventure")}</th>
                                <th>{t("common.time")}</th>
                                <th>{t("analytics.level")}</th>
                                <th>{t("analytics.points")}</th>
                                <th>{t("analytics.status")}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {localAnalytics?.history.slice(0, 10).map((r) => (
                                <tr key={r.id}>
                                  <td>{r.game || r.exercise || r.assessment || "Unknown"}</td>
                                  <td>{new Date(r.created_at).toLocaleString()}</td>
                                  <td>Level {r.difficulty}</td>
                                  <td>{r.score}</td>
                                  <td><Badge variant={r.status === "completed" ? "success" : "default"}>{r.status}</Badge></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </Section>
                    </>
                  )}
                  {page === "games" && (
                    <>
                      <PageLayout title={t("games.pick_adventure")} subtitle={t("games.world_of_play")} action={selector}>
                        <div className="notice mb-6">
                          <Glasses size={24} />
                          <p>{t("games.anaglyph_notice")}</p>
                          <Button variant="ghost" size="sm" onClick={() => navigate("settings")}>{t("games.display_settings")} <ArrowRight size={16} /></Button>
                        </div>
                        <div className="game-options mb-6">
                          <label>
                            {t("games.select_difficulty")}
                            <select value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))}>
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                                <option key={n} value={n}>{t("games.level")} {n} {n === 1 ? ` · ${t("games.gentle")}` : n === 10 ? ` · ${t("games.master")}` : ""}</option>
                              ))}
                            </select>
                          </label>
                          <span className="muted">{t("games.seconds_round")} · {t("games.pause_anytime")} · {t("games.no_sound_required")}</span>
                        </div>
                        {!profile?.consent && (
                          <div className="notice mb-6">
                            <ShieldCheck size={22} />
                            <p>{t("games.consent_required")}</p>
                            {user.role === "parent" && <Button onClick={() => navigate("profiles")}>{t("games.manage_consent")}</Button>}
                          </div>
                        )}
                        <Grid columns={3} gap="md">
                          {games.map((g, i) => (
                            <Card key={g.id} hover className="h-full flex flex-col">
                              <CardContent className="flex flex-col flex-1">
                                <div className={`game-art ${g.color} w-full aspect-square mb-4 flex items-center justify-center rounded-xl`}>
                                  <span className="game-symbol text-4xl">{g.icon}</span>
                                </div>
                                <span className="eyebrow">{g.tag}</span>
                                <CardTitle>{g.name}</CardTitle>
                                <p className="text-sm text-gray-500 dark:text-gray-400 flex-1 mt-1">{g.description}</p>
                                <Button
                                  className="mt-4 w-full"
                                  disabled={!canPlay || !profile?.consent || busy}
                                  onClick={() => start(g.id as GameId)}
                                >
                                  {canPlay && profile?.consent ? t("games.explore_game") : t("games.play_access_required")}
                                  <ArrowRight size={18} />
                                </Button>
                              </CardContent>
                            </Card>
                          ))}
                        </Grid>
                      </>
                    )}
                    {page === "exercises" && (
                      <>
                        <PageLayout title={t("exercises.vision_lab")} subtitle={t("exercises.six_exercises")} action={selector}>
                          <Grid columns={3} gap="md">
                            {[
                              { id: "fusion-trainer", name: t("exercises.fusion_trainer"), type: t("exercises.binocular_fusion"), icon: "🔗", color: "mint" },
                              { id: "stereo-depth", name: t("exercises.stereo_depth"), type: t("exercises.stereoacuity"), icon: "👁️", color: "lavender" },
                              { id: "suppression-scope", name: t("exercises.suppression_scope"), type: t("exercises.suppression_mapping"), icon: "🎯", color: "peach" },
                              { id: "contrast-balancer", name: t("exercises.contrast_balancer"), type: t("exercises.contrast_sensitivity"), icon: "🌈", color: "coral" },
                              { id: "vergence-voyager", name: t("exercises.vergence_voyager"), type: t("exercises.vergence"), icon: "↔️", color: "amber" },
                              { id: "accommodation-explorer", name: t("exercises.accommodation_explorer"), type: t("exercises.accommodation"), icon: "🔍", color: "emerald" },
                            ].map((ex) => (
                              <Card key={ex.id} hover>
                                <CardContent className="flex flex-col h-full">
                                  <div className={`game-art ${ex.color} w-16 h-16 mb-4 flex items-center justify-center rounded-xl`}>
                                    <span className="text-3xl">{ex.icon}</span>
                                  </div>
                                  <CardTitle>{ex.name}</CardTitle>
                                  <p className="text-sm text-gray-500 dark:text-gray-400 flex-1">{ex.type}</p>
                                  <Button className="mt-4 w-full" disabled={!canPlay || !profile?.consent}>
                                    {t("exercises.start_exercise")}
                                  </Button>
                                </CardContent>
                              </Card>
                            ))}
                          </Grid>
                        </>
                      )}
                      {page === "assessments" && (
                        <>
                          <PageLayout title={t("assessments.assessment_center")} subtitle={t("assessments.experimental_measurements")} action={selector}>
                            <div className="notice mb-6">
                              <ShieldCheck size={24} />
                              <p>{t("assessments.not_diagnostic")}</p>
                            </div>
                            <Grid columns={3} gap="md">
                              {[
                                { id: "visual-acuity-etdrs", name: t("assessments.visual_acuity"), type: t("assessments.requires_clinician"), icon: "📏", color: "mint", clinician: true },
                                { id: "contrast-sensitivity-pelli", name: t("assessments.contrast_sensitivity"), type: t("assessments.requires_clinician"), icon: "🌓", color: "lavender", clinician: true },
                                { id: "stereoacuity-randot", name: t("assessments.stereoacuity"), type: t("assessments.requires_clinician"), icon: "🔴🔵", color: "peach", clinician: true },
                                { id: "suppression-worth4", name: t("assessments.suppression_mapping"), type: t("assessments.requires_clinician"), icon: "⚫⚪", color: "coral", clinician: true },
                                { id: "fixation-bcea", name: t("assessments.fixation_stability"), type: t("assessments.requires_clinician"), icon: "🎯", color: "amber", clinician: true },
                                { id: "reading-mnread", name: t("assessments.reading_speed"), type: t("assessments.requires_clinician"), icon: "📖", color: "emerald", clinician: true },
                              ].map((as) => (
                                <Card key={as.id} hover>
                                  <CardContent className="flex flex-col h-full">
                                    <div className={`game-art ${as.color} w-16 h-16 mb-4 flex items-center justify-center rounded-xl`}>
                                      <span className="text-3xl">{as.icon}</span>
                                    </div>
                                    <CardTitle>{as.name}</CardTitle>
                                    <Badge variant="outline" className="mb-2">{as.type}</Badge>
                                    <p className="text-sm text-gray-500 dark:text-gray-400 flex-1">{t("assessments.experimental_only")}</p>
                                    <Button className="mt-4 w-full" disabled={user.role !== "clinician"}>
                                      {t("assessments.start_assessment")}
                                    </Button>
                                  </CardContent>
                                </Card>
                              ))}
                            </Grid>
                          </>
                        )}
                        {page === "calibration" && (
                          <>
                            <PageLayout title={t("calibration.calibration_center")} subtitle={t("calibration.explore_controls")} action={selector}>
                              <Tabs defaultTab="screen" onChange={(tab) => {}}>
                                <TabsList aria-label="Calibration tabs">
                                  <TabTrigger value="screen">{t("calibration.screen_dimensions")}</TabTrigger>
                                  <TabTrigger value="distance">{t("calibration.viewing_distance")}</TabTrigger>
                                  <TabTrigger value="color">{t("calibration.color_channels")}</TabTrigger>
                                  <TabTrigger value="anaglyph">{t("calibration.anaglyph_mode")}</TabTrigger>
                                  <TabTrigger value="validation">{t("calibration.validation")}</TabTrigger>
                                </TabsList>
                                <TabPanel value="screen">
                                  <Section title={t("calibration.screen_dimensions")}>
                                    <Grid columns={4} gap="md">
                                      <Input label={t("calibration.width_mm")} type="number" value={calibration.screen_width_mm || ""} onChange={(e) => setCalibration({ ...calibration, screen_width_mm: Number(e.target.value) })} placeholder="340" />
                                      <Input label={t("calibration.height_mm")} type="number" value={calibration.screen_height_mm || ""} onChange={(e) => setCalibration({ ...calibration, screen_height_mm: Number(e.target.value) })} placeholder="190" />
                                      <Input label={t("calibration.diagonal_inch")} type="number" step="0.1" value={calibration.screen_diagonal_inch || ""} onChange={(e) => setCalibration({ ...calibration, screen_diagonal_inch: Number(e.target.value) })} placeholder="15.6" />
                                      <Input label={t("calibration.ppi")} type="number" value={calibration.ppi || ""} onChange={(e) => setCalibration({ ...calibration, ppi: Number(e.target.value) })} placeholder="141" />
                                    </Grid>
                                    <Button variant="secondary" onClick={() => { /* auto detect */ }}>{t("calibration.auto_detect")}</Button>
                                  </Section>
                                </TabPanel>
                                <TabPanel value="distance">
                                  <Section title={t("calibration.viewing_distance")}>
                                    <Input label={t("calibration.distance_cm")} type="number" value={calibration.viewing_distance_cm || ""} onChange={(e) => setCalibration({ ...calibration, viewing_distance_cm: Number(e.target.value) })} placeholder="60" />
                                    <Button variant="secondary" onClick={() => { /* measure with camera */ }}>{t("calibration.measure_distance")}</Button>
                                  </Section>
                                </TabPanel>
                                <TabPanel value="color">
                                  <Section title={t("calibration.color_channels")}>
                                    <Grid columns={4} gap="md">
                                      <label>
                                        {t("calibration.red_gain")} · {Math.round((calibration.red_gain || 1) * 100)}%
                                        <input type="range" min="0.2" max="2" step="0.05" value={calibration.red_gain || 1} onChange={(e) => setCalibration({ ...calibration, red_gain: Number(e.target.value) })} />
                                      </label>
                                      <label>
                                        {t("calibration.green_gain")} · {Math.round((calibration.green_gain || 1) * 100)}%
                                        <input type="range" min="0.2" max="2" step="0.05" value={calibration.green_gain || 1} onChange={(e) => setCalibration({ ...calibration, green_gain: Number(e.target.value) })} />
                                      </label>
                                      <label>
                                        {t("calibration.blue_gain")} · {Math.round((calibration.blue_gain || 1) * 100)}%
                                        <input type="range" min="0.2" max="2" step="0.05" value={calibration.blue_gain || 1} onChange={(e) => setCalibration({ ...calibration, blue_gain: Number(e.target.value) })} />
                                      </label>
                                      <label>
                                        {t("calibration.cyan_gain")} · {Math.round((calibration.cyan_gain || 1) * 100)}%
                                        <input type="range" min="0.2" max="2" step="0.05" value={calibration.cyan_gain || 1} onChange={(e) => setCalibration({ ...calibration, cyan_gain: Number(e.target.value) })} />
                                      </label>
                                    </Grid>
                                    <label>
                                      {t("calibration.gamma")} · {calibration.gamma?.toFixed(1) || "2.2"}
                                      <input type="range" min="1" max="3" step="0.1" value={calibration.gamma || 2.2} onChange={(e) => setCalibration({ ...calibration, gamma: Number(e.target.value) })} />
                                    </label>
                                    <label className="check-label">
                                      <input type="checkbox" checked={calibration.swap_channels} onChange={(e) => setCalibration({ ...calibration, swap_channels: e.target.checked })} />
                                      {t("calibration.swap_channels")}
                                    </label>
                                    <Button variant="secondary" onClick={() => setCalibration(defaultCalibration)}>{t("calibration.reset_defaults")}</Button>
                                  </Section>
                                </TabPanel>
                                <TabPanel value="anaglyph">
                                  <Section title={t("calibration.anaglyph_mode")}>
                                    <Select
                                      label={t("calibration.anaglyph_mode")}
                                      value={calibration.anaglyph_mode || "red-cyan"}
                                      onChange={(e) => setCalibration({ ...calibration, anaglyph_mode: e.target.value })}
                                      options={[
                                        { value: "red-cyan", label: t("calibration.red_cyan") },
                                        { value: "red-green", label: t("calibration.red_green") },
                                        { value: "blue-yellow", label: t("calibration.blue_yellow") },
                                      ]}
                                    />
                                  </Section>
                                </TabPanel>
                                <TabPanel value="validation">
                                  <Section title={t("calibration.validation")}>
                                    <Button onClick={async () => { /* validate */ }}>{t("calibration.run_validation")}</Button>
                                    <p className="mt-4">{t("calibration.validation_score")}: {calibration.validation_score ? Math.round(calibration.validation_score * 100) + "%" : t("calibration.not_validated")}</p>
                                  </Section>
                                </TabPanel>
                              </Tabs>
                            </>
                          )}
                          {page === "ai-engine" && (
                            <>
                              <PageLayout title={t("ai_engine.ai_engine")} subtitle={t("ai_engine.computer_vision")} action={selector}>
                                <Tabs defaultTab="hand" onChange={(tab) => {}}>
                                  <TabsList aria-label="AI Engine tabs">
                                    <TabTrigger value="hand">{t("ai_engine.hand_tracking")}</TabTrigger>
                                    <TabTrigger value="gesture">{t("ai_engine.gesture_recognition")}</TabTrigger>
                                    <TabTrigger value="gaze">{t("ai_engine.gaze_estimation")}</TabTrigger>
                                    <TabTrigger value="head">{t("ai_engine.head_position")}</TabTrigger>
                                  </TabsList>
                                  <TabPanel value="hand">
                                    <Section title={t("ai_engine.hand_tracking")}>
                                      <p className="mb-4">{t("ai_engine.local_processing")}</p>
                                      <Button onClick={() => { /* start hand tracking */ }}>{t("ai_engine.enable_camera")}</Button>
                                    </Section>
                                  </TabPanel>
                                  <TabPanel value="gesture">
                                    <Section title={t("ai_engine.gesture_recognition")}>
                                      <Grid columns={3} gap="md">
                                        {[
                                          { name: t("ai_engine.pointing"), icon: "👆" },
                                          { name: t("ai_engine.pinch"), icon: "🤏" },
                                          { name: t("ai_engine.swipe"), icon: "👋" },
                                          { name: t("ai_engine.grab"), icon: "✊" },
                                          { name: t("ai_engine.rotate"), icon: "🔄" },
                                        ].map((g) => (
                                          <Card key={g.name} className="text-center">
                                            <CardContent className="py-4">
                                              <span className="text-3xl">{g.icon}</span>
                                              <p className="mt-2 font-medium">{g.name}</p>
                                            </CardContent>
                                          </Card>
                                        ))}
                                      </Grid>
                                    </Section>
                                  </TabPanel>
                                  <TabPanel value="gaze">
                                    <Section title={t("ai_engine.gaze_estimation")}>
                                      <p className="mb-4">{t("ai_engine.experimental_feature")}</p>
                                      <Button variant="secondary" onClick={() => { /* start gaze */ }}>{t("ai_engine.enable_camera")}</Button>
                                    </Section>
                                  </TabPanel>
                                  <TabPanel value="head">
                                    <Section title={t("ai_engine.head_position")}>
                                      <p className="mb-4">{t("ai_engine.face_mesh_tracking")}</p>
                                      <Button variant="secondary" onClick={() => { /* start head pose */ }}>{t("ai_engine.enable_camera")}</Button>
                                    </Section>
                                  </TabPanel>
                                </Tabs>
                              </>
                            )}
                            {page === "adaptive" && (
                              <>
                                <PageLayout title={t("adaptive.adaptive_engine")} subtitle={t("adaptive.explainable_ai")} action={selector}>
                                  <Section title={t("adaptive.difficulty_recommendation")}>
                                    <Grid columns={4} gap="md">
                                      <Card>
                                        <CardContent className="text-center">
                                          <p className="text-sm text-gray-500 dark:text-gray-400">{t("adaptive.current_level")}</p>
                                          <p className="text-4xl font-bold">{difficulty}</p>
                                        </CardContent>
                                      </Card>
                                      <Card>
                                        <CardContent className="text-center">
                                          <p className="text-sm text-gray-500 dark:text-gray-400">{t("adaptive.recommended_level")}</p>
                                          <p className="text-4xl font-bold text-primary-600">{localAnalytics?.recommendation?.level || difficulty}</p>
                                        </CardContent>
                                      </Card>
                                      <Card>
                                        <CardContent className="text-center">
                                          <p className="text-sm text-gray-500 dark:text-gray-400">{t("adaptive.confidence")}</p>
                                          <p className="text-4xl font-bold">{Math.round((localAnalytics?.recommendation?.confidence || 0.5) * 100)}%</p>
                                        </CardContent>
                                      </Card>
                                      <Card>
                                        <CardContent className="text-center">
                                          <p className="text-sm text-gray-500 dark:text-gray-400">{t("adaptive.sample_size")}</p>
                                          <p className="text-4xl font-bold">{localAnalytics?.recommendation?.sample_size || 0}</p>
                                        </CardContent>
                                      </Card>
                                    </Grid>
                                    <div className="mt-6 p-4 bg-primary-50 dark:bg-primary-900/20 rounded-lg">
                                      <p className="font-medium">{t("adaptive.reason")}</p>
                                      <p className="mt-2">{localAnalytics?.recommendation?.reason || "—"}</p>
                                    </div>
                                  </Section>
                                  <Section title={t("adaptive.contributing_factors")}>
                                    <Grid columns={4} gap="md">
                                      {Object.entries(localAnalytics?.recommendation?.features || {}).map(([key, value]) => (
                                        <Card key={key}>
                                          <CardContent className="text-center">
                                            <p className="text-sm text-gray-500 dark:text-gray-400">{key.replace(/_/g, " ")}</p>
                                            <Progress value={Math.round((value + 1) * 50)} max={100} size="lg" variant={value > 0 ? "success" : value < 0 ? "danger" : "default"} showLabel />
                                            <p className="text-xs mt-1">{value > 0 ? "+" : ""}{value.toFixed(2)}</p>
                                          </CardContent>
                                        </Card>
                                      ))}
                                    </Grid>
                                  </Section>
                                  <Section title={t("adaptive.shap_values")}>
                                    <Grid columns={4} gap="md">
                                      {Object.entries(localAnalytics?.recommendation?.shap_values || {}).map(([key, value]) => (
                                        <Card key={key}>
                                          <CardContent className="text-center">
                                            <p className="text-sm text-gray-500 dark:text-gray-400">{key.replace(/_/g, " ")}</p>
                                            <p className="text-2xl font-bold text-primary-600">{value.toFixed(3)}</p>
                                          </CardContent>
                                        </Card>
                                      ))}
                                    </Grid>
                                  </Section>
                                </>
                              )}
                              {page === "profiles" && (
                                <>
                                  <PageLayout title={t("profiles.family_profiles")} subtitle={t("profiles.meet_play_team")} actions={<Button disabled={busy || profiles.length >= 10} onClick={() => setNewProfile(true)}><Plus size={18} /> {t("profiles.add_profile")}</Button>}>
                                    <Grid columns={3} gap="md">
                                      {profiles.map((p) => (
                                        <Card key={p.id} hover>
                                          <CardContent className="flex flex-col h-full">
                                            <div className="text-5xl mb-4 text-center">{avatars[p.avatar]}</div>
                                            <CardTitle className="text-center">{p.nickname}</CardTitle>
                                            <Badge variant="outline" className="mx-auto mb-2">{t("profiles.synthetic_profile")}</p>
                                            <div className="flex items-center justify-center gap-2 mb-4">
                                              <ShieldCheck size={17} />
                                              <span className={cn("text-sm", p.consent ? "text-green-600" : "text-gray-500")}>
                                                {p.consent ? t("profiles.consent_enabled") : t("profiles.consent_disabled")}
                                              </span>
                                            </div>
                                            <Button className="w-full" onClick={() => void run(() => refresh(user, p.id))}>
                                              {t("profiles.view_progress")} <ArrowRight size={17} />
                                            </Button>
                                            {user.role === "parent" && (
                                              <>
                                                <Button variant="ghost" className="w-full mt-2" disabled={busy} onClick={() => void run(async () => { await api(`/profiles/${p.id}/consent`, "POST", { granted: !p.consent, scope: "gameplay" }); await refresh(user, selected); setLocalMessage(p.consent ? t("profiles.consent_revoked") : t("profiles.consent_enabled_msg")); })}>{p.consent ? t("profiles.revoke_consent") : t("profiles.enable_consent")}</Button>
                                                <Button variant="danger" className="w-full mt-2" onClick={() => setEraseId(p.id)}>{t("profiles.erase_profile")}</Button>
                                              </>
                                            )}
                                          </CardContent>
                                        </Card>
                                      ))}
                                    </Grid>
                                  </>
                                )}
                                {page === "settings" && (
                                  <>
                                    <PageLayout title={t("navigation.display_controls")} subtitle={t("settings.make_comfortable")} action={selector}>
                                      <Tabs defaultTab="display" onChange={(tab) => {}}>
                                        <TabsList aria-label="Settings tabs">
                                          <TabTrigger value="display">{t("calibration.color_channels")}</TabTrigger>
                                          <TabTrigger value="controls">{t("settings.more_ways_to_play")}</TabTrigger>
                                          <TabTrigger value="accessibility">{t("profiles.accessibility")}</TabTrigger>
                                        </TabsList>
                                        <TabPanel value="display">
                                          <Section title={t("calibration.color_channels")}>
                                            <div className="calibration-preview" aria-label={t("calibration.preview")}>
                                              <span style={{ color: `rgba(255,45,55,${calibration.red_gain || 1})` }}>✦</span>
                                              <span style={{ color: `rgba(0,220,255,${calibration.cyan_gain || 1})` }}>◒</span>
                                              <span className="neutral-cue">+</span>
                                            </div>
                                            <p className="mb-4">{t("calibration.screens_vary")}</p>
                                            <label>
                                              {t("calibration.red_gain")} · {Math.round((calibration.red_gain || 1) * 100)}%
                                              <input type="range" min="0.2" max="1" step="0.05" value={calibration.red_gain || 1} onChange={(e) => setCalibration({ ...calibration, red_gain: Number(e.target.value) })} />
                                            </label>
                                            <label>
                                              {t("calibration.cyan_gain")} · {Math.round((calibration.cyan_gain || 1) * 100)}%
                                              <input type="range" min="0.2" max="1" step="0.05" value={calibration.cyan_gain || 1} onChange={(e) => setCalibration({ ...calibration, cyan_gain: Number(e.target.value) })} />
                                            </label>
                                            <label className="check-label">
                                              <input type="checkbox" checked={calibration.swap_channels} onChange={(e) => setCalibration({ ...calibration, swap_channels: e.target.checked })} />
                                              {t("calibration.swap_channels")}
                                            </label>
                                            <Button variant="secondary" onClick={() => setCalibration(defaultCalibration)}>{t("calibration.reset_defaults")}</Button>
                                          </Section>
                                        </TabPanel>
                                        <TabPanel value="controls">
                                          <Section title={t("settings.more_ways_to_play")}>
                                            {[
                                              [t("settings.keyboard"), t("settings.keyboard_desc")],
                                              [t("settings.mouse_touch"), t("settings.mouse_touch_desc")],
                                              [t("settings.optional_hand"), t("settings.optional_hand_desc")],
                                              [t("settings.take_break"), t("settings.take_break_desc")],
                                            ].map(([title, text]) => (
                                              <div key={title} className="control-description">
                                                <strong>{title}</strong>
                                                <p>{text}</p>
                                              </div>
                                            ))}
                                          </Section>
                                        </TabPanel>
                                        <TabPanel value="accessibility">
                                          <Section title={t("profiles.accessibility")}>
                                            <label className="check-label"><input type="checkbox" /> {t("common.high_contrast")}</label>
                                            <label className="check-label"><input type="checkbox" /> {t("common.large_text")}</label>
                                            <label className="check-label"><input type="checkbox" /> {t("common.reduce_motion")}</label>
                                            <label className="check-label"><input type="checkbox" /> {t("common.screen_reader")}</label>
                                            <label className="check-label"><input type="checkbox" /> {t("common.keyboard_navigation")}</label>
                                          </Section>
                                        </TabPanel>
                                      </Tabs>
                                    </>
                                  )}
                                  {page === "subscription" && user.role === "parent" && (
                                    <>
                                      <PageLayout title={t("subscription.business_model")} subtitle={t("subscription.a_plan_for_every")} action={selector}>
                                        <p className="muted mb-6">{t("subscription.simulated_only")}</p>
                                        <Grid columns={3} gap="md">
                                          {[
                                            { id: "basic", title: t("subscription.basic_plan"), price: "9.99", items: t("subscription.basic_features"), featured: false },
                                            { id: "premium", title: t("subscription.premium_plan"), price: "19.99", items: t("subscription.premium_features"), featured: true },
                                            { id: "clinic", title: t("subscription.clinic_plan"), price: "49", items: t("subscription.clinic_features"), featured: false },
                                          ].map((plan) => (
                                            <Card key={plan.id} className={cn("relative", plan.featured && "ring-2 ring-primary-500")}>
                                              {plan.featured && <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary-600 text-white text-xs px-2 py-0.5 rounded">{t("subscription.featured")}</div>}
                                              <CardHeader>
                                                <CardTitle>{plan.title}</CardTitle>
                                                <div className="price text-3xl font-bold mt-2">${plan.price}<small className="text-base font-normal text-gray-500">{t("subscription.monthly")}</small></div>
                                              </CardHeader>
                                              <CardContent>
                                                <ul className="space-y-2 mb-4">
                                                  {plan.items.map((item: string) => (
                                                    <li key={item} className="flex items-center gap-2"><Check size={17} className="text-green-500" /> {item}</li>
                                                  ))}
                                                </ul>
                                                <Button
                                                  className="w-full"
                                                  disabled={busy || (subscription?.plan === plan.id && subscription?.status === "active")}
                                                  onClick={() => void run(async () => { setSubscription(await api<Subscription>("/subscription", "POST", { plan: plan.id, simulate_success: true })); setLocalMessage(t("subscription.plan_updated")); })}
                                                >
                                                  {subscription?.plan === plan.id && subscription?.status === "active" ? t("subscription.current_plan") : t("subscription.simulate_plan")}
                                                </Button>
                                              </CardContent>
                                            </Card>
                                          ))}
                                        </Grid>
                                        <Section title={t("subscription.test_flow")}>
                                          <p>{t("subscription.current_status")} <strong>{subscription?.status || "active"}</strong>. {t("subscription.paid_not_enforced")}</p>
                                          <div className="button-row mt-4">
                                            <Button variant="secondary" disabled={busy} onClick={() => void run(async () => { await api("/subscription", "POST", { plan: "premium", simulate_success: false }); })}>{t("subscription.simulate_declined")}</Button>
                                            <Button variant="secondary" disabled={busy || subscription?.status === "cancelled"} onClick={() => void run(async () => { await api("/subscription", "DELETE"); setSubscription(await api<Subscription>("/subscription")); setLocalMessage(t("subscription.cancelled")); })}>{t("subscription.cancel_subscription")}</Button>
                                          </div>
                                        </Section>
                                        <div className="notice">
                                          <Glasses size={24} />
                                          <p><strong>{t("subscription.starter_kit")}</strong> — {t("subscription.starter_kit_concept")}</p>
                                        </div>
                                      </>
                                    )}
                                    {page === "research" && (user.role === "clinician" || user.role === "admin") && (
                                      <>
                                        <PageLayout title={t("navigation.research_center")} subtitle={t("research.reproducible_experiments")} action={selector}>
                                          <Tabs defaultTab="protocols" onChange={(tab) => {}}>
                                            <TabsList aria-label="Research tabs">
                                              <TabTrigger value="protocols">{t("research.protocols")}</TabTrigger>
                                              <TabTrigger value="enrollments">{t("research.enrollments")}</TabTrigger>
                                              <TabTrigger value="export">{t("research.export_data")}</TabTrigger>
                                            </TabsList>
                                            <TabPanel value="protocols">
                                              <Section title={t("research.protocols")} actions={<Button onClick={() => { /* create protocol */ }}><Plus size={18} /> {t("research.create_protocol")}</Button>}>
                                                <p className="text-gray-500 dark:text-gray-400 mb-4">{t("research.no_protocols_yet")}</p>
                                              </Section>
                                            </TabPanel>
                                            <TabPanel value="enrollments">
                                              <Section title={t("research.enrollments")}>
                                                <p className="text-gray-500 dark:text-gray-400">{t("research.no_enrollments_yet")}</p>
                                              </Section>
                                            </TabPanel>
                                            <TabPanel value="export">
                                              <Section title={t("research.anonymized_export")}>
                                                <p className="text-gray-500 dark:text-gray-400 mb-4">{t("research.export_description")}</p>
                                                <Button onClick={() => { /* export */ }}>{t("research.export_data")}</Button>
                                              </Section>
                                            </TabPanel>
                                          </Tabs>
                                        </>
                                      )}
                                      {page === "business" && user.role === "admin" && (
                                        <>
                                          <PageLayout title={t("navigation.business_center")} subtitle={t("business.business_analytics")} action={selector}>
                                            <Grid columns={4} gap="md">
                                              <Card><CardContent className="flex items-center gap-4"><div className="icon-box mint"><Briefcase size={24} /></div><div><p className="text-sm text-gray-500">{t("business.total_subscriptions")}</p><p className="text-2xl font-bold">42</p></div></CardContent></Card>
                                              <Card><CardContent className="flex items-center gap-4"><div className="icon-box peach"><CreditCard size={24} /></div><div><p className="text-sm text-gray-500">{t("business.mrr")}</p><p className="text-2xl font-bold">$1,247</p></div></CardContent></Card>
                                              <Card><CardContent className="flex items-center gap-4"><div className="icon-box lavender"><Users size={24} /></div><div><p className="text-sm text-gray-500">{t("business.active_clinics")}</p><p className="text-2xl font-bold">8</p></div></CardContent></Card>
                                              <Card><CardContent className="flex items-center gap-4"><div className="icon-box yellow"><Trophy size={24} /></div><div><p className="text-sm text-gray-500">{t("business.starter_kits_sold")}</p><p className="text-2xl font-bold">156</p></div></CardContent></Card>
                                            </Grid>
                                            <Section title={t("business.partnerships")}>
                                              <p className="text-gray-500 dark:text-gray-400">{t("business.partnership_management")}</p>
                                            </Section>
                                          </>
                                        )}
                                        {page === "privacy" && (
                                          <>
                                            <PageLayout title={t("navigation.privacy_about")} subtitle={t("privacy.built_with_care")} action={selector}>
                                              <Section title={t("privacy.demonstrator_not_treatment")}>
                                                <p>{t("privacy.not_diagnose")}</p>
                                                <p>{t("privacy.game_accuracy_only")}</p>
                                              </Section>
                                              <Section title={t("privacy.only_imaginary")}>
                                                <p>{t("privacy.use_synthetic")}</p>
                                                <p>{t("privacy.we_store")}</p>
                                              </Section>
                                              <Section title={t("privacy.camera_stays")}>
                                                <p>{t("privacy.local_processing_full")}</p>
                                              </Section>
                                              <Section title={t("privacy.understand_control")}>
                                                <p>{t("privacy.parents_may")}</p>
                                                {user.role === "parent" && <Button onClick={async () => { const data = await api("/export/family/data"); const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })); const a = document.createElement("a"); a.href = url; a.download = "amblyplay-synthetic-export.json"; a.click(); URL.revokeObjectURL(url); setLocalMessage(t("privacy.exported")); }}><ArrowDownToLine size={18} /> {t("privacy.export_family_data")}</Button>}
                                              </Section>
                                              <Section title={t("privacy.no_purchases")}>
                                                <p>{t("privacy.simulations_only")}</p>
                                              </Section>
                                            </>
                                          )}
                                          {page === "notifications" && (
                                            <>
                                              <PageLayout title={t("common.notifications")} subtitle={t("notifications.your_updates")} actions={<Button variant="ghost" onClick={() => void run(async () => { /* mark all read */ setUnreadCount(0); })}>{t("notifications.mark_all_read")}</Button>}>
                                                <div className="space-y-2">
                                                  {notifications.map((n) => (
                                                    <Card key={n.id} variant="outlined" className={cn(!n.read && "border-primary-500")}>
                                                      <CardContent className="flex items-start gap-4 p-4">
                                                        <div className="icon-box mint"><Bell size={20} /></div>
                                                        <div className="flex-1">
                                                          <p className="font-medium">{n.title}</p>
                                                          <p className="text-sm text-gray-500">{n.message}</p>
                                                          <p className="text-xs text-gray-400 mt-1">{new Date(n.created_at).toLocaleString()}</p>
                                                        </div>
                                                        {!n.read && <Button size="sm" variant="ghost" onClick={() => { /* mark read */ }}>Mark Read</Button>}
                                                      </CardContent>
                                                    </Card>
                                                  ))}
                                                  {notifications.length === 0 && <p className="text-center text-gray-500 py-8">{t("notifications.no_notifications")}</p>}
                                                </div>
                                              </>
                                            )}
                                            {newProfile && (
                                              <Modal isOpen={newProfile} onClose={() => setNewProfile(false)} title={t("profiles.meet_new_explorer")} description={t("profiles.pick_imaginary")}>
                                                <label>
                                                  {t("profiles.demo_character")}
                                                  <select value={nickname} onChange={(e) => setNickname(e.target.value)} autoFocus>
                                                    {["Nova Fox", "Luna Owl", "Milo Bear", "Sunny Cat", "Cosmo Panda", "Ruby Rabbit", "Daisy Deer", "Willow Wolf"].map((n) => <option key={n}>{n}</option>)}
                                                  </select>
                                                </label>
                                                <div className="button-row mt-4">
                                                  <Button disabled={busy} onClick={() => void run(async () => { await api("/profiles", "POST", { nickname, avatar: nickname.split(" ")[1].toLowerCase() }); await refresh(user, selected); setNewProfile(false); setLocalMessage(t("profiles.profile_added")); })}>{t("profiles.create_demo_profile")}</Button>
                                                  <Button variant="secondary" onClick={() => setNewProfile(false)}>{t("common.cancel")}</Button>
                                                </div>
                                              </Modal>
                                            )}
                                            {eraseId && (
                                              <ConfirmDialog
                                                isOpen={!!eraseId}
                                                onClose={() => setEraseId("")}
                                                onConfirm={() => void run(async () => { await api(`/profiles/${eraseId}`, "DELETE"); setEraseId(""); await refresh(user); setLocalMessage(t("profiles.profile_erased")); })}
                                                title={t("profiles.erase_profile")}
                                                message={t("profiles.erase_confirmation")}
                                                confirmText={t("profiles.erase_profile")}
                                                cancelText={t("profiles.keep_profile")}
                                                variant="danger"
                                              />
                                            )}
                                            <footer className="footer">
                                              <span><ShieldCheck size={15} /> {t("common.synthetic_data")} {t("common.thoughtful_play")}</span>
                                              <span>{t("common.engineering_demo")} · {t("common.not_medical")}</span>
                                            </footer>
                                          </main>
                                        </div>
                                      </Layout>
                                    );
                                  }