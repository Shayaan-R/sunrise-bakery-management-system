// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser, can } from "@/lib/auth";
import { fmtDate, fmtDateTime, isoDate, qty } from "@/lib/utils";
import { ProductionService } from "@/services/ProductionService";
import { cancelBatch, completeBatch, startBatch } from "@/app/actions";
import { ActionButton, ActionForm, FormField } from "@/components/forms";
import { PageHeader, Section, StatusBadge } from "@/components/layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("production.view");
  const batch = await prisma.productionBatch.findUnique({
    where: { id: Number((await params).id) || 0 },
    include: { product: true, recipe: true, staff: true, usage: { include: { ingredient: true } } },
  });
  if (!batch) notFound();
  const open = batch.status === "PLANNED" || batch.status === "IN_PROGRESS";
  const requirements = open ? await ProductionService.estimate(prisma, batch.recipeId, batch.plannedQty) : [];
  const short = requirements.filter((r) => r.shortfall > 0);
  const canRecord = can(user.role, "production.record");

  return (
    <>
      <PageHeader title={`Batch ${batch.reference}`} description={`${batch.product.name}, production date ${fmtDate(batch.productionDate)}`}>
        <Button variant="outline" asChild><Link href={`/production?tab=plan&date=${isoDate(batch.productionDate)}`}>Back to plan</Link></Button>
        {batch.status === "PLANNED" && canRecord && <ActionButton action={startBatch} values={{ id: batch.id }} label="Start batch" variant="default" size="default" disabled={short.length > 0} title={short.length > 0 ? "Not enough ingredients to start this batch" : undefined} />}
        {open && can(user.role, "production.plan") && <ActionButton action={cancelBatch} values={{ id: batch.id }} label="Cancel batch" size="default" />}
      </PageHeader>

      <Section title="Batch details">
        <dl className="grid gap-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
          <div><dt className="text-xs font-medium text-muted-foreground">Status</dt><dd className="mt-1"><StatusBadge status={batch.status} /></dd></div>
          <div><dt className="text-xs font-medium text-muted-foreground">Recipe</dt><dd className="mt-1">{batch.recipe.name}</dd></div>
          <div><dt className="text-xs font-medium text-muted-foreground">Responsible staff</dt><dd className="mt-1">{batch.staff.fullName}</dd></div>
          <div><dt className="text-xs font-medium text-muted-foreground">Planned quantity</dt><dd className="mt-1">{batch.plannedQty} units</dd></div>
          <div><dt className="text-xs font-medium text-muted-foreground">Actual quantity</dt><dd className="mt-1">{batch.actualQty === null ? "-" : `${batch.actualQty} units`}</dd></div>
          <div><dt className="text-xs font-medium text-muted-foreground">Damaged or wasted</dt><dd className="mt-1">{batch.status === "COMPLETED" ? `${batch.wasteQty} units` : "-"}</dd></div>
        </dl>
        {batch.completedAt && <p className="mt-4 text-sm text-muted-foreground">Finalised on {fmtDateTime(batch.completedAt)}.</p>}
      </Section>

      {batch.status === "IN_PROGRESS" && canRecord && (
        <Section title="Record output and finalise" description="Enter what was actually produced, what was damaged or wasted, and the ingredients used. Stock is updated when the batch is finalised.">
          <ActionForm action={completeBatch} submitLabel="Finalise batch">
            <input type="hidden" name="batchId" value={batch.id} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField name="actualQty" label="Actual quantity produced (good units)"><Input id="actualQty" name="actualQty" type="number" min="0" step="1" defaultValue={batch.plannedQty} /></FormField>
              <FormField name="wasteQty" label="Damaged or wasted (units)"><Input id="wasteQty" name="wasteQty" type="number" min="0" step="1" defaultValue={0} /></FormField>
            </div>
            <p className="text-sm font-medium">Ingredients used</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {requirements.map((r) => (
                <FormField key={r.ingredientId} name={`usage_${r.ingredientId}`} label={`${r.name} (${r.unit})`} hint={`Available: ${qty(r.available)} ${r.unit}`}>
                  <Input id={`usage_${r.ingredientId}`} name={`usage_${r.ingredientId}`} type="number" min="0" step="0.001" defaultValue={r.required} />
                </FormField>
              ))}
            </div>
          </ActionForm>
        </Section>
      )}

      {open && (
        <Section title="Estimated ingredient needs" description={`From the recipe, scaled to ${batch.plannedQty} units, compared with usable (not expired) stock.`}>
          <div className="flex flex-col gap-4">
            {short.length > 0 && (
              <Alert variant="destructive">
                <AlertTitle>Insufficient stock</AlertTitle>
                <AlertDescription>{short.map((r) => `${r.name} needs ${qty(r.required)} ${r.unit}, only ${qty(r.available)} ${r.unit} available`).join("; ")}. This batch cannot be started or finalised until the ingredients are available.</AlertDescription>
              </Alert>
            )}
            <Table>
              <TableHeader><TableRow><TableHead>Ingredient</TableHead><TableHead className="text-right">Required</TableHead><TableHead className="text-right">Available</TableHead><TableHead>Stock check</TableHead></TableRow></TableHeader>
              <TableBody>
                {requirements.map((r) => (
                  <TableRow key={r.ingredientId}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="text-right">{qty(r.required)} {r.unit}</TableCell>
                    <TableCell className="text-right">{qty(r.available)} {r.unit}</TableCell>
                    <TableCell><StatusBadge status={r.shortfall > 0 ? "Insufficient" : "Sufficient"} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Section>
      )}

      {batch.status === "COMPLETED" && (
        <Section title="Ingredients used">
          <Table>
            <TableHeader><TableRow><TableHead>Ingredient</TableHead><TableHead className="text-right">Quantity used</TableHead></TableRow></TableHeader>
            <TableBody>
              {batch.usage.map((u) => (
                <TableRow key={u.id}><TableCell className="font-medium">{u.ingredient.name}</TableCell><TableCell className="text-right">{qty(u.quantity)} {u.ingredient.unit}</TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      )}
    </>
  );
}
