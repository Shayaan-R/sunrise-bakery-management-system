"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/form";
import { recordDelivery } from "@/app/actions/inventory";

type Opt = { id: number; name: string; unit?: string; supplierId?: number | null; code?: string };
type Line = { key: number; ingredientId: string; batchNumber: string; quantity: string; expiryDate: string };

export function DeliveryForm({ suppliers, ingredients, today }: { suppliers: Opt[]; ingredients: Opt[]; today: string }) {
  const router = useRouter();
  const [supplierId, setSupplierId] = useState("");
  const [lines, setLines] = useState<Line[]>([{ key: 1, ingredientId: "", batchNumber: "", quantity: "", expiryDate: "" }]);
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const sorted = [...ingredients].sort((a, b) => Number(b.supplierId === Number(supplierId)) - Number(a.supplierId === Number(supplierId)));

  return (
    <ActionForm action={recordDelivery} className="space-y-5" onSuccess={() => router.push("/deliveries")}>
      <div className="grid gap-4 sm:grid-cols-4">
        <label className="block sm:col-span-2">
          <span className="label">Supplier</span>
          <select name="supplierId" className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
            <option value="" disabled>Select supplier…</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="block"><span className="label">Delivery date</span><input name="deliveryDate" type="date" className="input" defaultValue={today} max={today} required /></label>
        <label className="block"><span className="label">Supplier invoice / ref</span><input name="supplierReference" className="input" /></label>
      </div>
      <div className="overflow-x-auto rounded-lg border border-stone-200">
        <table className="table">
          <thead><tr><th className="w-[34%]">Ingredient</th><th>Batch number</th><th>Quantity</th><th>Expiry date</th><th /></tr></thead>
          <tbody>
            {lines.map((l) => {
              const unit = ingredients.find((i) => String(i.id) === l.ingredientId)?.unit;
              return (
                <tr key={l.key}>
                  <td>
                    <select className="input" value={l.ingredientId} onChange={(e) => update(l.key, { ingredientId: e.target.value })} required aria-label="Ingredient">
                      <option value="" disabled>Select…</option>
                      {sorted.map((i) => <option key={i.id} value={i.id}>{i.code} · {i.name}{supplierId && i.supplierId === Number(supplierId) ? " ★" : ""}</option>)}
                    </select>
                  </td>
                  <td><input className="input" value={l.batchNumber} onChange={(e) => update(l.key, { batchNumber: e.target.value })} required aria-label="Batch number" /></td>
                  <td>
                    <div className="flex items-center gap-1.5">
                      <input className="input" type="number" min="0.001" step="0.001" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} required aria-label="Quantity" />
                      <span className="w-8 text-xs text-stone-500">{unit}</span>
                    </div>
                  </td>
                  <td><input className="input" type="date" min={today} value={l.expiryDate} onChange={(e) => update(l.key, { expiryDate: e.target.value })} aria-label="Expiry date" /></td>
                  <td>{lines.length > 1 && <button type="button" className="btn-secondary btn-sm" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Remove line">✕</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn-secondary" onClick={() => setLines((ls) => [...ls, { key: Date.now(), ingredientId: "", batchNumber: "", quantity: "", expiryDate: "" }])}>+ Add another ingredient</button>
      <label className="block"><span className="label">Notes</span><input name="notes" className="input" placeholder="e.g. Condition on arrival" /></label>
      <input type="hidden" name="lines" value={JSON.stringify(lines.map(({ ingredientId, batchNumber, quantity, expiryDate }) => ({ ingredientId, batchNumber, quantity, expiryDate })))} />
      <div className="flex items-center gap-3">
        <SubmitButton>Record delivery</SubmitButton>
        <span className="text-xs text-stone-500">★ = usual supplier for this ingredient. Stock levels update immediately.</span>
      </div>
    </ActionForm>
  );
}
