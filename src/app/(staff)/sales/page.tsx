import Link from "next/link";
import { History } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { CounterSale } from "./pos";

export default async function SalesPage() {
  await requirePermission("sales.record");
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const [products, today] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true, trackStock: true }, include: { category: true }, orderBy: [{ category: { name: "asc" } }, { name: "asc" }] }),
    prisma.sale.aggregate({ where: { saleDate: { gte: start } }, _sum: { total: true }, _count: true }),
  ]);
  return (
    <>
      <PageHeader
        title="Counter sales"
        description={`Today: ${today._count} sales worth ${money(today._sum.total)}`}
        actions={<Button variant="outline" asChild><Link href="/sales/history"><History data-icon="inline-start" />Sales history</Link></Button>}
      />
      <CounterSale products={products.map((p) => ({ id: p.id, code: p.code, name: p.name, price: Number(p.sellingPrice), category: p.category.name, stockQty: p.stockQty }))} />
    </>
  );
}
