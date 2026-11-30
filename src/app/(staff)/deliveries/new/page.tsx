import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { isoDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { DeliveryForm } from "./delivery-form";

export default async function NewDelivery() {
  await requirePermission("deliveries.receive");
  const [suppliers, ingredients] = await Promise.all([
    prisma.supplier.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.ingredient.findMany({ where: { isActive: true }, orderBy: { code: "asc" }, select: { id: true, name: true, unit: true, supplierId: true, code: true } }),
  ]);
  return (
    <>
      <PageHeader title="Receive ingredient delivery" subtitle="Record each batch with its quantity and expiry date" actions={<Link href="/deliveries" className="btn-secondary">Back</Link>} />
      <div className="card card-pad max-w-5xl"><DeliveryForm suppliers={suppliers} ingredients={ingredients} today={isoDate()} /></div>
    </>
  );
}
