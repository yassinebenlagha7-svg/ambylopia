import { useState } from "react";
import {
  ArrowRight,
  Camera,
  Glasses,
  LineChart,
  ShieldCheck,
} from "lucide-react";
import { api, setCsrf, type User } from "../api";
import { Banner, Brand } from "../components/ui";

const ACCOUNTS = [
  ["demo-parent", "Parent · family dashboard"],
  ["demo-child", "Child · play space"],
  ["demo-clinician", "Clinician · assigned families"],
  ["demo-admin", "Administrator · operations"],
  ["demo-other-parent", "Second parent · separate family"],
] as const;

export default function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [username, setUsername] = useState<string>("demo-parent");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <main className="login">
      <section className="login-story">
        <Brand />
        <div>
          <span className="eyebrow">Research demonstrator</span>
          <h1>Games that ask both eyes to work together.</h1>
          <p>
            Dichoptic mini-games for red/cyan glasses, with adaptive contrast
            balancing, on-device session monitoring and progress reports for
            families and clinicians.
          </p>
        </div>
        <ul>
          <li>
            <Glasses size={18} aria-hidden="true" /> Calibrated anaglyph
            rendering per child
          </li>
          <li>
            <LineChart size={18} aria-hidden="true" /> Explainable adaptation,
            every change logged
          </li>
          <li>
            <Camera size={18} aria-hidden="true" /> Camera optional, processed
            only in the browser
          </li>
        </ul>
        <p className="small">
          Not a medical device and not a treatment. Synthetic demonstration
          profiles only.
        </p>
      </section>
      <section className="login-form">
        <span className="eyebrow">Welcome back</span>
        <h2 style={{ fontSize: "1.7rem" }}>Sign in to your space</h2>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError("");
            try {
              const user = await api<User>("/auth/login", "POST", {
                username,
                password,
              });
              setCsrf(user.csrf);
              onLogin(user);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="field">
            Demo account
            <select
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            >
              {ACCOUNTS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="field" style={{ display: "grid", gap: 6 }}>
            <label
              htmlFor="password"
              style={{ fontWeight: 600, fontSize: "0.9rem" }}
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              aria-describedby="password-hint"
              value={password}
              minLength={8}
              required
              onChange={(e) => setPassword(e.target.value)}
            />
            <small id="password-hint" className="muted">
              The DEMO_PASSWORD from your local .env file.
            </small>
          </div>
          {error && <Banner kind="error">{error}</Banner>}
          <button className="btn big" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </form>
        <div className="row muted small" style={{ marginTop: 20 }}>
          <ShieldCheck size={16} aria-hidden="true" />
          No real child or health information belongs here. Payments are
          simulated.
        </div>
      </section>
    </main>
  );
}
