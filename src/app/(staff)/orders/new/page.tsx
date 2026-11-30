import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { isoDate } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { OrderForm } from "@/components/order-form";
import { Card, CardContent } from "@/components/ui/card";
import { createStaffOrder } from "@/app/actions/orders";

export default async function NewOrder() {
  await requirePermission("orders.create");
  const [products, customers] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true }, include: { category: true }, orderBy: [{ category: { name: "asc" } }, { name: "asc" }] }),
    prisma.customer.findMany({ orderBy: { fullName: "asc" }, select: { id: true, fullName: true, phone: true } }),
  ]);
  return (
    <>
      <PageHeader title="New customer order" back={{ href: "/orders", label: "Customer orders" }} />
      <Card className="max-w-4xl">
        <CardContent>
          <OrderForm
            mode="staff"
            action={createStaffOrder}
            customers={customers}
            minDate={isoDate()}
            redirectBase="/orders/"
            products={products.map((p) => ({ id: p.id, code: p.code, name: p.name, price: Number(p.sellingPrice), category: p.category.name, trackStock: p.trackStock }))}
          />
        </CardContent>
      </Card>
    </>
  );
}
