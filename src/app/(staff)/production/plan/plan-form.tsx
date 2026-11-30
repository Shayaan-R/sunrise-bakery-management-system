"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Plus, X } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Indicator } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createProductionPlan, estimatePlan, type PlanEstimate } from "@/app/actions/production";

type Product = { id: number; code: string; name: string };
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
    <div className="grid items-start gap-6 xl:grid-cols-[1.1fr_1fr]">
      <Card>
        <CardHeader><CardTitle>Plan</CardTitle><CardDescription>Choose the products and how many of each to bake</CardDescription></CardHeader>
        <CardContent>
          <ActionForm action={createProductionPlan} onSuccess={() => router.push(`/production?date=${date}`)}>
            <FieldGroup>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="productionDate">Production date</FieldLabel>
                  <Input id="productionDate" name="productionDate" type="date" min={minDate} value={date} onChange={(e) => setDate(e.target.value)} required />
                </Field>
                <Field>
                  <FieldLabel htmlFor="responsibleId">Responsible staff member</FieldLabel>
                  <NativeSelect id="responsibleId" name="responsibleId" className="w-full" defaultValue="" required>
                    <NativeSelectOption value="" disabled>Choose a person</NativeSelectOption>
                    {staff.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.fullName}</NativeSelectOption>)}
                  </NativeSelect>
                </Field>
              </div>
              <FieldSet>
                <FieldLegend variant="label">Products and target quantities</FieldLegend>
                <div className="flex flex-col gap-2">
                  {lines.map((l) => (
                    <div key={l.key} className="flex items-center gap-2">
                      <NativeSelect className="min-w-0 flex-1" value={l.productId} onChange={(e) => update(l.key, { productId: e.target.value })} required aria-label="Product">
                        <NativeSelectOption value="" disabled>Choose a product</NativeSelectOption>
                        {products.map((p) => <NativeSelectOption key={p.id} value={p.id}>{p.code} {p.name}</NativeSelectOption>)}
                      </NativeSelect>
                      <Input className="w-32" type="number" min="1" step="1" placeholder="Target" value={l.plannedQty} onChange={(e) => update(l.key, { plannedQty: e.target.value })} required aria-label="Target quantity" />
                      <Button type="button" variant="ghost" size="icon-sm" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Remove product"><X /></Button>
                    </div>
                  ))}
                </div>
                <div><Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, { key: Date.now(), productId: "", plannedQty: "" }])}><Plus data-icon="inline-start" />Add product</Button></div>
              </FieldSet>
              <input type="hidden" name="lines" value={JSON.stringify(lines.map(({ productId, plannedQty }) => ({ productId, plannedQty })))} />
              {estimate?.hasShortfall && (
                <Alert variant="destructive" data-testid="shortfall-warning">
                  <CircleAlert />
                  <AlertTitle>Not enough stock for this plan</AlertTitle>
                  <AlertDescription>You can still save the plan, but a batch can’t be finalised until its ingredients are in stock.</AlertDescription>
                </Alert>
              )}
              <div><SubmitButton>Add to production plan</SubmitButton></div>
            </FieldGroup>
          </ActionForm>
        </CardContent>
      </Card>
      <Card className="gap-0 pb-0">
        <CardHeader className="pb-4">
          <CardTitle>Estimated ingredients</CardTitle>
          <CardDescription>Worked out from each product’s recipe, compared with usable stock</CardDescription>
          {pending && <CardAction><Spinner /></CardAction>}
        </CardHeader>
        {!estimate || estimate.requirements.length === 0 ? (
          <p className="px-6 pb-8 text-sm text-muted-foreground">Choose products and quantities to see what they need.</p>
        ) : (
          <Table>
            <TableHeader><TableRow><TableHead className="pl-6">Ingredient</TableHead><TableHead className="text-right">Needed</TableHead><TableHead className="text-right">Usable stock</TableHead><TableHead className="pr-6">Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {estimate.requirements.map((r) => (
                <TableRow key={r.ingredientId} className={r.shortfall > 0 ? "bg-red-50 hover:bg-red-50" : ""}>
                  <TableCell className="pl-6">{r.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.required} {r.unit}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.available} {r.unit}</TableCell>
                  <TableCell className="pr-6">{r.shortfall > 0 ? <Indicator tone="bad">Short by {r.shortfall} {r.unit}</Indicator> : <Indicator tone="good">Enough</Indicator>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
