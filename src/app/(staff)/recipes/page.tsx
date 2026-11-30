import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { PageHeader, Badge, Empty } from "@/components/ui";

export default async function RecipesPage() {
  const user = await requirePermission("recipes.view");
  const recipes = await prisma.recipe.findMany({
    include: { product: { include: { category: true } }, _count: { select: { ingredients: true } } },
    orderBy: [{ isActive: "desc" }, { product: { code: "asc" } }],
  });
  return (
    <>
      <PageHeader title="Production recipes" subtitle="Ingredients required for a standard quantity of each product" actions={can(user.role, "recipes.manage") && <Link href="/recipes/new" className="btn-primary">+ New recipe</Link>} />
      <div className="card overflow-x-auto">
        {recipes.length === 0 ? <Empty>No recipes yet.</Empty> : (
          <table className="table">
            <thead><tr><th>Recipe</th><th>Product</th><th>Category</th><th className="text-right">Standard yield</th><th className="text-right">Ingredients</th><th>Status</th></tr></thead>
            <tbody>
              {recipes.map((r) => (
                <tr key={r.id} className={r.isActive ? "" : "opacity-60"}>
                  <td><Link href={`/recipes/${r.id}`} className="link">{r.name}</Link></td>
                  <td>{r.product.code} · {r.product.name}</td>
                  <td>{r.product.category.name}</td>
                  <td className="text-right">{r.standardYield}</td>
                  <td className="text-right">{r._count.ingredients}</td>
                  <td>{r.isActive ? <Badge tone="green">Active</Badge> : <Badge>Superseded</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
