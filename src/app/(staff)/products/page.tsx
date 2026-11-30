import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { money } from "@/lib/format";
import { PageHeader, Badge, Empty } from "@/components/ui";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; status?: string }> }) {
  const user = await requirePermission("products.view");
  const sp = await searchParams;
  const status = sp.status ?? "active";
  const where: Prisma.ProductWhereInput = {
    ...(sp.q ? { OR: [{ name: { contains: sp.q } }, { code: { contains: sp.q } }, { description: { contains: sp.q } }] } : {}),
    ...(sp.category ? { categoryId: Number(sp.category) } : {}),
    ...(status === "active" ? { isActive: true } : status === "inactive" ? { isActive: false } : {}),
  };
  const [products, categories] = await Promise.all([
    prisma.product.findMany({ where, include: { category: true }, orderBy: [{ category: { name: "asc" } }, { code: "asc" }] }),
    prisma.productCategory.findMany({ orderBy: { name: "asc" } }),
  ]);
  const manage = can(user.role, "products.manage");

  return (
    <>
      <PageHeader
        title="Product Catalogue"
        subtitle={`${products.length} product${products.length === 1 ? "" : "s"} shown`}
        actions={manage && (
          <>
            <Link href="/products/categories" className="btn-secondary">Categories</Link>
            <Link href="/products/new" className="btn-primary">+ Add product</Link>
          </>
        )}
      />
      <form className="card card-pad mb-4 grid gap-3 sm:grid-cols-[1fr_200px_160px_auto]">
        <input name="q" defaultValue={sp.q} placeholder="Search by code, name or description…" className="input" />
        <select name="category" defaultValue={sp.category ?? ""} className="input">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select name="status" defaultValue={status} className="input">
          <option value="active">Active only</option>
          <option value="inactive">Inactive only</option>
          <option value="all">All statuses</option>
        </select>
        <button className="btn-secondary">Filter</button>
      </form>
      <div className="card overflow-x-auto">
        {products.length === 0 ? <Empty>No products match your search.</Empty> : (
          <table className="table">
            <thead>
              <tr><th>Code</th><th>Name</th><th>Category</th><th>Description</th><th className="text-right">Price</th><th>Availability</th><th>Status</th></tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-stone-50">
                  <td className="font-mono text-xs">{p.code}</td>
                  <td><Link href={`/products/${p.id}`} className="link">{p.name}</Link></td>
                  <td>{p.category.name}</td>
                  <td className="max-w-xs truncate text-stone-500">{p.description}</td>
                  <td className="text-right font-medium">{money(p.sellingPrice)}</td>
                  <td>
                    {!p.trackStock ? <Badge tone="blue">Made to order</Badge>
                      : p.stockQty === 0 ? <Badge tone="red">Out of stock</Badge>
                      : p.stockQty < 10 ? <Badge tone="amber">{p.stockQty} left</Badge>
                      : <Badge tone="green">{p.stockQty} in stock</Badge>}
                  </td>
                  <td>{p.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
