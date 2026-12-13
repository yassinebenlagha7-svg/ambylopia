import { Check } from "lucide-react";
import { useState } from "react";
import { api, type Subscription } from "../api";
import { Banner, Card, Loading, PageHead } from "../components/ui";
import { useResource } from "../hooks";

const PLANS = [
  {
    id: "basic",
    title: "Basic",
    price: "Free",
    features: ["All five games", "Family dashboard", "One-click data export"],
  },
  {
    id: "premium",
    title: "Premium",
    price: "€6 / mo",
    features: [
      "Everything in Basic",
      "Printable session reports",
      "Up to five profiles",
    ],
  },
  {
    id: "clinic",
    title: "Clinic",
    price: "Custom",
    features: [
      "Clinician caseload view",
      "Contrast parameter control",
      "Assigned families",
    ],
  },
] as const;

export default function Plans() {
  const { data, error, setData } = useResource<Subscription>("/subscription");
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  if (error) return <Banner kind="error">{error}</Banner>;
  if (!data) return <Loading />;
  const act = async (
    action: () => Promise<Subscription | void>,
    done: string,
  ) => {
    setMessage("");
    setFailure("");
    try {
      await action();
      setData(await api<Subscription>("/subscription"));
      setMessage(done);
    } catch (e) {
      setFailure((e as Error).message);
    }
  };
  return (
    <>
      <PageHead
        eyebrow="Business model demo"
        title="Plans"
        lead="Every payment here is simulated. No card details are collected and no money moves."
      />
      {message && <Banner kind="success">{message}</Banner>}
      {failure && <Banner kind="warn">{failure}</Banner>}
      <div className="grid cols-3">
        {PLANS.map((p) => {
          const current = data.plan === p.id && data.status === "active";
          return (
            <Card key={p.id} className={`plan ${current ? "current" : ""}`}>
              <div className="row between">
                <h2>{p.title}</h2>
                {current && <span className="badge good">Current</span>}
              </div>
              <div className="price">{p.price}</div>
              <ul>
                {p.features.map((f) => (
                  <li key={f}>
                    <Check size={16} aria-hidden="true" /> {f}
                  </li>
                ))}
              </ul>
              <button
                className="btn"
                style={{ marginTop: 16 }}
                disabled={current}
                onClick={() =>
                  void act(
                    () => api("/subscription", "POST", { plan: p.id }),
                    `Switched to ${p.title} (simulated).`,
                  )
                }
              >
                {current ? "Active" : `Choose ${p.title}`}
              </button>
            </Card>
          );
        })}
      </div>
      <Card
        title="Test the payment flow"
        className="section"
        description={`Status: ${data.status}`}
      >
        <div className="row">
          <button
            className="btn secondary"
            onClick={() =>
              void act(
                () =>
                  api("/subscription", "POST", {
                    plan: "premium",
                    simulate_success: false,
                  }),
                "",
              )
            }
          >
            Simulate a declined payment
          </button>
          <button
            className="btn secondary"
            onClick={() =>
              void act(
                () => api("/subscription", "DELETE"),
                "Plan cancelled (simulated).",
              )
            }
          >
            Cancel plan
          </button>
        </div>
      </Card>
    </>
  );
}
