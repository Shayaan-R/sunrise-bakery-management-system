import { notFound } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { date, dateTime, qty, dbIso } from "@/lib/format";
import { estimateRequirements } from "@/lib/stock";
import { PageHeader } from "@/components/page-header";
import { Indicator, StatusBadge } from "@/components/status-badge";
import { StatCard } from "@/components/stat-card";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { startBatch } from "@/app/actions/production";
import { CompleteForm } from "./complete-form";

export default async function BatchDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("production.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const b = await prisma.productionBatch.findUnique({
    where: { id },
    include: { product: true, recipe: true, responsible: true, usage: { include: { ingredient: true, ingredientBatch: true } } },
  });
  if (!b) notFound();
  const open = b.status !== "COMPLETED";
  const requirements = open ? await estimateRequirements(prisma, b.recipeId, b.plannedQty) : [];
  const short = requirements.filter((r) => r.shortfall > 0);
  const record = can(user.role, "production.record");

  return (
    <>
      <PageHeader
        back={{ href: `/production?date=${dbIso(b.productionDate)}`, label: "Production" }}
        title={b.product.name}
        description={`Batch ${b.batchCode} on ${date(b.productionDate)}. Responsible: ${b.responsible.fullName}. Recipe: ${b.recipe.name}.`}
        actions={<StatusBadge status={b.status} />}
      />
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Planned" value={b.plannedQty} />
        <StatCard label="Produced" value={b.actualQty ?? "—"} />
        <StatCard label="Damaged or wasted" value={b.status === "COMPLETED" ? b.wasteQty : "—"} tone={b.wasteQty > 0 ? "warn" : undefined} />
        <StatCard label="Good output" value={b.actualQty !== null ? b.actualQty - b.wasteQty : "—"} hint={b.actualQty !== null ? `${b.actualQty - b.plannedQty >= 0 ? "+" : ""}${b.actualQty - b.plannedQty} compared with the plan` : undefined} />
      </div>
      {open && short.length > 0 && (
        <Alert variant="destructive" data-testid="shortfall-warning">
          <CircleAlert />
          <AlertTitle>Not enough ingredient stock</AlertTitle>
          <AlertDescription>This batch can’t be finalised until there is enough of: {short.map((s) => `${s.name} (short by ${s.shortfall} ${s.unit})`).join(", ")}.</AlertDescription>
        </Alert>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-[1.3fr_1fr]">
        {open ? (
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4"><CardTitle>Ingredients needed</CardTitle><CardDescription>From the recipe, scaled to {b.plannedQty} units</CardDescription></CardHeader>
            <Table>
              <TableHeader><TableRow><TableHead className="pl-6">Ingredient</TableHead><TableHead className="text-right">Needed</TableHead><TableHead className="text-right">Usable stock</TableHead><TableHead className="pr-6">Status</TableHead></TableRow></TableHeader>
              <TableBody>
                {requirements.map((r) => (
                  <TableRow key={r.ingredientId} className={r.shortfall > 0 ? "bg-red-50 hover:bg-red-50" : ""}>
                    <TableCell className="pl-6">{r.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{qty(r.required, r.unit)}</TableCell>
                    <TableCell className="text-right tabular-nums">{qty(r.available, r.unit)}</TableCell>
                    <TableCell className="pr-6">{r.shortfall > 0 ? <Indicator tone="bad">Short by {qty(r.shortfall, r.unit)}</Indicator> : <Indicator tone="good">Enough</Indicator>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        ) : (
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4"><CardTitle>Ingredients used</CardTitle>{b.completedAt && <CardDescription>Completed {dateTime(b.completedAt)}</CardDescription>}</CardHeader>
            <Table>
              <TableHeader><TableRow><TableHead className="pl-6">Ingredient</TableHead><TableHead>From batch</TableHead><TableHead className="pr-6 text-right">Quantity used</TableHead></TableRow></TableHeader>
              <TableBody>
                {b.usage.map((u) => (
                  <TableRow key={u.id}><TableCell className="pl-6">{u.ingredient.name}</TableCell><TableCell className="text-muted-foreground">{u.ingredientBatch?.batchNumber}</TableCell><TableCell className="pr-6 text-right tabular-nums">{qty(u.quantityUsed, u.ingredient.unit)}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
        {open && record && (
          <div className="flex flex-col gap-6">
            {b.status === "PLANNED" && (
              <Card>
                <CardHeader><CardTitle>Start production</CardTitle><CardDescription>Mark the batch as in progress when baking begins</CardDescription></CardHeader>
                <CardContent>
                  <ActionForm action={startBatch}>
                    <input type="hidden" name="id" value={b.id} />
                    <SubmitButton variant="outline">Start batch</SubmitButton>
                  </ActionForm>
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeader><CardTitle>Record output and finalise</CardTitle><CardDescription>Ingredient stock and product availability update when you finalise</CardDescription></CardHeader>
              <CardContent><CompleteForm batchId={b.id} plannedQty={b.plannedQty} requirements={requirements} /></CardContent>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
