"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/form";
import { createProductionPlan, estimatePlan, type PlanEstimate } from "@/app/actions/production";

type Product = { id: number; code: string; name: string; hasRecipe: boolean };
type Line = { key: number; productId: string; plannedQty: string };

export function PlanForm({ products, staff, minDate, defaultDate }: { products: Product[]; staff: { id: number; fullName: string }[]; minDate: string; defaultDate: string }) {
  const router = useRouter();
  const [date, setDate] = useState(defaultDate);
  const [lines, setLines] = useState<Line[]>([{ key: 0, productId: "", plannedQty: "" }]);
  const [estimate, setEstimate] = useState<PlanEstimate | null>(null);
  const [pending, start] = useTransition();
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  useEffect(() => {
    const t = setTimeout(() => {
      start(async () => setEstimate(await estimatePlan(lines.map((l) => ({ productId: Number(l.productId), plannedQty: Number(l.plannedQty) })))));
    }, 300);
    return () => clearTimeout(t);
  }, [lines]);

  return (
    <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
      <ActionForm action={createProductionPlan} className="card card-pad space-y-4" onSuccess={() => router.push(`/production?date=${date}`)}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><span className="label">Production date</span><input name="productionDate" type="date" className="input" min={minDate} value={date} onChange={(e) => setDate(e.target.value)} required /></label>
          <label className="block">
            <span className="label">Responsible staff</span>
            <select name="responsibleId" className="input" defaultValue="" required>
              <option value="" disabled>Select…</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
            </select>
          </label>
        </div>
        <div>
          <span className="label">Products and target quantities</span>
          <div className="space-y-2">
            {lines.map((l) => (
              <div key={l.key} className="flex gap-2">
                <select className="input flex-1" value={l.productId} onChange={(e) => update(l.key, { productId: e.target.value })} required aria-label="Product">
                  <option value="" disabled>Select product…</option>
                  {products.map((p) => <option key={p.id} value={p.id} disabled={!p.hasRecipe}>{p.code} · {p.name}{p.hasRecipe ? "" : " (no recipe)"}</option>)}
                </select>
                <input className="input w-32" type="number" min="1" step="1" placeholder="Target qty" value={l.plannedQty} onChange={(e) => update(l.key, { plannedQty: e.target.value })} required aria-label="Target quantity" />
                <button type="button" className="btn-secondary btn-sm" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Remove">✕</button>
              </div>
            ))}
          </div>
          <button type="button" className="btn-secondary btn-sm mt-2" onClick={() => setLines((ls) => [...ls, { key: Date.now(), productId: "", plannedQty: "" }])}>+ Add product</button>
        </div>
        <input type="hidden" name="lines" value={JSON.stringify(lines.map(({ productId, plannedQty }) => ({ productId, plannedQty })))} />
        {estimate?.hasShortfall && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
            <strong>Insufficient stock warning:</strong> some ingredients are short for this plan. You can still save the plan, but batches cannot be finalised until stock is available.
          </div>
        )}
        <SubmitButton>Add to production plan</SubmitButton>
      </ActionForm>
      <div className="card">
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3">
          <h2 className="font-semibold">Estimated ingredient requirements</h2>
          {pending && <span className="text-xs text-stone-500">Calculating…</span>}
        </div>
        {!estimate || estimate.requirements.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-stone-500">Choose products and quantities to see the ingredients needed.</p>
        ) : (
          <table className="table">
            <thead><tr><th>Ingredient</th><th className="text-right">Required</th><th className="text-right">Usable stock</th><th>Status</th></tr></thead>
            <tbody>
              {estimate.requirements.map((r) => (
                <tr key={r.ingredientId} className={r.shortfall > 0 ? "bg-red-50" : ""}>
                  <td>{r.name}</td>
                  <td className="text-right">{r.required} {r.unit}</td>
                  <td className="text-right">{r.available} {r.unit}</td>
                  <td>{r.shortfall > 0 ? <span className="text-xs font-semibold text-red-700">Short by {r.shortfall} {r.unit}</span> : <span className="text-xs text-emerald-700">✓ Sufficient</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
