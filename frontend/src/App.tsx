import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import {
  Bot,
  CircleHelp,
  ClipboardList,
  CreditCard,
  FlaskConical,
  Stethoscope,
  FileText,
  Gamepad2,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  SlidersHorizontal,
  Sun,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  api,
  can,
  LOCAL,
  setCsrf,
  type Profile,
  type Role,
  type User,
} from "./api";
import { Banner, Brand, Card, Empty, Loading } from "./components/ui";
import { useHashRoute, useTheme, type Route, type Theme } from "./hooks";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Games, { type ActiveGame } from "./pages/Games";
import Settings from "./pages/Settings";
import Profiles from "./pages/Profiles";
import Plans from "./pages/Plans";
import Privacy from "./pages/Privacy";
import Admin from "./pages/Admin";
import Report from "./pages/Report";
import Public from "./pages/Public";
import FamilyProfiles from "./pages/FamilyProfiles";
import Clinic from "./pages/Clinic";
import Coach from "./pages/Coach";
import Feedback from "./pages/Feedback";
import Evaluation from "./pages/Evaluation";
import PrivacyCenter from "./pages/PrivacyCenter";

const GamePlayer = lazy(() => import("./GamePlayer"));

const NAV: {
  route: Route;
  label: string;
  icon: LucideIcon;
  roles: Role[];
  local?: boolean;
}[] = [
  {
    route: "dashboard",
    label: "Overview",
    icon: LayoutDashboard,
    roles: ["parent", "child", "clinician", "admin"],
  },
  {
    route: "clinic",
    label: "Caseload",
    icon: Stethoscope,
    roles: ["clinician"],
    local: true,
  },
  {
    route: "games",
    label: "Games",
    icon: Gamepad2,
    roles: ["parent", "child"],
  },
  {
    route: "settings",
    label: "Training settings",
    icon: SlidersHorizontal,
    roles: ["parent", "clinician"],
  },
  {
    route: "profiles",
    label: "Profiles",
    icon: Users,
    roles: ["parent", "clinician"],
  },
  {
    route: "report",
    label: "Progress report",
    icon: FileText,
    roles: ["parent", "clinician"],
  },
  {
    route: "coach",
    label: "AI coach",
    icon: Bot,
    roles: ["parent", "clinician"],
    local: true,
  },
  {
    route: "plans",
    label: "Plans & billing",
    icon: CreditCard,
    roles: LOCAL ? ["parent", "clinician"] : ["parent"],
  },
  {
    route: "feedback",
    label: "Feedback",
    icon: ClipboardList,
    roles: ["parent", "clinician"],
    local: true,
  },
  {
    route: "evaluation",
    label: "Evaluation",
    icon: FlaskConical,
    roles: ["admin"],
    local: true,
  },
  {
    route: "privacy",
    label: "Privacy & about",
    icon: CircleHelp,
    roles: ["parent", "child", "clinician", "admin"],
  },
];

const ROLE_LABEL: Record<Role, string> = {
  parent: "Parent",
  child: "Child",
  clinician: "Clinician",
  admin: "Administrator",
};

const THEMES: { value: Theme; icon: LucideIcon; label: string }[] = [
  { value: "light", icon: Sun, label: "Light theme" },
  { value: "dark", icon: Moon, label: "Dark theme" },
  { value: "system", icon: Monitor, label: "System theme" },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [selected, setSelected] = useState("");
  const [route, go] = useHashRoute();
  const [theme, setTheme] = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [game, setGame] = useState<ActiveGame | null>(null);
  const [error, setError] = useState("");

  const loadProfiles = useCallback(async (account: User) => {
    if (account.role === "admin") return;
    const items = await api<Profile[]>("/profiles");
    setProfiles(items);
    setSelected((current) =>
      items.some((p) => p.id === current) ? current : (items[0]?.id ?? ""),
    );
  }, []);

  const refreshUser = useCallback(() => {
    api<User>("/auth/me")
      .then(setUser)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    api<User>("/auth/me")
      .then(async (account) => {
        setCsrf(account.csrf);
        setUser(account);
        await loadProfiles(account);
      })
      .catch(() => setUser(null))
      .finally(() => setBooting(false));
  }, [loadProfiles]);

  if (booting)
    return (
      <main className="empty" style={{ minHeight: "100vh" }}>
        <Brand />
        <Loading label="Opening your space…" />
      </main>
    );

  if (!user && LOCAL)
    return (
      <Public
        onLogin={(account) => {
          setUser(account);
          loadProfiles(account).catch((e: Error) => setError(e.message));
        }}
      />
    );

  if (!user)
    return (
      <Login
        onLogin={(account) => {
          setUser(account);
          go("dashboard");
          loadProfiles(account).catch((e: Error) => setError(e.message));
        }}
      />
    );

  const profile = profiles.find((p) => p.id === selected);
  const items = NAV.filter(
    (n) => n.roles.includes(user.role) && (LOCAL || !n.local),
  ).map((n) =>
    n.route === "profiles" && user.role === "clinician" && LOCAL
      ? { ...n, label: "Patients" }
      : n,
  );
  const allowed = items.some((n) => n.route === route) ? route : "dashboard";

  const reset = () => {
    setCsrf("");
    setUser(null);
    setProfiles([]);
    setSelected("");
    setGame(null);
    if (LOCAL) window.location.hash = "/";
  };
  const signOut = async () => {
    try {
      await api("/auth/logout", "POST");
    } finally {
      reset();
    }
  };
  const upgrade = (feature: string, plan: string) => (
    <Card>
      <Empty icon={CreditCard} title={`${feature} is part of the ${plan} plan`}>
        <a href="#/plans">Compare plans</a> (sandbox: nothing is charged).
      </Empty>
    </Card>
  );

  const page = (() => {
    if (user.role === "admin" && allowed === "dashboard") return <Admin />;
    const open = (id: string, next: Route) => {
      setSelected(id);
      go(next);
    };
    const common = { user, profiles, profile, onSelect: setSelected };
    switch (allowed) {
      case "games":
        return <Games {...common} onStart={setGame} />;
      case "settings":
        return <Settings {...common} />;
      case "profiles":
        return LOCAL ? (
          <FamilyProfiles
            user={user}
            profiles={profiles}
            onChanged={() => loadProfiles(user)}
            onOpen={(id) => open(id, "dashboard")}
          />
        ) : (
          <Profiles
            user={user}
            profiles={profiles}
            onChanged={() => loadProfiles(user)}
            onOpen={(id) => {
              setSelected(id);
              go("dashboard");
            }}
          />
        );
      case "clinic":
        return <Clinic user={user} onOpen={open} />;
      case "coach":
        return <Coach {...common} />;
      case "feedback":
        return <Feedback user={user} />;
      case "evaluation":
        return <Evaluation />;
      case "report":
        if (!can(user, "advanced-reports"))
          return upgrade(
            "The printable progress report",
            user.role === "clinician" ? "Clinic" : "Premium",
          );
        return (
          <Report
            profiles={profiles}
            profile={profile}
            onSelect={setSelected}
          />
        );
      case "plans":
        return <Plans user={user} onAccountChanged={refreshUser} />;
      case "privacy":
        return LOCAL ? (
          <PrivacyCenter user={user} onGone={reset} />
        ) : (
          <Privacy user={user} onDeleted={reset} />
        );
      default:
        return <Dashboard {...common} go={go} />;
    }
  })();

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} />}
      <aside
        className={`sidebar ${menuOpen ? "open" : ""}`}
        aria-label="Sidebar"
      >
        <Brand />
        <nav className="nav" aria-label="Main navigation">
          <span className="nav-label">{ROLE_LABEL[user.role]} space</span>
          {items.map((item) => (
            <a
              key={item.route}
              href={`#/${item.route}`}
              aria-current={
                allowed === item.route && !game ? "page" : undefined
              }
              aria-disabled={!!game}
              onClick={(e) => {
                if (game) e.preventDefault();
                setMenuOpen(false);
              }}
            >
              <item.icon size={19} aria-hidden="true" />
              {item.label}
            </a>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="segmented" role="group" aria-label="Colour theme">
            {THEMES.map((t) => (
              <button
                key={t.value}
                type="button"
                aria-pressed={theme === t.value}
                aria-label={t.label}
                title={t.label}
                onClick={() => setTheme(t.value)}
                style={{ flex: 1 }}
              >
                <t.icon size={16} aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="account">
            <span className="avatar" aria-hidden="true">
              {user.username.replace("demo-", "")[0].toUpperCase()}
            </span>
            <div style={{ minWidth: 0 }}>
              <strong>{user.username}</strong>
              <span>{user.role}</span>
            </div>
          </div>
          <button
            className="btn ghost"
            onClick={() => void signOut()}
            disabled={!!game}
          >
            <LogOut size={18} aria-hidden="true" /> Sign out
          </button>
        </div>
      </aside>
      <div className="workspace">
        <div className="demo-strip" role="note">
          {LOCAL
            ? `Student research prototype · data stays in this browser · not a medical device${user.demo ? " · demo with synthetic data" : ""}`
            : "Research demonstrator · synthetic data only · not a medical device"}
        </div>
        <header className="topbar">
          <Brand tagline={false} />
          <button
            className="btn icon secondary"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
        </header>
        <main id="main" className="main" tabIndex={-1}>
          {error && <Banner kind="error">{error}</Banner>}
          {game ? (
            <Suspense fallback={<Loading label="Loading the game…" />}>
              <GamePlayer
                sessionId={game.session.id}
                gameId={game.id}
                difficulty={game.difficulty}
                settings={game.session.settings}
                onExit={() => {
                  setGame(null);
                  go("dashboard");
                  loadProfiles(user).catch((e: Error) => setError(e.message));
                }}
              />
            </Suspense>
          ) : (
            page
          )}
        </main>
      </div>
    </div>
  );
}
