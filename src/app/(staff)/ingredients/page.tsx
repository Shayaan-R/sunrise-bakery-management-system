import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { qty, date, daysUntil } from "@/lib/format";
import { expiringBatches, NEAR_EXPIRY_DAYS } from "@/lib/alerts";
import { PageHeader, Badge, Section, Alert, Tabs, Empty } from "@/components/ui";

export default async function IngredientsPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const user = await requirePermission("ingredients.view");
  const { view = "all", q } = await searchParams;
  const [ingredients, expiring] = await Promise.all([
    prisma.ingredient.findMany({
      where: q ? { OR: [{ name: { contains: q } }, { code: { contains: q } }] } : {},
      include: { supplier: true },
      orderBy: { code: "asc" },
    }),
    expiringBatches(),
  ]);
  const low = ingredients.filter((i) => i.isActive && Number(i.currentQty) <= Number(i.reorderLevel));
  const expired = expiring.filter((b) => (daysUntil(b.expiryDate) ?? 0) < 0);
  const shown = view === "low" ? low : ingredients;

  return (
    <>
      <PageHeader
        title="Ingredients & Stock"
        subtitle="Current quantities, reorder levels and expiry warnings"
        actions={<>
          {can(user.role, "deliveries.receive") && <Link href="/deliveries/new" className="btn-secondary">Receive delivery</Link>}
          {can(user.role, "ingredients.manage") && <Link href="/ingredients/new" className="btn-primary">+ Add ingredient</Link>}
        </>}
      />
      {(low.length > 0 || expiring.length > 0) && (
        <div className="mb-5 grid gap-3 md:grid-cols-2">
          {low.length > 0 && <Alert tone="red" title={`${low.length} ingredient${low.length > 1 ? "s" : ""} at or below reorder level`}>{low.map((i) => i.name).join(", ")}</Alert>}
          {expiring.length > 0 && <Alert tone="amber" title={`${expiring.length} batch${expiring.length > 1 ? "es" : ""} expired or expiring within ${NEAR_EXPIRY_DAYS} days`}>{expired.length > 0 ? `${expired.length} already expired. ` : ""}See the expiry list below.</Alert>}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs active={view} items={[{ key: "all", label: "All ingredients", href: "/ingredients" }, { key: "low", label: `Low stock (${low.length})`, href: "/ingredients?view=low" }, { key: "expiry", label: `Expiry (${expiring.length})`, href: "/ingredients?view=expiry" }]} />
        {view !== "expiry" && <form className="mb-5 flex gap-2"><input type="hidden" name="view" value={view} /><input name="q" defaultValue={q} className="input w-64" placeholder="Search ingredients…" /><button className="btn-secondary">Search</button></form>}
      </div>
      {view === "expiry" ? (
        <Section title="Expired and near-expiry batches">
          {expiring.length === 0 ? <Empty>No batches are expiring soon.</Empty> : (
            <table className="table">
              <thead><tr><th>Ingredient</th><th>Batch</th><th className="text-right">Remaining</th><th>Expiry date</th><th>Status</th></tr></thead>
              <tbody>
                {expiring.map((b) => {
                  const d = daysUntil(b.expiryDate)!;
                  return (
                    <tr key={b.id}>
                      <td><Link href={`/ingredients/${b.ingredientId}`} className="link">{b.ingredient.name}</Link></td>
                      <td className="font-mono text-xs">{b.batchNumber}</td>
                      <td className="text-right">{qty(b.quantityRemaining, b.ingredient.unit)}</td>
                      <td>{date(b.expiryDate)}</td>
                      <td>{d < 0 ? <Badge tone="red">Expired {-d} day{d === -1 ? "" : "s"} ago</Badge> : d === 0 ? <Badge tone="red">Expires today</Badge> : <Badge tone="amber">{d} day{d === 1 ? "" : "s"} left</Badge>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Section>
      ) : (
        <div className="card overflow-x-auto">
          {shown.length === 0 ? <Empty>No ingredients found.</Empty> : (
            <table className="table">
              <thead><tr><th>Code</th><th>Ingredient</th><th className="text-right">Current stock</th><th className="text-right">Reorder level</th><th>Supplier</th><th>Stock status</th></tr></thead>
              <tbody>
                {shown.map((i) => {
                  const cur = Number(i.currentQty), re = Number(i.reorderLevel);
                  const pct = re > 0 ? Math.min(100, (cur / (re * 3)) * 100) : 100;
                  return (
                    <tr key={i.id} className={!i.isActive ? "opacity-50" : ""}>
                      <td className="font-mono text-xs">{i.code}</td>
                      <td><Link href={`/ingredients/${i.id}`} className="link">{i.name}</Link></td>
                      <td className="text-right font-medium">{qty(cur, i.unit)}</td>
                      <td className="text-right text-stone-500">{qty(re, i.unit)}</td>
                      <td>{i.supplier?.name ?? "—"}</td>
                      <td className="w-48">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 rounded bg-stone-100"><div className={`h-1.5 rounded ${cur <= re ? "bg-red-500" : cur <= re * 1.5 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} /></div>
                          {!i.isActive ? <Badge>Inactive</Badge> : cur <= re ? <Badge tone="red">Reorder</Badge> : cur <= re * 1.5 ? <Badge tone="amber">Getting low</Badge> : <Badge tone="green">OK</Badge>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </>
  );
}
