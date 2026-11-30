import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { qty, date, dateTime, label, daysUntil, isoDate } from "@/lib/format";
import { usableQuantity } from "@/lib/stock";
import { PageHeader, Section, Badge, Empty, Field, Stat } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/form";
import { adjustIngredientStock, disposeExpiredBatch } from "@/app/actions/inventory";
import { IngredientForm } from "../ingredient-form";

export default async function IngredientDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("ingredients.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const ing = await prisma.ingredient.findUnique({ where: { id }, include: { supplier: true } });
  if (!ing) notFound();
  const [batches, movements, suppliers, usable] = await Promise.all([
    prisma.ingredientBatch.findMany({ where: { ingredientId: id }, include: { delivery: true }, orderBy: [{ quantityRemaining: "desc" }, { expiryDate: "asc" }], take: 30 }),
    prisma.stockMovement.findMany({ where: { ingredientId: id }, include: { user: true }, orderBy: { createdAt: "desc" }, take: 25 }),
    prisma.supplier.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    usableQuantity(prisma, id),
  ]);
  const cur = Number(ing.currentQty), re = Number(ing.reorderLevel);

  return (
    <>
      <PageHeader title={ing.name} subtitle={`${ing.code} · measured in ${ing.unit} · supplier: ${ing.supplier?.name ?? "none"}`} actions={<Link href="/ingredients" className="btn-secondary">Back</Link>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Current stock" value={qty(cur, ing.unit)} tone={cur <= re ? "bad" : undefined} hint={cur <= re ? "At or below reorder level" : undefined} />
        <Stat label="Usable (not expired)" value={qty(usable, ing.unit)} tone={usable < cur ? "warn" : undefined} hint={usable < cur ? `${qty(cur - usable, ing.unit)} is expired` : undefined} />
        <Stat label="Reorder level" value={qty(re, ing.unit)} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Section title="Batches">
            {batches.length === 0 ? <Empty>No batches received yet.</Empty> : (
              <table className="table">
                <thead><tr><th>Batch no.</th><th>Delivery</th><th className="text-right">Received</th><th className="text-right">Remaining</th><th>Expiry</th><th /></tr></thead>
                <tbody>
                  {batches.map((b) => {
                    const d = daysUntil(b.expiryDate);
                    const rem = Number(b.quantityRemaining);
                    return (
                      <tr key={b.id} className={rem === 0 ? "text-stone-400" : ""}>
                        <td className="font-mono text-xs">{b.batchNumber}</td>
                        <td>{b.delivery ? <Link href={`/deliveries/${b.delivery.id}`} className="link text-xs">{b.delivery.reference}</Link> : <span className="text-xs">Adjustment</span>}</td>
                        <td className="text-right">{qty(b.quantityReceived)}</td>
                        <td className="text-right font-medium">{qty(rem)}</td>
                        <td>{date(b.expiryDate)}{rem > 0 && d !== null && (d < 0 ? <> <Badge tone="red">Expired</Badge></> : d <= 7 ? <> <Badge tone="amber">{d}d left</Badge></> : null)}</td>
                        <td>
                          {rem > 0 && d !== null && d < 0 && can(user.role, "stock.adjust") && (
                            <ActionForm action={disposeExpiredBatch} confirm={`Write off ${qty(rem, ing.unit)} from expired batch ${b.batchNumber}?`}>
                              <input type="hidden" name="batchId" value={b.id} /><input type="hidden" name="ingredientId" value={ing.id} />
                              <SubmitButton className="btn-danger btn-sm" pendingText="…">Dispose</SubmitButton>
                            </ActionForm>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Section>
          <Section title="Stock movement history">
            {movements.length === 0 ? <Empty>No movements yet.</Empty> : (
              <table className="table">
                <thead><tr><th>When</th><th>Type</th><th className="text-right">Change</th><th className="text-right">Balance</th><th>Reference / reason</th><th>By</th></tr></thead>
                <tbody>
                  {movements.map((m) => (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap">{dateTime(m.createdAt)}</td>
                      <td>{label(m.movementType)}</td>
                      <td className={`text-right font-medium ${Number(m.quantity) < 0 ? "text-red-600" : "text-emerald-600"}`}>{Number(m.quantity) > 0 ? "+" : ""}{qty(m.quantity)}</td>
                      <td className="text-right">{qty(m.balanceAfter)}</td>
                      <td className="font-mono text-xs">{m.reference}{m.reason && <div className="font-sans text-stone-500">{m.reason}</div>}</td>
                      <td>{m.user.fullName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>
        </div>
        <div className="space-y-6">
          {can(user.role, "stock.adjust") && (
            <Section title="Stock adjustment">
              <ActionForm action={adjustIngredientStock} className="space-y-3 p-5" resetOnSuccess>
                <input type="hidden" name="ingredientId" value={ing.id} />
                <Field label="Type">
                  <select name="direction" className="input"><option value="remove">Remove stock (spillage, damage, count shortfall)</option><option value="add">Add stock (count surplus)</option></select>
                </Field>
                <Field label={`Quantity (${ing.unit})`}><input name="quantity" type="number" step="0.001" min="0.001" className="input" required /></Field>
                <Field label="Expiry date (for added stock)"><input name="expiryDate" type="date" min={isoDate()} className="input" /></Field>
                <Field label="Reason"><textarea name="reason" rows={2} className="input" required minLength={5} /></Field>
                <SubmitButton className="btn-secondary">Record adjustment</SubmitButton>
                <p className="text-xs text-stone-500">Adjustments are recorded in the audit log with your name and the time.</p>
              </ActionForm>
            </Section>
          )}
          {can(user.role, "ingredients.manage") && <Section title="Edit ingredient"><div className="p-5"><IngredientForm ingredient={ing} suppliers={suppliers} /></div></Section>}
        </div>
      </div>
    </>
  );
}
