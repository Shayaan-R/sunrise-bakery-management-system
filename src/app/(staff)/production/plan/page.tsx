import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { isoDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { PlanForm } from "./plan-form";

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requirePermission("production.plan");
  const { date } = await searchParams;
  const today = isoDate();
  const [products, staff] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true, recipes: { some: { isActive: true } } }, orderBy: { code: "asc" }, include: { _count: { select: { recipes: { where: { isActive: true } } } } } }),
    prisma.user.findMany({ where: { isActive: true, role: { in: ["PRODUCTION", "MANAGER"] } }, orderBy: { fullName: "asc" }, select: { id: true, fullName: true } }),
  ]);
  return (
    <>
      <PageHeader title="Plan production" subtitle="Select products and target quantities; ingredient needs are estimated from recipes" actions={<Link href="/production" className="btn-secondary">Back</Link>} />
      <PlanForm products={products.map((p) => ({ id: p.id, code: p.code, name: p.name, hasRecipe: p._count.recipes > 0 }))} staff={staff} minDate={today} defaultDate={date && date >= today ? date : today} />
    </>
  );
}
