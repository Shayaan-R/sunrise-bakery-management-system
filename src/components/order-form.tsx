"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import type { ActionResult } from "@/lib/action";

type Product = { id: number; code: string; name: string; price: number; category: string; trackStock: boolean };
type Line = { key: number; productId: string; quantity: string };
type Action = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

/** Order form used by sales staff (with customer details) and by customers in the online shop. */
export function OrderForm({
  action, products, customers, minDate, redirectBase, mode,
}: {
  action: Action;
  products: Product[];
  customers?: { id: number; fullName: string; phone: string }[];
  minDate: string;
  /** After success the browser goes to redirectBase + the new order id. */
  redirectBase: string;
  mode: "staff" | "customer";
}) {
  const router = useRouter();
  const [customerMode, setCustomerMode] = useState<"existing" | "new">("existing");
  const [lines, setLines] = useState<Line[]>([{ key: 0, productId: "", quantity: "1" }]);
  const [special, setSpecial] = useState(false);
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const find = (id: string) => products.find((p) => String(p.id) === id);
  const forcedSpecial = lines.some((l) => find(l.productId)?.trackStock === false);
  const isSpecial = special || forcedSpecial;
  const total = useMemo(() => lines.reduce((s, l) => s + (find(l.productId)?.price ?? 0) * (Number(l.quantity) || 0), 0), [lines]); // eslint-disable-line react-hooks/exhaustive-deps
  const grouped = useMemo(() => {
    const m = new Map<string, Product[]>();
    for (const p of products) m.set(p.category, [...(m.get(p.category) ?? []), p]);
    return [...m];
  }, [products]);

  return (
    <ActionForm action={action} onSuccess={(r) => r.id && router.push(`${redirectBase}${r.id}`)}>
      <FieldGroup>
        {mode === "staff" && customers && (
          <FieldSet>
            <FieldLegend variant="label">Customer</FieldLegend>
            <RadioGroup name="customerMode" value={customerMode} onValueChange={(v) => setCustomerMode(v as "existing" | "new")} className="flex gap-6">
              <Field orientation="horizontal"><RadioGroupItem value="existing" id="cm-existing" /><FieldLabel htmlFor="cm-existing" className="font-normal">Existing customer</FieldLabel></Field>
              <Field orientation="horizontal"><RadioGroupItem value="new" id="cm-new" /><FieldLabel htmlFor="cm-new" className="font-normal">New customer</FieldLabel></Field>
            </RadioGroup>
            {customerMode === "existing" ? (
              <NativeSelect name="customerId" className="w-full max-w-md" defaultValue="" required aria-label="Customer">
                <NativeSelectOption value="" disabled>Choose a customer</NativeSelectOption>
                {customers.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.fullName}, {c.phone}</NativeSelectOption>)}
              </NativeSelect>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                <Input name="newName" placeholder="Full name" aria-label="Customer name" required />
                <Input name="newPhone" placeholder="Contact number" aria-label="Contact number" required />
                <Input name="newEmail" type="email" placeholder="Email (optional)" aria-label="Email" />
              </div>
            )}
          </FieldSet>
        )}

        <FieldSet>
          <FieldLegend variant="label">Items</FieldLegend>
          <div className="flex flex-col gap-2">
            {lines.map((l) => {
              const p = find(l.productId);
              return (
                <div key={l.key} className="flex flex-wrap items-center gap-2">
                  <NativeSelect className="min-w-64 flex-1" value={l.productId} onChange={(e) => update(l.key, { productId: e.target.value })} required aria-label="Product">
                    <NativeSelectOption value="" disabled>Choose a product</NativeSelectOption>
                    {grouped.map(([cat, ps]) => (
                      <NativeSelectOptGroup key={cat} label={cat}>
                        {ps.map((x) => <NativeSelectOption key={x.id} value={x.id}>{x.name}, MVR {x.price.toFixed(2)}</NativeSelectOption>)}
                      </NativeSelectOptGroup>
                    ))}
                  </NativeSelect>
                  <Input className="w-24" type="number" min="1" step="1" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} required aria-label="Quantity" />
                  <span className="w-28 text-right text-sm tabular-nums">{p ? `MVR ${(p.price * (Number(l.quantity) || 0)).toFixed(2)}` : ""}</span>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Remove item"><X /></Button>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between">
            <Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, { key: Date.now(), productId: "", quantity: "1" }])}><Plus data-icon="inline-start" />Add item</Button>
            <div className="text-lg font-semibold tabular-nums" aria-live="polite">Total MVR {total.toFixed(2)}</div>
          </div>
        </FieldSet>

        <Separator />

        <div className="grid gap-4 sm:grid-cols-3">
          <Field><FieldLabel htmlFor="collectionDate">Collection date</FieldLabel><Input id="collectionDate" name="collectionDate" type="date" min={minDate} required /></Field>
          <Field><FieldLabel htmlFor="collectionTime">Collection time</FieldLabel><Input id="collectionTime" name="collectionTime" type="time" required /></Field>
          <Field><FieldLabel htmlFor="collectionDetails">Collection details</FieldLabel><Input id="collectionDetails" name="collectionDetails" placeholder="For example, side entrance" /></Field>
        </div>

        <FieldSet className="rounded-lg border p-4">
          <Field orientation="horizontal">
            <Checkbox id="isSpecial" name="isSpecial" checked={isSpecial} disabled={forcedSpecial} onCheckedChange={(c) => setSpecial(c === true)} />
            <FieldLabel htmlFor="isSpecial">Special or customised order</FieldLabel>
          </Field>
          {forcedSpecial && (
            <>
              <input type="hidden" name="isSpecial" value="on" />
              <FieldDescription>Required for made-to-order items such as custom cakes.</FieldDescription>
            </>
          )}
          {isSpecial && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field><FieldLabel htmlFor="cakeSize">Size</FieldLabel><Input id="cakeSize" name="cakeSize" placeholder="For example, 2 kg round, two tiers" required /></Field>
              <Field><FieldLabel htmlFor="flavour">Flavour</FieldLabel><Input id="flavour" name="flavour" placeholder="For example, chocolate" required /></Field>
              <Field className="sm:col-span-2"><FieldLabel htmlFor="designNotes">Design notes</FieldLabel><Textarea id="designNotes" name="designNotes" rows={2} placeholder="Colours, message, decorations" required /></Field>
            </div>
          )}
          <Field>
            <FieldLabel htmlFor="specialInstructions">Customer instructions</FieldLabel>
            <Textarea id="specialInstructions" name="specialInstructions" rows={2} placeholder="Allergies, packaging or anything else" />
          </Field>
        </FieldSet>

        <input type="hidden" name="lines" value={JSON.stringify(lines.map(({ productId, quantity }) => ({ productId, quantity })))} />
        <Field>
          <div><SubmitButton>{mode === "customer" ? "Place order" : "Create order"}</SubmitButton></div>
          {mode === "customer" && <FieldDescription>You pay at the bakery when you collect. You can follow the order’s status online.</FieldDescription>}
        </Field>
      </FieldGroup>
    </ActionForm>
  );
}
