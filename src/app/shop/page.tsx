import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money } from "@/lib/format";
import { PageHeader, Badge } from "@/components/ui";

export default async function ShopHome({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePermission("shop.use");
  const { q } = await searchParams;
  const categories = await prisma.productCategory.findMany({
    include: { products: { where: { isActive: true, ...(q ? { OR: [{ name: { contains: q } }, { description: { contains: q } }] } : {}) }, orderBy: { name: "asc" } } },
    orderBy: { name: "asc" },
  });
  return (
    <>
      <PageHeader title="Our products" subtitle="Freshly baked every day. Order ahead for collection, or request a custom celebration cake." actions={<Link href="/shop/order" className="btn-primary">Place an order</Link>} />
      <form className="mb-6 flex gap-2"><input name="q" defaultValue={q} placeholder="Search products…" className="input max-w-sm" /><button className="btn-secondary">Search</button></form>
      {categories.filter((c) => c.products.length).map((c) => (
        <section key={c.id} className="mb-8">
          <h2 className="mb-3 text-lg font-semibold">{c.name}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {c.products.map((p) => (
              <div key={p.id} className="card card-pad">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium">{p.name}</h3>
                  <span className="font-bold text-brand-700">{money(p.sellingPrice)}</span>
                </div>
                <p className="mt-1 text-sm text-stone-500">{p.description}</p>
                <div className="mt-3">{!p.trackStock ? <Badge tone="violet">Made to order</Badge> : p.stockQty > 0 ? <Badge tone="green">Available today</Badge> : <Badge>Order ahead</Badge>}</div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
