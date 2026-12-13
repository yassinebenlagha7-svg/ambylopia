import { useState } from "react";
import { FlaskConical, Glasses, Receipt } from "lucide-react";
import { api, LOCAL, type Subscription, type User } from "../api";
import { PlanCards } from "../components/PlanCards";
import {
  Banner,
  Card,
  Dialog,
  Empty,
  Loading,
  PageHead,
} from "../components/ui";
import { useResource } from "../hooks";
import { money, planById, STARTER_KITS, type Plan } from "../plans";

type Checkout =
  | { kind: "plan"; plan: Plan }
  | { kind: "kit"; kit: (typeof STARTER_KITS)[number]; quantity: number };

/** Sandbox checkout: no card fields, no provider, no charge. */
function CheckoutDialog({
  checkout,
  busy,
  onPay,
  onClose,
}: {
  checkout: Checkout;
  busy: boolean;
  onPay: (success: boolean) => void;
  onClose: () => void;
}) {
  const total =
    checkout.kind === "plan"
      ? checkout.plan.price
      : checkout.kit.price * checkout.quantity;
  const item =
    checkout.kind === "plan"
      ? `${checkout.plan.title} plan`
      : `${checkout.kit.title} × ${checkout.quantity}`;
  return (
    <Dialog title="Sandbox checkout" onClose={onClose}>
      <div className="sandbox-note">
        <FlaskConical size={18} aria-hidden="true" />
        <span>
          Test mode. No card details are collected, no payment provider is
          contacted and nothing is charged.
        </span>
      </div>
      <table className="summary">
        <tbody>
          <tr>
            <th scope="row">{item}</th>
            <td>{money(total)}</td>
          </tr>
          <tr>
            <th scope="row">Billing</th>
            <td>
              {checkout.kind === "plan"
                ? "Monthly, cancel any time"
                : "One-off"}
            </td>
          </tr>
        </tbody>
      </table>
      <div className="row">
        <button className="btn" disabled={busy} onClick={() => onPay(true)}>
          Simulate successful payment
        </button>
        <button
          className="btn secondary"
          disabled={busy}
          onClick={() => onPay(false)}
        >
          Simulate declined payment
        </button>
      </div>
    </Dialog>
  );
}

export default function Plans({
  user,
  onAccountChanged,
}: {
  user: User;
  onAccountChanged: () => void;
}) {
  const { data, error, setData } = useResource<Subscription>("/subscription");
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  if (error) return <Banner kind="error">{error}</Banner>;
  if (!data) return <Loading />;
  const audience = user.role === "clinician" ? "clinic" : "family";
  const active = data.status === "active" ? data.plan : null;

  async function act(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMessage("");
    setFailure("");
    try {
      await fn();
      setMessage(done);
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setData(await api<Subscription>("/subscription"));
      onAccountChanged();
      setBusy(false);
      setCheckout(null);
    }
  }

  return (
    <>
      <PageHead
        eyebrow="Plans and billing"
        title={audience === "clinic" ? "Clinic plan" : "Family plans"}
        lead={`Current: ${active ? planById(active)?.title : "no active plan"} (${data.status}). All payments here are sandbox simulations.`}
      />
      {message && <Banner kind="success">{message}</Banner>}
      {failure && <Banner kind="warn">{failure}</Banner>}
      <PlanCards
        current={active}
        audience={LOCAL ? audience : undefined}
        action={(p) => (
          <button
            className={`btn ${active === p.id ? "secondary" : ""}`}
            disabled={active === p.id || busy}
            onClick={() => setCheckout({ kind: "plan", plan: p })}
          >
            {active === p.id ? "Active" : `Choose ${p.title}`}
          </button>
        )}
      />
      {active && (
        <div className="section">
          <button
            className="btn ghost"
            disabled={busy}
            onClick={() =>
              void act(
                () => api("/subscription", "DELETE"),
                "Plan cancelled (sandbox). Paid features are locked until you choose a plan again.",
              )
            }
          >
            Cancel plan
          </button>
        </div>
      )}
      {LOCAL && (
        <>
          <Card
            className="section"
            title={
              <>
                <Glasses size={18} aria-hidden="true" /> Starter Kit
              </>
            }
            description="Optional red/blue glasses for families. Sandbox order: nothing is shipped."
          >
            <div className="grid cols-2">
              {STARTER_KITS.map((k) => (
                <div key={k.id} className="kit">
                  <div className="row between">
                    <strong>{k.title}</strong>
                    <span className="price small-price">{money(k.price)}</span>
                  </div>
                  <ul className="small muted">
                    {k.contents.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                  <div className="row">
                    <label className="field" style={{ width: 90 }}>
                      Quantity
                      <select
                        value={quantity}
                        onChange={(e) => setQuantity(Number(e.target.value))}
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      className="btn secondary"
                      style={{ alignSelf: "end" }}
                      onClick={() =>
                        setCheckout({ kind: "kit", kit: k, quantity })
                      }
                    >
                      Order (sandbox)
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <Card
            className="section"
            title={
              <>
                <Receipt size={18} aria-hidden="true" /> Billing history
              </>
            }
            description="Sandbox receipts. SBX numbers are not real invoices."
          >
            {data.invoices?.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Receipt</th>
                      <th>Item</th>
                      <th>Amount</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.invoices.map((i) => (
                      <tr key={i.id}>
                        <td>{new Date(i.created_at).toLocaleDateString()}</td>
                        <td>
                          <code>{i.id}</code>
                        </td>
                        <td>{i.item}</td>
                        <td>{money(i.amount)}</td>
                        <td>
                          <span
                            className={`badge ${i.status === "paid" ? "good" : "warn"}`}
                          >
                            {i.status === "paid"
                              ? "Paid (sandbox)"
                              : "Declined (sandbox)"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty icon={Receipt} title="No sandbox payments yet" />
            )}
          </Card>
        </>
      )}
      {checkout && (
        <CheckoutDialog
          checkout={checkout}
          busy={busy}
          onClose={() => setCheckout(null)}
          onPay={(success) =>
            void act(
              () =>
                checkout.kind === "plan"
                  ? api("/subscription", "POST", {
                      plan: checkout.plan.id,
                      simulate_success: success,
                    })
                  : api("/starter-kit/orders", "POST", {
                      kit: checkout.kit.id,
                      quantity: checkout.quantity,
                      simulate_success: success,
                    }),
              checkout.kind === "plan"
                ? `${checkout.plan.title} plan active (sandbox).`
                : "Starter Kit order recorded (sandbox). Nothing will be shipped.",
            )
          }
        />
      )}
    </>
  );
}
