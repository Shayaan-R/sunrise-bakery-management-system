"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/form";
import { completeBatch } from "@/app/actions/production";
import type { Requirement } from "@/lib/stock";

export function CompleteForm({ batchId, plannedQty, requirements }: { batchId: number; plannedQty: number; requirements: Requirement[] }) {
  const [usage, setUsage] = useState(requirements.map((r) => ({ ingredientId: r.ingredientId, quantity: String(r.required) })));
  return (
    <ActionForm action={completeBatch} className="space-y-4 p-5">
      <input type="hidden" name="id" value={batchId} />
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="label">Actual quantity produced</span><input name="actualQty" type="number" min="0" step="1" defaultValue={plannedQty} className="input" required /></label>
        <label className="block"><span className="label">Damaged / wasted</span><input name="wasteQty" type="number" min="0" step="1" defaultValue={0} className="input" required /></label>
      </div>
      <div>
        <span className="label">Actual ingredient usage</span>
        <div className="space-y-1.5">
          {requirements.map((r, i) => (
            <div key={r.ingredientId} className="flex items-center gap-2 text-sm">
              <span className="flex-1">{r.name}</span>
              <input
                className={`input w-28 ${Number(usage[i].quantity) > r.available ? "border-red-400 bg-red-50" : ""}`}
                type="number" step="0.001" min="0" value={usage[i].quantity} aria-label={`${r.name} used`}
                onChange={(e) => setUsage((u) => u.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} required
              />
              <span className="w-8 text-xs text-stone-500">{r.unit}</span>
            </div>
          ))}
        </div>
      </div>
      <label className="block"><span className="label">Notes</span><input name="notes" className="input" placeholder="Optional" /></label>
      <input type="hidden" name="usage" value={JSON.stringify(usage)} />
      <SubmitButton pendingText="Finalising…">Finalise batch</SubmitButton>
    </ActionForm>
  );
}
