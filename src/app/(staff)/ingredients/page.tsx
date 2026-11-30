import Link from "next/link";
import { CircleAlert, Plus, Search, Truck, Wheat } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { qty, date, daysUntil } from "@/lib/format";
import { linkClass } from "@/lib/ui";
import { expiringBatches } from "@/lib/alerts";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/page-header";
import { Indicator } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { LinkTabs } from "@/components/link-tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function IngredientsPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const user = await requirePermission("ingredients.view");
  const { view = "all", q } = await searchParams;
  const [ingredients, expiring, settings] = await Promise.all([
    prisma.ingredient.findMany({ where: q ? { OR: [{ name: { contains: q } }, { code: { contains: q } }] } : {}, include: { supplier: true }, orderBy: { code: "asc" } }),
    expiringBatches(),
    getSettings(),
  ]);
  const low = ingredients.filter((i) => Number(i.currentQty) <= Number(i.reorderLevel));
  const expired = expiring.filter((b) => (daysUntil(b.expiryDate) ?? 0) < 0);
  const shown = view === "low" ? low : ingredients;

  return (
    <>
      <PageHeader
        title="Ingredients and stock"
        description="Current quantities, reorder levels and expiry warnings"
        actions={<>
          {can(user.role, "deliveries.receive") && <Button variant="outline" asChild><Link href="/deliveries/new"><Truck data-icon="inline-start" />Receive delivery</Link></Button>}
          {can(user.role, "ingredients.manage") && <Button asChild><Link href="/ingredients/new"><Plus data-icon="inline-start" />Add ingredient</Link></Button>}
        </>}
      />
      {(low.length > 0 || expiring.length > 0) && (
        <div className="grid gap-3 md:grid-cols-2">
          {low.length > 0 && (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>{low.length} ingredient{low.length > 1 ? "s are" : " is"} at or below the reorder level</AlertTitle>
              <AlertDescription>{low.map((i) => i.name).join(", ")}</AlertDescription>
            </Alert>
          )}
          {expiring.length > 0 && (
            <Alert className="border-amber-200 bg-amber-50 text-amber-900 *:data-[slot=alert-description]:text-amber-800">
              <CircleAlert />
              <AlertTitle>{expiring.length} batch{expiring.length > 1 ? "es have" : " has"} expired or will expire within {settings.nearExpiryDays} days</AlertTitle>
              <AlertDescription>{expired.length > 0 ? `${expired.length} already expired. ` : ""}Open the Expiry tab to see them.</AlertDescription>
            </Alert>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LinkTabs active={view} items={[
          { key: "all", label: "All ingredients", href: "/ingredients" },
          { key: "low", label: `Low stock (${low.length})`, href: "/ingredients?view=low" },
          { key: "expiry", label: `Expiry (${expiring.length})`, href: "/ingredients?view=expiry" },
        ]} />
        {view !== "expiry" && (
          <form className="flex gap-2">
            <input type="hidden" name="view" value={view} />
            <InputGroup className="w-64">
              <InputGroupAddon><Search /></InputGroupAddon>
              <InputGroupInput name="q" defaultValue={q} placeholder="Search ingredients" aria-label="Search ingredients" />
            </InputGroup>
            <Button type="submit" variant="outline">Search</Button>
          </form>
        )}
      </div>
      <Card className="gap-0 py-0">
        {view === "expiry" ? (
          expiring.length === 0 ? <EmptyState icon={Wheat} title="Nothing is expiring soon" /> : (
            <Table>
              <TableHeader><TableRow><TableHead className="pl-4">Ingredient</TableHead><TableHead>Batch</TableHead><TableHead className="text-right">Remaining</TableHead><TableHead>Expiry date</TableHead><TableHead className="pr-4">Status</TableHead></TableRow></TableHeader>
              <TableBody>
                {expiring.map((b) => {
                  const d = daysUntil(b.expiryDate)!;
                  return (
                    <TableRow key={b.id}>
                      <TableCell className="pl-4"><Link href={`/ingredients/${b.ingredientId}`} className={linkClass}>{b.ingredient.name}</Link></TableCell>
                      <TableCell className="text-muted-foreground">{b.batchNumber}</TableCell>
                      <TableCell className="text-right tabular-nums">{qty(b.quantityRemaining, b.ingredient.unit)}</TableCell>
                      <TableCell>{date(b.expiryDate)}</TableCell>
                      <TableCell className="pr-4">{d < 0 ? <Indicator tone="bad">Expired {-d} day{d === -1 ? "" : "s"} ago</Indicator> : d === 0 ? <Indicator tone="bad">Expires today</Indicator> : <Indicator tone="warn">{d} day{d === 1 ? "" : "s"} left</Indicator>}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )
        ) : shown.length === 0 ? <EmptyState icon={Wheat} title={view === "low" ? "No ingredients are low on stock" : "No ingredients found"} /> : (
          <Table>
            <TableHeader><TableRow><TableHead className="pl-4">Code</TableHead><TableHead>Ingredient</TableHead><TableHead className="text-right">Current stock</TableHead><TableHead className="text-right">Reorder level</TableHead><TableHead>Supplier</TableHead><TableHead className="pr-4">Stock status</TableHead></TableRow></TableHeader>
            <TableBody>
              {shown.map((i) => {
                const lowNow = Number(i.currentQty) <= Number(i.reorderLevel);
                return (
                  <TableRow key={i.id}>
                    <TableCell className="pl-4 text-muted-foreground">{i.code}</TableCell>
                    <TableCell><Link href={`/ingredients/${i.id}`} className={linkClass}>{i.name}</Link></TableCell>
                    <TableCell className="text-right tabular-nums">{qty(i.currentQty, i.unit)}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">{qty(i.reorderLevel, i.unit)}</TableCell>
                    <TableCell>{i.supplier?.name ?? "—"}</TableCell>
                    <TableCell className="pr-4">{lowNow ? <Indicator tone="bad">Reorder</Indicator> : <Indicator tone="good">OK</Indicator>}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
