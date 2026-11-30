"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Star, X } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { recordDelivery } from "@/app/actions/inventory";

type Opt = { id: number; name: string; unit?: string; supplierId?: number | null; code?: string };
type Line = { key: number; ingredientId: string; batchNumber: string; quantity: string; expiryDate: string };
const blank = (key: number): Line => ({ key, ingredientId: "", batchNumber: "", quantity: "", expiryDate: "" });

export function DeliveryForm({ suppliers, ingredients, today }: { suppliers: Opt[]; ingredients: Opt[]; today: string }) {
  const router = useRouter();
  const [supplierId, setSupplierId] = useState("");
  const [lines, setLines] = useState<Line[]>([blank(1)]);
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const usual = (i: Opt) => !!supplierId && i.supplierId === Number(supplierId);
  const sorted = [...ingredients].sort((a, b) => Number(usual(b)) - Number(usual(a)));

  return (
    <ActionForm action={recordDelivery} onSuccess={() => router.push("/deliveries")}>
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="supplierId">Supplier</FieldLabel>
            <NativeSelect id="supplierId" name="supplierId" className="w-full" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
              <NativeSelectOption value="" disabled>Choose a supplier</NativeSelectOption>
              {suppliers.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.name}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="deliveryDate">Delivery date</FieldLabel>
            <Input id="deliveryDate" name="deliveryDate" type="date" defaultValue={today} max={today} required />
          </Field>
        </div>
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader><TableRow><TableHead className="w-[36%] pl-3">Ingredient</TableHead><TableHead>Batch number</TableHead><TableHead>Quantity</TableHead><TableHead>Expiry date</TableHead><TableHead className="w-10" /></TableRow></TableHeader>
            <TableBody>
              {lines.map((l) => {
                const unit = ingredients.find((i) => String(i.id) === l.ingredientId)?.unit;
                return (
                  <TableRow key={l.key} className="hover:bg-transparent">
                    <TableCell className="pl-3">
                      <NativeSelect className="w-full" value={l.ingredientId} onChange={(e) => update(l.key, { ingredientId: e.target.value })} required aria-label="Ingredient">
                        <NativeSelectOption value="" disabled>Choose an ingredient</NativeSelectOption>
                        {sorted.map((i) => <NativeSelectOption key={i.id} value={i.id}>{i.name}{usual(i) ? " (usual supplier)" : ""}</NativeSelectOption>)}
                      </NativeSelect>
                    </TableCell>
                    <TableCell><Input value={l.batchNumber} onChange={(e) => update(l.key, { batchNumber: e.target.value })} required aria-label="Batch number" /></TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Input type="number" min="0.001" step="0.001" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} required aria-label="Quantity" className="w-28" />
                        <span className="w-8 text-xs text-muted-foreground">{unit}</span>
                      </div>
                    </TableCell>
                    <TableCell><Input type="date" min={today} value={l.expiryDate} onChange={(e) => update(l.key, { expiryDate: e.target.value })} aria-label="Expiry date" /></TableCell>
                    <TableCell>
                      {lines.length > 1 && (
                        <Button type="button" variant="ghost" size="icon-sm" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Remove line"><X /></Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, blank(Date.now())])}><Plus data-icon="inline-start" />Add another ingredient</Button>
        </div>
        <input type="hidden" name="lines" value={JSON.stringify(lines.map(({ ingredientId, batchNumber, quantity, expiryDate }) => ({ ingredientId, batchNumber, quantity, expiryDate })))} />
        <Field>
          <div><SubmitButton>Record delivery</SubmitButton></div>
          <FieldDescription className="flex items-center gap-1"><Star className="size-3" />Ingredients from the chosen supplier are listed first. Stock levels update as soon as the delivery is recorded.</FieldDescription>
        </Field>
      </FieldGroup>
    </ActionForm>
  );
}
