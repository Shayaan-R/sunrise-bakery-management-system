import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { isoDate } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { OrderForm } from "@/components/order-form";
import { Card, CardContent } from "@/components/ui/card";
import { createCustomerOrder } from "@/app/actions/shop";

export default async function ShopOrder() {
  await requirePermission("shop.use");
  const products = await prisma.product.findMany({ where: { isActive: true }, include: { category: true }, orderBy: [{ category: { name: "asc" } }, { name: "asc" }] });
  return (
    <>
      <PageHeader title="Place an order" description="For a custom cake, tell us the size, flavour and design you'd like" />
      <Card className="max-w-4xl">
        <CardContent>
          <OrderForm mode="customer" action={createCustomerOrder} minDate={isoDate()} redirectBase="/shop/orders/"
            products={products.map((p) => ({ id: p.id, code: p.code, name: p.name, price: Number(p.sellingPrice), category: p.category.name, trackStock: p.trackStock }))} />
        </CardContent>
      </Card>
    </>
  );
}
