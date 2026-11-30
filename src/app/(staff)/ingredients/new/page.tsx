import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { IngredientForm } from "../ingredient-form";

export default async function NewIngredient() {
  await requirePermission("ingredients.manage");
  const suppliers = await prisma.supplier.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader title="Add ingredient" subtitle="Stock is added by recording a delivery" actions={<Link href="/ingredients" className="btn-secondary">Back</Link>} />
      <div className="card card-pad max-w-3xl"><IngredientForm suppliers={suppliers} /></div>
    </>
  );
}
