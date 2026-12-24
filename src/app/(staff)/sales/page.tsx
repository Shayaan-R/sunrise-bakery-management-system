// Module owner: Ismail Firushan Mohamed (25050143). Practice project, written with AI assistance.
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import Link from "next/link";
import { dayRange, isoDate, money, today } from "@/lib/utils";
import { recordSale } from "@/app/actions";
import { PointOfSale } from "@/components/forms";
import { PageHeader } from "@/components/layout";
import { Button } from "@/components/ui/button";

/** The till. Past sales are on their own page, Sales History (/sales/history). */
export default async function SalesPage() {
  await requireUser("sales.record");
  const day = isoDate(today());
  const [products, todays] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true }, include: { category: true }, orderBy: { name: "asc" } }),
    prisma.sale.aggregate({ where: { saleDate: dayRange(day, day) }, _count: true, _sum: { total: true } }),
  ]);

  return (
    <>
      <PageHeader title="Counter Sales" description="Tap products to add them to the sale. The total uses the current prices and stock is updated when the sale is recorded.">
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">Today: {todays._count} sale{todays._count === 1 ? "" : "s"}, {money(Number(todays._sum.total ?? 0))}</span>
          <Button variant="outline" size="sm" asChild><Link href="/sales/history">Sales history</Link></Button>
        </div>
      </PageHeader>
      <PointOfSale
        action={recordSale}
        products={products.map((p) => ({ id: p.id, name: p.name, category: p.category.name, price: Number(p.sellingPrice), stock: p.stockQty, imageUpdatedAt: p.imageUpdatedAt?.toISOString() ?? null }))}
      />
    </>
  );
}
