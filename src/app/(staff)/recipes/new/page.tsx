import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { RecipeForm } from "../recipe-form";

export default async function NewRecipe() {
  await requirePermission("recipes.manage");
  const [products, ingredients] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true }, orderBy: { code: "asc" }, select: { id: true, name: true, code: true } }),
    prisma.ingredient.findMany({ where: { isActive: true }, orderBy: { code: "asc" }, select: { id: true, name: true, code: true, unit: true } }),
  ]);
  return (
    <>
      <PageHeader title="New recipe" subtitle="A new recipe replaces the product's current active recipe" actions={<Link href="/recipes" className="btn-secondary">Back</Link>} />
      <div className="card card-pad max-w-3xl"><RecipeForm products={products} ingredients={ingredients} /></div>
    </>
  );
}
