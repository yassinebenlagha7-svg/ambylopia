import { useEffect, useState } from "react";
import {
  ArrowRight,
  Camera,
  Glasses,
  LineChart,
  ShieldCheck,
} from "lucide-react";
import { api, setCsrf, type AuthConfig, type User } from "../api";
import { PrivacyNotice } from "../components/PrivacyNotice";
import { Banner, Brand, Dialog } from "../components/ui";

const DEMO_ACCOUNTS = [
  ["demo-parent", "Parent · family dashboard"],
  ["demo-child", "Child · play space"],
  ["demo-clinician", "Clinician · assigned families"],
  ["demo-admin", "Administrator · operations"],
] as const;

type Mode = "signin" | "register";

export default function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [mode, setMode] = useState<Mode>("signin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [showNotice, setShowNotice] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  useEffect(() => {
    api<AuthConfig>("/auth/config")
      .then(setConfig)
      .catch(() => setConfig({ registration: false, privacy_version: "" }));
  }, []);
  const registering = mode === "register";
  const submit = async () => {
    setError("");
    if (registering && password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const user = registering
        ? await api<User>("/auth/register", "POST", {
            username,
            password,
            privacy_version: config?.privacy_version,
            accept_privacy: accepted,
          })
        : await api<User>("/auth/login", "POST", { username, password });
      setCsrf(user.csrf);
      onLogin(user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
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
        <span className="eyebrow">
          {registering ? "New family" : "Welcome back"}
        </span>
        <h2 style={{ fontSize: "1.7rem", marginBottom: 16 }}>
          {registering ? "Create a parent account" : "Sign in to your space"}
        </h2>
        {config?.registration && (
          <div
            className="segmented"
            role="group"
            aria-label="Account mode"
            style={{ marginBottom: 16 }}
          >
            <button
              type="button"
              aria-pressed={!registering}
              onClick={() => setMode("signin")}
            >
              Sign in
            </button>
            <button
              type="button"
              aria-pressed={registering}
              onClick={() => setMode("register")}
            >
              Create account
            </button>
          </div>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="field" style={{ display: "grid", gap: 6 }}>
            <label
              htmlFor="username"
              style={{ fontWeight: 600, fontSize: "0.9rem" }}
            >
              Username
            </label>
            <input
              id="username"
              autoComplete="username"
              value={username}
              required
              minLength={3}
              maxLength={64}
              pattern="[a-z0-9_\-]+"
              aria-describedby="username-hint"
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
            />
            <small id="username-hint" className="muted">
              {registering
                ? "Lowercase letters, numbers, - or _. Do not use your real name."
                : "Your username, or a demo account below."}
            </small>
          </div>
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
              autoComplete={registering ? "new-password" : "current-password"}
              value={password}
              minLength={registering ? 10 : 8}
              maxLength={128}
              required
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {registering ? (
            <>
              <div className="field" style={{ display: "grid", gap: 6 }}>
                <label
                  htmlFor="confirm"
                  style={{ fontWeight: 600, fontSize: "0.9rem" }}
                >
                  Repeat password
                </label>
                <input
                  id="confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  minLength={10}
                  maxLength={128}
                  required
                  onChange={(e) => setConfirm(e.target.value)}
                />
                <small className="muted">At least 10 characters.</small>
              </div>
              <label
                className="check"
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "flex-start",
                  margin: "4px 0 12px",
                }}
              >
                <input
                  type="checkbox"
                  checked={accepted}
                  required
                  onChange={(e) => setAccepted(e.target.checked)}
                />
                <span>
                  I have read the{" "}
                  <button
                    type="button"
                    className="link"
                    onClick={() => setShowNotice(true)}
                  >
                    privacy notice
                  </button>{" "}
                  and agree to the processing it describes.
                </span>
              </label>
            </>
          ) : (
            <div className="field" style={{ display: "grid", gap: 6 }}>
              <label
                htmlFor="demo"
                style={{ fontWeight: 600, fontSize: "0.9rem" }}
              >
                Or try a demo account
              </label>
              <select
                id="demo"
                value=""
                onChange={(e) => e.target.value && setUsername(e.target.value)}
              >
                <option value="">Choose a demo role…</option>
                {DEMO_ACCOUNTS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <small className="muted">
                Demo accounts use the shared password given by the project team.
              </small>
            </div>
          )}
          {error && <Banner kind="error">{error}</Banner>}
          <button className="btn big" disabled={busy}>
            {busy
              ? registering
                ? "Creating account…"
                : "Signing in…"
              : registering
                ? "Create account"
                : "Sign in"}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </form>
        <div
          className="row muted small"
          style={{
            marginTop: 20,
            flexWrap: "nowrap",
            alignItems: "flex-start",
          }}
        >
          <ShieldCheck
            size={16}
            aria-hidden="true"
            style={{ flexShrink: 0, marginTop: 2 }}
          />
          <span>
            Never enter real names or health information. Payments are
            simulated.{" "}
            <button
              type="button"
              className="link"
              onClick={() => setShowNotice(true)}
            >
              Privacy notice
            </button>
          </span>
        </div>
      </section>
      {showNotice && (
        <Dialog title="Privacy notice" onClose={() => setShowNotice(false)}>
          <PrivacyNotice version={config?.privacy_version ?? ""} />
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button className="btn" onClick={() => setShowNotice(false)}>
              Close
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
