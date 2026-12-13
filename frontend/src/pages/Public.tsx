import { useEffect, useState } from "react";
import {
  ArrowRight,
  Baby,
  Glasses,
  Gamepad2,
  HeartHandshake,
  LineChart,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { api, games, setCsrf, type Role, type User } from "../api";
import { Banner, BrandMark } from "../components/ui";
import { DataNotice } from "../components/DataNotice";
import { PlanCards } from "../components/PlanCards";
import { money, STARTER_KITS } from "../plans";

type Page = "home" | "signin" | "register" | "privacy" | "starter-kit";
const PAGES: Page[] = ["home", "signin", "register", "privacy", "starter-kit"];

function usePublicRoute(): Page {
  const read = () => {
    const name = window.location.hash.replace(/^#\/?/, "") as Page;
    return PAGES.includes(name) ? name : "home";
  };
  const [page, setPage] = useState<Page>(read);
  useEffect(() => {
    const onChange = () => {
      setPage(read());
      // In-page anchors (#how, #pricing, #demo) live on the home page; scroll
      // after it has rendered. Route changes start at the top.
      setTimeout(() => {
        const target = document.getElementById(window.location.hash.slice(1));
        if (target) target.scrollIntoView();
        else window.scrollTo(0, 0);
      }, 0);
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return page;
}

const DEMOS: { role: Role; title: string; text: string; icon: LucideIcon }[] = [
  {
    role: "parent",
    title: "Parent",
    text: "Two children, four weeks of synthetic play, Premium plan.",
    icon: HeartHandshake,
  },
  {
    role: "child",
    title: "Child",
    text: "The simple play space: daily goal, level, badges and games.",
    icon: Baby,
  },
  {
    role: "clinician",
    title: "Clinician",
    text: "A caseload of three linked patients with adherence.",
    icon: Stethoscope,
  },
  {
    role: "admin",
    title: "Research team",
    text: "Evaluation metrics: SUS, satisfaction, completion, load time.",
    icon: LineChart,
  },
];

function Header() {
  return (
    <header className="site-header">
      <a className="brand" href="#/">
        <span className="brand-mark">
          <BrandMark />
        </span>
        <span>AmblyPlay</span>
      </a>
      <nav aria-label="Website">
        <a href="#how">How it works</a>
        <a href="#pricing">Pricing</a>
        <a href="#/starter-kit">Starter kit</a>
        <a href="#/privacy">Privacy</a>
      </nav>
      <div className="row">
        <a className="btn ghost" href="#/signin">
          Sign in
        </a>
        <a className="btn" href="#/register">
          Create account
        </a>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div>
        <strong>AmblyPlay</strong> is a student research prototype prepared for
        a TÜBİTAK 2209 proposal. It is not a medical device, makes no diagnosis
        and is not a substitute for care by an eye-care professional.
      </div>
      <div className="row">
        <a href="#/privacy">Privacy notice (KVKK / GDPR)</a>
        <a href="#/starter-kit">Starter kit</a>
        <a
          href="https://github.com/yassinebenlagha7-svg/ambylopia"
          rel="noreferrer"
          target="_blank"
        >
          Source code
        </a>
      </div>
    </footer>
  );
}

function DemoButtons({ onLogin }: { onLogin: (u: User) => void }) {
  const [busy, setBusy] = useState<Role | null>(null);
  const [error, setError] = useState("");
  return (
    <>
      {error && <Banner kind="error">{error}</Banner>}
      <div className="demo-grid">
        {DEMOS.map((d) => (
          <button
            key={d.role}
            className="card demo-card"
            disabled={busy !== null}
            onClick={async () => {
              setBusy(d.role);
              setError("");
              try {
                const user = await api<User>("/auth/demo", "POST", {
                  role: d.role,
                });
                setCsrf(user.csrf);
                window.location.hash = "/dashboard";
                onLogin(user);
              } catch (e) {
                setError((e as Error).message);
                setBusy(null);
              }
            }}
          >
            <d.icon size={22} aria-hidden="true" />
            <strong>
              {busy === d.role ? "Opening…" : `Explore as ${d.title}`}
            </strong>
            <span>{d.text}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function Home({ onLogin }: { onLogin: (u: User) => void }) {
  return (
    <>
      <section className="site-hero">
        <div>
          <span className="pill">
            Student research prototype · TÜBİTAK 2209
          </span>
          <h1>Lazy-eye practice that feels like play.</h1>
          <p className="lead">
            AmblyPlay is a set of browser games for children with amblyopia.
            Through low-cost red/blue glasses, the objects that matter are shown
            only to the weaker eye, so the game can only be won when both eyes
            work together. Parents and clinicians see whether practice is
            actually happening.
          </p>
          <div className="row">
            <a className="btn big" href="#/register">
              Create a family account{" "}
              <ArrowRight size={18} aria-hidden="true" />
            </a>
            <a className="btn big secondary" href="#demo">
              Try the demo
            </a>
          </div>
          <p className="small muted">
            No app store, no headset. A browser and a pair of anaglyph glasses.
          </p>
        </div>
        <div className="anaglyph-art" aria-hidden="true">
          <span className="a-star" />
          <span className="a-star two" />
          <span className="a-star three" />
          <span className="a-paddle" />
          <span className="a-ring" />
          <div className="a-legend">
            <span>
              <i className="red" /> weaker eye: full contrast
            </span>
            <span>
              <i className="cyan" /> stronger eye: reduced contrast
            </span>
          </div>
        </div>
      </section>

      <section className="site-section" id="how">
        <span className="eyebrow">How it works</span>
        <h2>Three steps, ten to twenty minutes a day.</h2>
        <div className="grid cols-3 section">
          {[
            [
              Glasses,
              "1. Glasses and colour check",
              "Put on red/blue glasses. A short calibration tunes red and blue intensity until each eye sees only its own shapes on this screen.",
            ],
            [
              Gamepad2,
              "2. Play",
              "Five short games. Targets go to the weaker eye at full contrast; helpers go to the stronger eye at reduced contrast, which rises as play goes well.",
            ],
            [
              LineChart,
              "3. Follow progress",
              "Play time, streaks, adherence to the agreed plan and game performance, for parents and, with permission, the child's eye-care team.",
            ],
          ].map(([Icon, title, text]) => {
            const I = Icon as LucideIcon;
            return (
              <div className="card" key={title as string}>
                <I size={22} aria-hidden="true" className="accent-icon" />
                <h3 style={{ marginTop: 10 }}>{title as string}</h3>
                <p className="muted small" style={{ marginTop: 6 }}>
                  {text as string}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="site-section">
        <span className="eyebrow">One platform, three people</span>
        <div className="grid cols-3 section">
          <div className="card">
            <UserRound size={22} aria-hidden="true" className="accent-icon" />
            <h3 style={{ marginTop: 10 }}>Children play</h3>
            <p className="muted small" style={{ marginTop: 6 }}>
              No patch, no stigma. Levels, badges and a daily goal keep practice
              short and rewarding. Built-in play limits protect tired eyes.
            </p>
          </div>
          <div className="card">
            <HeartHandshake
              size={22}
              aria-hidden="true"
              className="accent-icon"
            />
            <h3 style={{ marginTop: 10 }}>Parents follow</h3>
            <p className="muted small" style={{ marginTop: 6 }}>
              Session history, streaks, charts and plain-language summaries.
              Consent, export and erasure are one click away.
            </p>
          </div>
          <div className="card">
            <Stethoscope size={22} aria-hidden="true" className="accent-icon" />
            <h3 style={{ marginTop: 10 }}>Clinicians monitor</h3>
            <p className="muted small" style={{ marginTop: 6 }}>
              With a parent's invite code: a caseload with adherence, trends
              over time, bounded settings and exportable reports.
            </p>
          </div>
        </div>
      </section>

      <section className="site-section">
        <span className="eyebrow">The games</span>
        <h2>Five dichoptic games.</h2>
        <div className="game-list section">
          {games.map((g) => (
            <div key={g.id} className="game-chip">
              <strong>{g.name}</strong>
              <span>{g.skill}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="site-section" id="demo">
        <span className="eyebrow">Try it now</span>
        <h2>Explore with synthetic data.</h2>
        <p className="muted" style={{ marginTop: 8 }}>
          The demo creates invented families in this browser only. No sign-up,
          nothing leaves your device.
        </p>
        <div className="section">
          <DemoButtons onLogin={onLogin} />
        </div>
      </section>

      <section className="site-section" id="pricing">
        <span className="eyebrow">Pricing</span>
        <h2>Plans from our business model.</h2>
        <p className="muted" style={{ marginTop: 8 }}>
          Prototype pricing. Checkout runs in sandbox mode: no card details are
          collected and nothing is charged.
        </p>
        <div className="section">
          <PlanCards
            action={(p) => (
              <a
                className={`btn ${p.id === "premium" ? "" : "secondary"}`}
                href="#/register"
              >
                {p.audience === "clinic"
                  ? "Create a clinician account"
                  : `Start with ${p.title}`}
              </a>
            )}
          />
        </div>
        <p className="small muted section">
          Need glasses? The <a href="#/starter-kit">Starter Kit</a> costs{" "}
          {money(STARTER_KITS[0].price)}–{money(STARTER_KITS[1].price)}.
        </p>
      </section>

      <section className="site-section">
        <div className="card evidence">
          <ShieldCheck size={22} aria-hidden="true" className="accent-icon" />
          <div>
            <h3>Honest about the evidence</h3>
            <p className="muted small" style={{ marginTop: 6 }}>
              Dichoptic games are an active research area with mixed results. In
              the largest randomised trial (PEDIG, JAMA Ophthalmology 2016), a
              binocular iPad game was less effective than part-time patching.
              AmblyPlay has not been clinically tested. It is a prototype for
              studying usability and adherence, and any use alongside treatment
              should be agreed with an eye-care professional.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

function AuthForm({
  mode,
  onLogin,
}: {
  mode: "signin" | "register";
  onLogin: (u: User) => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"parent" | "clinician">("parent");
  const [terms, setTerms] = useState(false);
  const [adult, setAdult] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const register = mode === "register";
  return (
    <section className="auth-card card">
      <span className="eyebrow">
        {register ? "New account" : "Welcome back"}
      </span>
      <h1 style={{ fontSize: "1.7rem" }}>
        {register ? "Create your account" : "Sign in"}
      </h1>
      <form
        className="stack"
        style={{ marginTop: 20 }}
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError("");
          try {
            const user = await api<User>(
              register ? "/auth/register" : "/auth/login",
              "POST",
              register
                ? { username, password, role, accept_terms: terms, adult }
                : { username, password },
            );
            setCsrf(user.csrf);
            window.location.hash =
              register && role === "parent" ? "/profiles" : "/dashboard";
            onLogin(user);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {register && (
          <div className="segmented" role="group" aria-label="Account type">
            {(["parent", "clinician"] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={role === r}
                onClick={() => setRole(r)}
              >
                {r === "parent" ? "Parent or guardian" : "Clinician"}
              </button>
            ))}
          </div>
        )}
        <label className="field">
          Username
          <input
            autoComplete="username"
            value={username}
            required
            minLength={3}
            maxLength={32}
            pattern="[a-z0-9_\-]+"
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
          />
          {register && (
            <small>
              Lowercase letters, numbers, - or _. Not your real name or e-mail.
            </small>
          )}
        </label>
        <label className="field">
          Password
          <input
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            value={password}
            required
            minLength={register ? 10 : 1}
            onChange={(e) => setPassword(e.target.value)}
          />
          {register && (
            <small>At least 10 characters, with a letter and a number.</small>
          )}
        </label>
        {register && (
          <>
            <label className="check">
              <input
                type="checkbox"
                checked={adult}
                onChange={(e) => setAdult(e.target.checked)}
              />
              <span>I am an adult (a parent, guardian or clinician).</span>
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={terms}
                onChange={(e) => setTerms(e.target.checked)}
              />
              <span>
                I have read the <a href="#/privacy">privacy notice</a> and
                understand AmblyPlay is a research prototype, not a medical
                device.
              </span>
            </label>
          </>
        )}
        {error && <Banner kind="error">{error}</Banner>}
        <button
          className="btn big"
          disabled={busy || (register && (!terms || !adult))}
        >
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      </form>
      <p className="small muted" style={{ marginTop: 16 }}>
        {register ? (
          <>
            Already have an account? <a href="#/signin">Sign in</a>
          </>
        ) : (
          <>
            New here? <a href="#/register">Create an account</a> or{" "}
            <a href="#demo">try the demo</a>.
          </>
        )}
      </p>
      <Banner kind="info">
        Accounts live in this browser only. There is no password recovery: if
        you forget your password, erase the browser data and start again.
      </Banner>
    </section>
  );
}

export function StarterKit() {
  return (
    <div className="stack">
      <div>
        <span className="eyebrow">Starter Kit</span>
        <h1>
          Everything needed to start, for {money(5)}–{money(10)}.
        </h1>
        <p className="muted" style={{ marginTop: 8, maxWidth: "60ch" }}>
          AmblyPlay needs red/blue (or red/cyan) anaglyph glasses. Any pair
          works after the in-app colour check. Families who do not have a pair
          can add a Starter Kit; it is optional and not required to use any
          plan.
        </p>
      </div>
      <div className="grid cols-2">
        {STARTER_KITS.map((k) => (
          <section className="card plan" key={k.id}>
            <h2>{k.title}</h2>
            <div className="price">{money(k.price)}</div>
            <ul>
              {k.contents.map((c) => (
                <li key={c}>
                  <SlidersHorizontal size={16} aria-hidden="true" /> {c}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <Banner kind="info">
        Ordering is a sandbox demonstration from the Plans page after sign-in.
        No glasses are shipped and nothing is charged. Glasses wear: red lens
        over the left eye is the usual convention; the app's settings let you
        swap.
      </Banner>
    </div>
  );
}

export default function Public({ onLogin }: { onLogin: (user: User) => void }) {
  const page = usePublicRoute();
  useEffect(() => {
    document.title =
      page === "home"
        ? "AmblyPlay · Lazy-eye practice that feels like play"
        : `AmblyPlay · ${page.replace("-", " ")}`;
  }, [page]);
  return (
    <div className="site">
      <a
        className="skip-link"
        href="#site-main"
        onClick={(e) => {
          // Hash routing: focus the content instead of changing the route.
          e.preventDefault();
          document.getElementById("site-main")?.focus();
        }}
      >
        Skip to content
      </a>
      <Header />
      <main
        id="site-main"
        tabIndex={-1}
        className={page === "home" ? "" : "site-narrow"}
      >
        {page === "home" && <Home onLogin={onLogin} />}
        {(page === "signin" || page === "register") && (
          <AuthForm key={page} mode={page} onLogin={onLogin} />
        )}
        {page === "privacy" && (
          <>
            <span className="eyebrow">Privacy notice</span>
            <h1 style={{ marginBottom: 16 }}>How AmblyPlay handles data.</h1>
            <DataNotice />
          </>
        )}
        {page === "starter-kit" && <StarterKit />}
      </main>
      <Footer />
    </div>
  );
}
