import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftRight, PackageOpen } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { qty, date, dateTime, label, daysUntil, isoDate } from "@/lib/format";
import { linkClass } from "@/lib/ui";
import { usableQuantity } from "@/lib/stock";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/page-header";
import { Indicator } from "@/components/status-badge";
import { StatCard } from "@/components/stat-card";
import { EmptyState } from "@/components/empty-state";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adjustIngredientStock } from "@/app/actions/inventory";
import { IngredientForm } from "../ingredient-form";

export default async function IngredientDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("ingredients.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const ing = await prisma.ingredient.findUnique({ where: { id }, include: { supplier: true } });
  if (!ing) notFound();
  const [batches, movements, suppliers, usable, settings] = await Promise.all([
    prisma.ingredientBatch.findMany({ where: { ingredientId: id }, include: { delivery: true }, orderBy: [{ quantityRemaining: "desc" }, { expiryDate: "asc" }], take: 30 }),
    prisma.stockMovement.findMany({ where: { ingredientId: id }, include: { user: true }, orderBy: { createdAt: "desc" }, take: 25 }),
    prisma.supplier.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    usableQuantity(prisma, id),
    getSettings(),
  ]);
  const cur = Number(ing.currentQty), re = Number(ing.reorderLevel);

  return (
    <>
      <PageHeader back={{ href: "/ingredients", label: "Ingredients" }} title={ing.name} description={`${ing.code}, measured in ${ing.unit}, supplied by ${ing.supplier?.name ?? "no supplier"}`} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Current stock" value={qty(cur, ing.unit)} tone={cur <= re ? "bad" : undefined} hint={cur <= re ? "At or below the reorder level" : undefined} />
        <StatCard label="Usable stock (not expired)" value={qty(usable, ing.unit)} tone={usable < cur ? "warn" : undefined} hint={usable < cur ? `${qty(Math.round((cur - usable) * 1000) / 1000, ing.unit)} has expired` : undefined} />
        <StatCard label="Reorder level" value={qty(re, ing.unit)} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4"><CardTitle>Batches</CardTitle><CardDescription>Used in production in order of expiry date; expired batches are never used</CardDescription></CardHeader>
            {batches.length === 0 ? <EmptyState icon={PackageOpen} title="No batches received yet" /> : (
              <Table>
                <TableHeader><TableRow><TableHead className="pl-6">Batch number</TableHead><TableHead>Delivery</TableHead><TableHead className="text-right">Received</TableHead><TableHead className="text-right">Remaining</TableHead><TableHead className="pr-6">Expiry</TableHead></TableRow></TableHeader>
                <TableBody>
                  {batches.map((b) => {
                    const d = daysUntil(b.expiryDate);
                    const rem = Number(b.quantityRemaining);
                    return (
                      <TableRow key={b.id} className={rem === 0 ? "text-muted-foreground" : ""}>
                        <TableCell className="pl-6">{b.batchNumber}</TableCell>
                        <TableCell>{b.delivery ? <Link href={`/deliveries/${b.delivery.id}`} className={linkClass}>{b.delivery.reference}</Link> : "Stock adjustment"}</TableCell>
                        <TableCell className="text-right tabular-nums">{qty(b.quantityReceived)}</TableCell>
                        <TableCell className="text-right tabular-nums">{qty(rem)}</TableCell>
                        <TableCell className="pr-6">
                          <div className="flex items-center gap-2">
                            {date(b.expiryDate)}
                            {rem > 0 && d !== null && (d < 0 ? <Indicator tone="bad">Expired</Indicator> : d <= settings.nearExpiryDays ? <Indicator tone="warn">{d} days left</Indicator> : null)}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Card>
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4"><CardTitle>Stock movement history</CardTitle></CardHeader>
            {movements.length === 0 ? <EmptyState icon={ArrowLeftRight} title="No stock movements yet" /> : (
              <Table>
                <TableHeader><TableRow><TableHead className="pl-6">When</TableHead><TableHead>Type</TableHead><TableHead className="text-right">Change</TableHead><TableHead className="text-right">Balance</TableHead><TableHead>Reference or reason</TableHead><TableHead className="pr-6">By</TableHead></TableRow></TableHeader>
                <TableBody>
                  {movements.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="pl-6 whitespace-nowrap">{dateTime(m.createdAt)}</TableCell>
                      <TableCell>{label(m.movementType)}</TableCell>
                      <TableCell className={`text-right tabular-nums ${Number(m.quantity) < 0 ? "text-red-600" : "text-emerald-600"}`}>{Number(m.quantity) > 0 ? "+" : ""}{qty(m.quantity)}</TableCell>
                      <TableCell className="text-right tabular-nums">{qty(m.balanceAfter)}</TableCell>
                      <TableCell>{m.reference}{m.reason && <div className="text-xs text-muted-foreground">{m.reason}</div>}</TableCell>
                      <TableCell className="pr-6">{m.user.fullName}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </div>
        <div className="flex flex-col gap-6">
          {can(user.role, "stock.adjust") && (
            <Card>
              <CardHeader><CardTitle>Stock adjustment</CardTitle><CardDescription>Recorded in the audit log with your name and the time</CardDescription></CardHeader>
              <CardContent>
                <ActionForm action={adjustIngredientStock} resetOnSuccess>
                  <input type="hidden" name="ingredientId" value={ing.id} />
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="direction">Adjustment</FieldLabel>
                      <NativeSelect id="direction" name="direction" className="w-full">
                        <NativeSelectOption value="remove">Remove stock (expired, damaged, count shortfall)</NativeSelectOption>
                        <NativeSelectOption value="add">Add stock (count surplus)</NativeSelectOption>
                      </NativeSelect>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="quantity">Quantity ({ing.unit})</FieldLabel>
                      <Input id="quantity" name="quantity" type="number" step="0.001" min="0.001" required />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="expiryDate">Expiry date</FieldLabel>
                      <Input id="expiryDate" name="expiryDate" type="date" min={isoDate()} />
                      <FieldDescription>Only for stock you are adding</FieldDescription>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="reason">Reason</FieldLabel>
                      <Textarea id="reason" name="reason" rows={2} required minLength={5} />
                    </Field>
                    <div><SubmitButton variant="outline">Record adjustment</SubmitButton></div>
                  </FieldGroup>
                </ActionForm>
              </CardContent>
            </Card>
          )}
          {can(user.role, "ingredients.manage") && (
            <Card>
              <CardHeader><CardTitle>Ingredient details</CardTitle></CardHeader>
              <CardContent><IngredientForm ingredient={ing} suppliers={suppliers} compact /></CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
