import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { qty } from "@/lib/format";
import { PageHeader, Section, Badge } from "@/components/ui";
import { RecipeForm } from "../recipe-form";

export default async function RecipeDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("recipes.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const recipe = await prisma.recipe.findUnique({ where: { id }, include: { product: true, ingredients: { include: { ingredient: true } } } });
  if (!recipe) notFound();
  const manage = can(user.role, "recipes.manage");
  const [products, ingredients] = manage
    ? await Promise.all([
        prisma.product.findMany({ where: { isActive: true }, orderBy: { code: "asc" }, select: { id: true, name: true, code: true } }),
        prisma.ingredient.findMany({ where: { isActive: true }, orderBy: { code: "asc" }, select: { id: true, name: true, code: true, unit: true } }),
      ])
    : [[], []];
  return (
    <>
      <PageHeader title={recipe.name} subtitle={`${recipe.product.code} · ${recipe.product.name} · yields ${recipe.standardYield} units`} actions={<><Link href="/recipes" className="btn-secondary">Back</Link>{recipe.isActive ? <Badge tone="green">Active</Badge> : <Badge>Superseded</Badge>}</>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_1.4fr]">
        <Section title="Ingredients per standard yield">
          <table className="table">
            <thead><tr><th>Ingredient</th><th className="text-right">Quantity</th><th className="text-right">Per unit</th></tr></thead>
            <tbody>
              {recipe.ingredients.map((ri) => (
                <tr key={ri.id}>
                  <td>{ri.ingredient.name}</td>
                  <td className="text-right">{qty(ri.quantity, ri.ingredient.unit)}</td>
                  <td className="text-right text-stone-500">{qty(Math.round((Number(ri.quantity) / recipe.standardYield) * 1000) / 1000, ri.ingredient.unit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {recipe.instructions && <p className="border-t border-stone-100 p-5 text-sm text-stone-600">{recipe.instructions}</p>}
        </Section>
        {manage && (
          <Section title="Edit recipe">
            <div className="p-5">
              <RecipeForm products={products} ingredients={ingredients} recipe={{ id: recipe.id, productId: recipe.productId, name: recipe.name, standardYield: recipe.standardYield, instructions: recipe.instructions, lines: recipe.ingredients.map((i) => ({ ingredientId: i.ingredientId, quantity: Number(i.quantity) })) }} />
            </div>
          </Section>
        )}
      </div>
    </>
  );
}
