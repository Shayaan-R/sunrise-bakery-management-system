import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { isoDate } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { DeliveryForm } from "./delivery-form";

export default async function NewDelivery() {
  await requirePermission("deliveries.receive");
  const [suppliers, ingredients] = await Promise.all([
    prisma.supplier.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.ingredient.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, unit: true, supplierId: true, code: true } }),
  ]);
  return (
    <>
      <PageHeader title="Receive a delivery" description="Record each batch with its quantity and expiry date" back={{ href: "/deliveries", label: "Deliveries" }} />
      <Card className="max-w-5xl"><CardContent><DeliveryForm suppliers={suppliers} ingredients={ingredients} today={isoDate()} /></CardContent></Card>
    </>
  );
}
