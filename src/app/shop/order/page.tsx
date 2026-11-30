import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { isoDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { OrderForm } from "@/components/order-form";
import { createCustomerOrder } from "@/app/actions/shop";

export default async function ShopOrder() {
  await requirePermission("shop.use");
  const products = await prisma.product.findMany({ where: { isActive: true }, include: { category: true }, orderBy: [{ category: { name: "asc" } }, { name: "asc" }] });
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  return (
    <>
      <PageHeader title="Place an order" subtitle="Orders need at least 24 hours' notice. For custom cakes, tell us the size, flavour and design." />
      <div className="card card-pad max-w-4xl">
        <OrderForm mode="customer" action={createCustomerOrder} minDate={isoDate(tomorrow)} redirectBase="/shop/orders/"
          products={products.map((p) => ({ id: p.id, code: p.code, name: p.name, price: Number(p.sellingPrice), category: p.category.name, trackStock: p.trackStock, stockQty: p.stockQty }))} />
      </div>
    </>
  );
}
