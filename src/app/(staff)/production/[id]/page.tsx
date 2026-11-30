import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { date, dateTime, qty, dbIso } from "@/lib/format";
import { estimateRequirements } from "@/lib/stock";
import { PageHeader, Section, StatusBadge, Alert, Stat } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/form";
import { startBatch, cancelBatch } from "@/app/actions/production";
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
  const open = b.status === "PLANNED" || b.status === "IN_PROGRESS";
  const requirements = open ? await estimateRequirements(prisma, b.recipeId, b.plannedQty) : [];
  const short = requirements.filter((r) => r.shortfall > 0);
  const record = can(user.role, "production.record");

  return (
    <>
      <PageHeader
        title={`${b.product.name}`}
        subtitle={`Batch ${b.batchCode} · ${date(b.productionDate)} · ${b.responsible.fullName} · recipe: ${b.recipe.name}`}
        actions={<><Link href={`/production?date=${dbIso(b.productionDate)}`} className="btn-secondary">Back</Link><StatusBadge status={b.status} /></>}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Stat label="Planned" value={b.plannedQty} />
        <Stat label="Actual" value={b.actualQty ?? "—"} />
        <Stat label="Waste" value={b.status === "COMPLETED" ? b.wasteQty : "—"} tone={b.wasteQty > 0 ? "warn" : undefined} />
        <Stat label="Good output" value={b.actualQty !== null ? b.actualQty - b.wasteQty : "—"} hint={b.actualQty !== null ? `${b.actualQty - b.plannedQty >= 0 ? "+" : ""}${b.actualQty - b.plannedQty} vs plan` : undefined} />
      </div>
      {open && short.length > 0 && (
        <div className="mb-6"><Alert tone="red" title="Insufficient ingredient stock">This batch cannot be finalised until stock is available: {short.map((s) => `${s.name} (short ${s.shortfall} ${s.unit})`).join(", ")}.</Alert></div>
      )}
      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        {open ? (
          <Section title="Ingredient requirements (from recipe)">
            <table className="table">
              <thead><tr><th>Ingredient</th><th className="text-right">Required</th><th className="text-right">Usable stock</th><th>Status</th></tr></thead>
              <tbody>
                {requirements.map((r) => (
                  <tr key={r.ingredientId} className={r.shortfall > 0 ? "bg-red-50" : ""}>
                    <td>{r.name}</td>
                    <td className="text-right">{qty(r.required, r.unit)}</td>
                    <td className="text-right">{qty(r.available, r.unit)}</td>
                    <td>{r.shortfall > 0 ? <span className="text-xs font-semibold text-red-700">Short {qty(r.shortfall, r.unit)}</span> : <span className="text-xs text-emerald-700">✓ OK</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        ) : (
          <Section title="Ingredients used">
            <table className="table">
              <thead><tr><th>Ingredient</th><th>From batch</th><th className="text-right">Quantity used</th></tr></thead>
              <tbody>
                {b.usage.map((u) => (
                  <tr key={u.id}><td>{u.ingredient.name}</td><td className="font-mono text-xs">{u.ingredientBatch?.batchNumber}</td><td className="text-right">{qty(u.quantityUsed, u.ingredient.unit)}</td></tr>
                ))}
                {b.usage.length === 0 && <tr><td colSpan={3} className="text-center text-stone-500">No ingredient usage recorded.</td></tr>}
              </tbody>
            </table>
            {b.completedAt && <p className="border-t border-stone-100 px-5 py-3 text-xs text-stone-500">Completed {dateTime(b.completedAt)}{b.notes ? ` · ${b.notes}` : ""}</p>}
          </Section>
        )}
        {open && record && (
          <div className="space-y-6">
            {b.status === "PLANNED" && (
              <Section title="Start production">
                <ActionForm action={startBatch} className="p-5">
                  <input type="hidden" name="id" value={b.id} />
                  <p className="mb-3 text-sm text-stone-600">Mark this batch as in progress when baking begins.</p>
                  <SubmitButton className="btn-secondary">Start batch</SubmitButton>
                </ActionForm>
              </Section>
            )}
            <Section title="Record output and finalise">
              <CompleteForm batchId={b.id} plannedQty={b.plannedQty} requirements={requirements} />
            </Section>
            {can(user.role, "production.plan") && (
              <Section title="Cancel batch">
                <ActionForm action={cancelBatch} className="flex gap-2 p-5" confirm="Cancel this production batch?">
                  <input type="hidden" name="id" value={b.id} />
                  <input name="reason" className="input" placeholder="Reason" required />
                  <SubmitButton className="btn-danger">Cancel</SubmitButton>
                </ActionForm>
              </Section>
            )}
          </div>
        )}
      </div>
    </>
  );
}
