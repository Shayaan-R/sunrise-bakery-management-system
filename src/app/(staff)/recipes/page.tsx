import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { linkClass } from "@/lib/ui";
import { PageHeader } from "@/components/page-header";
import { Indicator } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function RecipesPage() {
  const user = await requirePermission("recipes.view");
  const recipes = await prisma.recipe.findMany({
    include: { product: { include: { category: true } }, _count: { select: { ingredients: true } } },
    orderBy: [{ isActive: "desc" }, { product: { code: "asc" } }],
  });
  return (
    <>
      <PageHeader title="Production recipes" description="Ingredients needed to make a standard quantity of each product" actions={can(user.role, "recipes.manage") && <Button asChild><Link href="/recipes/new"><Plus data-icon="inline-start" />New recipe</Link></Button>} />
      <Card className="gap-0 py-0">
        {recipes.length === 0 ? <EmptyState icon={ClipboardList} title="No recipes yet" /> : (
          <Table>
            <TableHeader><TableRow><TableHead className="pl-4">Recipe</TableHead><TableHead>Product</TableHead><TableHead>Category</TableHead><TableHead className="text-right">Standard yield</TableHead><TableHead className="text-right">Ingredients</TableHead><TableHead className="pr-4">Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {recipes.map((r) => (
                <TableRow key={r.id} className={r.isActive ? "" : "text-muted-foreground"}>
                  <TableCell className="pl-4"><Link href={`/recipes/${r.id}`} className={linkClass}>{r.name}</Link></TableCell>
                  <TableCell>{r.product.name}</TableCell>
                  <TableCell>{r.product.category.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.standardYield}</TableCell>
                  <TableCell className="text-right tabular-nums">{r._count.ingredients}</TableCell>
                  <TableCell className="pr-4">{r.isActive ? <Indicator tone="good">Active</Indicator> : <Indicator>Replaced</Indicator>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
