import Link from "next/link";
import { Search } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Indicator } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";

export default async function ShopHome({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePermission("shop.use");
  const { q } = await searchParams;
  const categories = await prisma.productCategory.findMany({
    include: { products: { where: { isActive: true, ...(q ? { OR: [{ name: { contains: q } }, { description: { contains: q } }] } : {}) }, orderBy: { name: "asc" } } },
    orderBy: { name: "asc" },
  });
  return (
    <>
      <PageHeader title="Our products" description="Order ahead for collection, or ask for a custom celebration cake" actions={<Button asChild><Link href="/shop/order">Place an order</Link></Button>} />
      <form className="flex gap-2">
        <InputGroup className="w-full max-w-sm">
          <InputGroupAddon><Search /></InputGroupAddon>
          <InputGroupInput name="q" defaultValue={q} placeholder="Search products" aria-label="Search products" />
        </InputGroup>
        <Button type="submit" variant="outline">Search</Button>
      </form>
      {categories.filter((c) => c.products.length).map((c) => (
        <section key={c.id} className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{c.name}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {c.products.map((p) => (
              <Card key={p.id} size="sm">
                <CardHeader>
                  <CardTitle>{p.name}</CardTitle>
                  <CardDescription>{p.description}</CardDescription>
                  <CardAction className="font-semibold tabular-nums">{money(p.sellingPrice)}</CardAction>
                </CardHeader>
                {!p.trackStock && <CardContent><Indicator tone="special">Made to order</Indicator></CardContent>}
              </Card>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
