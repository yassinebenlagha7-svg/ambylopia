import { useEffect, useRef, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import type { Profile } from "../api";

export const avatars: Record<string, string> = {
  fox: "🦊",
  owl: "🦉",
  bear: "🐻",
  cat: "🐱",
  panda: "🐼",
};

export function BrandMark({ size = 22 }: { size?: number }) {
  // Two overlapping discs: the red and cyan channels of anaglyph glasses.
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="12" r="6.5" fill="#ff3b3b" opacity="0.9" />
      <circle
        cx="15"
        cy="12"
        r="6.5"
        fill="#00d8f0"
        opacity="0.9"
        style={{ mixBlendMode: "screen" }}
      />
    </svg>
  );
}

export function Brand({ tagline = true }: { tagline?: boolean }) {
  return (
    <a className="brand" href="#/dashboard">
      <span className="brand-mark">
        <BrandMark />
      </span>
      <span>
        AmblyPlay
        {tagline && <small>Binocular play, measured</small>}
      </span>
    </a>
  );
}

export function PageHead({
  eyebrow,
  title,
  lead,
  actions,
}: {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {lead && <p className="muted">{lead}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
  );
}

export function Card({
  title,
  description,
  action,
  children,
  className = "",
}: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <div className="card-head">
          <div>
            {title && <h2>{title}</h2>}
            {description && <p>{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  unit,
  note,
  icon: Icon,
  meter,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  note?: ReactNode;
  icon: LucideIcon;
  meter?: number;
}) {
  return (
    <div className="card stat">
      <span className="stat-label">
        <Icon size={16} aria-hidden="true" />
        {label}
      </span>
      <span className="stat-value">
        {value}
        {unit && <small>{unit}</small>}
      </span>
      {meter !== undefined && (
        <div
          className="meter"
          role="meter"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(meter)}
        >
          <span style={{ width: `${Math.min(100, Math.max(0, meter))}%` }} />
        </div>
      )}
      {note && <span className="stat-note">{note}</span>}
    </div>
  );
}

export function Banner({
  kind,
  children,
}: {
  kind: "error" | "success" | "info" | "warn";
  children: ReactNode;
}) {
  const Icon =
    kind === "error" || kind === "warn"
      ? AlertCircle
      : kind === "success"
        ? CheckCircle2
        : Info;
  return (
    <div
      className={`banner ${kind}`}
      role={kind === "error" ? "alert" : "status"}
    >
      <Icon
        size={18}
        aria-hidden="true"
        style={{ flex: "none", marginTop: 2 }}
      />
      <div>{children}</div>
    </div>
  );
}

export function Empty({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <Icon size={28} aria-hidden="true" />
      <strong>{title}</strong>
      {children && <p className="small">{children}</p>}
    </div>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div
      className="row"
      role="status"
      style={{ padding: 24, justifyContent: "center" }}
    >
      <span className="spinner" aria-hidden="true" />
      <span className="muted">{label}</span>
    </div>
  );
}

export function ProfilePicker({
  profiles,
  selected,
  onChange,
}: {
  profiles: Profile[];
  selected: string;
  onChange: (id: string) => void;
}) {
  if (profiles.length < 2) return null;
  return (
    <div
      className="profile-picker"
      role="group"
      aria-label="Choose an explorer"
    >
      {profiles.map((p) => (
        <button
          key={p.id}
          type="button"
          className="profile-chip"
          aria-pressed={p.id === selected}
          onClick={() => onChange(p.id)}
        >
          <span className="emoji" aria-hidden="true">
            {avatars[p.avatar] ?? "⭐"}
          </span>
          {p.nickname}
        </button>
      ))}
    </div>
  );
}

/** Modal dialog with focus trap, Escape to close, and focus restore. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const focusable = () =>
      Array.from(
        ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), select, input, a[href], [tabindex="0"]',
        ) ?? [],
      );
    focusable()[0]?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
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
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="dialog-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        className="card dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
      >
        <h2 id="dialog-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export const percent = (value: number | null | undefined) =>
  value === null || value === undefined ? "—" : `${Math.round(value * 100)}%`;

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
