import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money } from "@/lib/format";
import { PageHeader } from "@/components/ui";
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
        subtitle={`Today: ${today._count} sales · ${money(today._sum.total)}`}
        actions={<Link href="/sales/history" className="btn-secondary">Sales history</Link>}
      />
      <CounterSale products={products.map((p) => ({ id: p.id, code: p.code, name: p.name, price: Number(p.sellingPrice), category: p.category.name, stockQty: p.stockQty }))} />
    </>
  );
}
