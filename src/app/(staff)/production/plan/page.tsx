import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { isoDate } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { PlanForm } from "./plan-form";

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requirePermission("production.plan");
  const { date } = await searchParams;
  const today = isoDate();
  const [products, staff] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true, recipes: { some: { isActive: true } } }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
    prisma.user.findMany({ where: { isActive: true, role: { in: ["PRODUCTION", "MANAGER"] } }, orderBy: { fullName: "asc" }, select: { id: true, fullName: true } }),
  ]);
  return (
    <>
      <PageHeader title="Plan production" description="Ingredient needs are estimated from each product's recipe" back={{ href: "/production", label: "Production" }} />
      <PlanForm products={products} staff={staff} minDate={today} defaultDate={date && date >= today ? date : today} />
    </>
  );
}
