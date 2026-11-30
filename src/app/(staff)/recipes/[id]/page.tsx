import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { qty } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Indicator } from "@/components/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
        prisma.ingredient.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, code: true, unit: true } }),
      ])
    : [[], []];
  return (
    <>
      <PageHeader
        back={{ href: "/recipes", label: "Recipes" }}
        title={recipe.name}
        description={`For ${recipe.product.name}. One run makes ${recipe.standardYield} units.`}
        actions={recipe.isActive ? <Indicator tone="good">Active</Indicator> : <Indicator>Replaced</Indicator>}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_1.4fr]">
        <Card className="h-fit gap-0 pb-0">
          <CardHeader className="pb-4"><CardTitle>Ingredients per standard yield</CardTitle></CardHeader>
          <Table>
            <TableHeader><TableRow><TableHead className="pl-6">Ingredient</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead className="pr-6 text-right">Per unit</TableHead></TableRow></TableHeader>
            <TableBody>
              {recipe.ingredients.map((ri) => (
                <TableRow key={ri.id}>
                  <TableCell className="pl-6">{ri.ingredient.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{qty(ri.quantity, ri.ingredient.unit)}</TableCell>
                  <TableCell className="pr-6 text-right tabular-nums text-muted-foreground">{qty(Math.round((Number(ri.quantity) / recipe.standardYield) * 1000) / 1000, ri.ingredient.unit)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        {manage && (
          <Card>
            <CardHeader><CardTitle>Edit recipe</CardTitle></CardHeader>
            <CardContent>
              <RecipeForm products={products} ingredients={ingredients} recipe={{ id: recipe.id, productId: recipe.productId, name: recipe.name, standardYield: recipe.standardYield, lines: recipe.ingredients.map((i) => ({ ingredientId: i.ingredientId, quantity: Number(i.quantity) })) }} />
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
