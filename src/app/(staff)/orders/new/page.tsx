import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { isoDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { OrderForm } from "@/components/order-form";
import { createStaffOrder } from "@/app/actions/orders";

export default async function NewOrder() {
  await requirePermission("orders.create");
  const [products, customers] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true }, include: { category: true }, orderBy: [{ category: { name: "asc" } }, { name: "asc" }] }),
    prisma.customer.findMany({ orderBy: { fullName: "asc" }, select: { id: true, fullName: true, phone: true } }),
  ]);
  return (
    <>
      <PageHeader title="New customer order" actions={<Link href="/orders" className="btn-secondary">Back</Link>} />
      <div className="card card-pad max-w-4xl">
        <OrderForm
          mode="staff"
          action={createStaffOrder}
          customers={customers}
          minDate={isoDate()}
          redirectBase="/orders/"
          products={products.map((p) => ({ id: p.id, code: p.code, name: p.name, price: Number(p.sellingPrice), category: p.category.name, trackStock: p.trackStock, stockQty: p.stockQty }))}
        />
      </div>
    </>
  );
}
