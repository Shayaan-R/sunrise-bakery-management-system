"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { completeBatch } from "@/app/actions/production";
import type { Requirement } from "@/lib/stock";

/** Production staff record what was actually made, what was wasted and the ingredients used. */
export function CompleteForm({ batchId, plannedQty, requirements }: { batchId: number; plannedQty: number; requirements: Requirement[] }) {
  const [usage, setUsage] = useState(requirements.map((r) => ({ ingredientId: r.ingredientId, quantity: String(r.required) })));
  return (
    <ActionForm action={completeBatch}>
      <input type="hidden" name="id" value={batchId} />
      <FieldGroup>
        <div className="grid grid-cols-2 gap-4">
          <Field><FieldLabel htmlFor="actualQty">Quantity produced</FieldLabel><Input id="actualQty" name="actualQty" type="number" min="0" step="1" defaultValue={plannedQty} required /></Field>
          <Field><FieldLabel htmlFor="wasteQty">Damaged or wasted</FieldLabel><Input id="wasteQty" name="wasteQty" type="number" min="0" step="1" defaultValue={0} required /></Field>
        </div>
        <FieldSet>
          <FieldLegend variant="label">Ingredients used</FieldLegend>
          <div className="flex flex-col gap-2">
            {requirements.map((r, i) => (
              <div key={r.ingredientId} className="flex items-center gap-2 text-sm">
                <span className="flex-1">{r.name}</span>
                <Input
                  className={cn("w-28", Number(usage[i].quantity) > r.available && "border-destructive bg-red-50")}
                  type="number" step="0.001" min="0" value={usage[i].quantity} aria-label={`${r.name} used`}
                  onChange={(e) => setUsage((u) => u.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} required
                />
                <span className="w-8 text-xs text-muted-foreground">{r.unit}</span>
              </div>
            ))}
          </div>
        </FieldSet>
        <input type="hidden" name="usage" value={JSON.stringify(usage)} />
        <div><SubmitButton>Finalise batch</SubmitButton></div>
      </FieldGroup>
    </ActionForm>
  );
}
