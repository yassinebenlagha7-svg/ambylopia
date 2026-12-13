/**
 * Subscription catalogue from the proposal's Business Model Canvas (§6, "Planned
 * revenue streams"). One source of truth for the pricing pages and for
 * feature-based access control in the local backend.
 *
 * All payments are sandbox simulations: no card data is collected, no payment
 * provider is contacted and no money moves.
 */
export type PlanId = "basic" | "premium" | "clinic";
export type Entitlement =
  | "games"
  | "tracking"
  | "advanced-reports"
  | "ai-coach"
  | "caseload"
  | "clinic-export";

export interface Plan {
  id: PlanId;
  title: string;
  price: number;
  cadence: string;
  audience: "family" | "clinic";
  summary: string;
  features: string[];
  entitlements: Entitlement[];
  /** Child profiles per family (family plans) or linked patients (clinic). */
  limit: number;
}

export const PLANS: Plan[] = [
  {
    id: "basic",
    title: "Basic",
    price: 9.99,
    cadence: "per family",
    audience: "family",
    summary: "Interactive dichoptic games and basic progress tracking.",
    features: [
      "All five dichoptic games",
      "Colour calibration and adaptive contrast",
      "Play time, streaks and session history",
      "Progress charts and adherence",
      "Up to 2 child profiles",
    ],
    entitlements: ["games", "tracking"],
    limit: 2,
  },
  {
    id: "premium",
    title: "Premium",
    price: 19.99,
    cadence: "per family",
    audience: "family",
    summary: "Advanced progress reports and AI-assisted personalisation.",
    features: [
      "Everything in Basic",
      "Printable advanced progress reports",
      "AI coach: difficulty, summaries, engagement",
      "Up to 5 child profiles",
    ],
    entitlements: ["games", "tracking", "advanced-reports", "ai-coach"],
    limit: 5,
  },
  {
    id: "clinic",
    title: "Clinic",
    price: 49,
    cadence: "per clinic · annual pricing on request",
    audience: "clinic",
    summary: "Multi-patient access and management for eye-care teams.",
    features: [
      "Caseload overview with adherence",
      "Therapy parameters within safety limits",
      "Performance comparison over time",
      "CSV and printable patient reports",
      "Up to 50 linked patients",
    ],
    entitlements: ["caseload", "advanced-reports", "ai-coach", "clinic-export"],
    limit: 50,
  },
];

/** Clinicians without a Clinic plan may follow one patient (evaluation access). */
export const CLINICIAN_FREE_PATIENTS = 1;

export const STARTER_KITS = [
  {
    id: "kit-single",
    title: "Starter Kit",
    price: 5,
    contents: [
      "1 pair of red/blue cardboard anaglyph glasses",
      "Printed quick-start card",
    ],
  },
  {
    id: "kit-family",
    title: "Family Starter Kit",
    price: 10,
    contents: [
      "2 pairs of red/blue glasses (child and adult sizes)",
      "Printed quick-start and colour-check card",
      "Sticker sheet for daily-goal rewards",
    ],
  },
] as const;

export const planById = (id: string) => PLANS.find((p) => p.id === id);

export const money = (value: number) => `$${value.toFixed(value % 1 ? 2 : 0)}`;
