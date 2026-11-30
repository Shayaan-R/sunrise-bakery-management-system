import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { RecipeForm } from "../recipe-form";

export default async function NewRecipe() {
  await requirePermission("recipes.manage");
  const [products, ingredients] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true }, orderBy: { code: "asc" }, select: { id: true, name: true, code: true } }),
    prisma.ingredient.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, code: true, unit: true } }),
  ]);
  return (
    <>
      <PageHeader title="New recipe" description="A new recipe replaces the product's current recipe" back={{ href: "/recipes", label: "Recipes" }} />
      <Card className="max-w-3xl"><CardContent><RecipeForm products={products} ingredients={ingredients} /></CardContent></Card>
    </>
  );
}
