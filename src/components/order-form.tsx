"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/form";
import type { ActionResult } from "@/lib/action";

type Product = { id: number; code: string; name: string; price: number; category: string; trackStock: boolean; stockQty: number };
type Line = { key: number; productId: string; quantity: string };
type Action = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

export function OrderForm({
  action, products, customers, minDate, redirectBase, mode,
}: {
  action: Action;
  products: Product[];
  customers?: { id: number; fullName: string; phone: string }[];
  minDate: string;
  /** After success the browser goes to redirectBase + new order id. */
  redirectBase: string;
  mode: "staff" | "customer";
}) {
  const router = useRouter();
  const [customerMode, setCustomerMode] = useState<"existing" | "new">("existing");
  const [lines, setLines] = useState<Line[]>([{ key: 0, productId: "", quantity: "1" }]);
  const [special, setSpecial] = useState(false);
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const forcedSpecial = lines.some((l) => products.find((p) => String(p.id) === l.productId)?.trackStock === false);
  const isSpecial = special || forcedSpecial;
  const total = useMemo(
    () => lines.reduce((s, l) => s + (products.find((p) => String(p.id) === l.productId)?.price ?? 0) * (Number(l.quantity) || 0), 0),
    [lines, products],
  );
  const grouped = useMemo(() => {
    const m = new Map<string, Product[]>();
    for (const p of products) m.set(p.category, [...(m.get(p.category) ?? []), p]);
    return [...m];
  }, [products]);

  return (
    <ActionForm action={action} className="space-y-6" onSuccess={(r) => r.id && router.push(`${redirectBase}${r.id}`)}>
      {mode === "staff" && customers && (
        <fieldset className="space-y-3">
          <legend className="label">Customer</legend>
          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-1.5"><input type="radio" name="customerMode" value="existing" checked={customerMode === "existing"} onChange={() => setCustomerMode("existing")} /> Existing customer</label>
            <label className="flex items-center gap-1.5"><input type="radio" name="customerMode" value="new" checked={customerMode === "new"} onChange={() => setCustomerMode("new")} /> New customer</label>
          </div>
          {customerMode === "existing" ? (
            <select name="customerId" className="input max-w-md" defaultValue="" required>
              <option value="" disabled>Select customer…</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.fullName} · {c.phone}</option>)}
            </select>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              <input name="newName" className="input" placeholder="Full name" required />
              <input name="newPhone" className="input" placeholder="Phone" required />
              <input name="newEmail" type="email" className="input" placeholder="Email (optional)" />
            </div>
          )}
        </fieldset>
      )}

      <div>
        <span className="label">Items</span>
        <div className="space-y-2">
          {lines.map((l) => {
            const p = products.find((x) => String(x.id) === l.productId);
            return (
              <div key={l.key} className="flex flex-wrap items-center gap-2">
                <select className="input min-w-64 flex-1" value={l.productId} onChange={(e) => update(l.key, { productId: e.target.value })} required aria-label="Product">
                  <option value="" disabled>Select product…</option>
                  {grouped.map(([cat, ps]) => (
                    <optgroup key={cat} label={cat}>
                      {ps.map((x) => <option key={x.id} value={x.id}>{x.name} — MVR {x.price.toFixed(2)}</option>)}
                    </optgroup>
                  ))}
                </select>
                <input className="input w-24" type="number" min="1" step="1" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} required aria-label="Quantity" />
                <span className="w-28 text-right text-sm font-medium">{p ? `MVR ${(p.price * (Number(l.quantity) || 0)).toFixed(2)}` : ""}</span>
                <button type="button" className="btn-secondary btn-sm" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Remove item">✕</button>
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex items-center justify-between">
          <button type="button" className="btn-secondary btn-sm" onClick={() => setLines((ls) => [...ls, { key: Date.now(), productId: "", quantity: "1" }])}>+ Add item</button>
          <div className="text-lg font-bold">Total: MVR {total.toFixed(2)}</div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block"><span className="label">Collection date</span><input name="collectionDate" type="date" min={minDate} className="input" required /></label>
        <label className="block"><span className="label">Collection time</span><input name="collectionTime" type="time" min="06:00" max="21:00" className="input" required /></label>
        <label className="block"><span className="label">Collection details</span><input name="collectionDetails" className="input" placeholder="e.g. Side entrance" /></label>
      </div>

      <fieldset className="rounded-lg border border-stone-200 p-4">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="isSpecial" checked={isSpecial} disabled={forcedSpecial} onChange={(e) => setSpecial(e.target.checked)} />
          Special / customised order {forcedSpecial && <span className="text-xs font-normal text-stone-500">(required for made-to-order items)</span>}
        </label>
        {forcedSpecial && <input type="hidden" name="isSpecial" value="on" />}
        {isSpecial && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="label">Size</span><input name="cakeSize" className="input" placeholder="e.g. 2 kg round, two tiers" required /></label>
            <label className="block"><span className="label">Flavour</span><input name="flavour" className="input" placeholder="e.g. Chocolate" required /></label>
            <label className="block sm:col-span-2"><span className="label">Design notes</span><textarea name="designNotes" rows={2} className="input" placeholder="Colours, message, decorations…" required /></label>
          </div>
        )}
        <label className="mt-3 block"><span className="label">Customer instructions</span><textarea name="specialInstructions" rows={2} className="input" placeholder="Allergies, packaging, anything else" /></label>
      </fieldset>

      <input type="hidden" name="lines" value={JSON.stringify(lines.map(({ productId, quantity }) => ({ productId, quantity })))} />
      <SubmitButton pendingText="Placing order…">{mode === "customer" ? "Place order" : "Create order"}</SubmitButton>
      {mode === "customer" && <p className="text-xs text-stone-500">Payment is made at the bakery on collection. You can track the status of your order online.</p>}
    </ActionForm>
  );
}
