import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Croissant, Plus, Search, Tags } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { money } from "@/lib/format";
import { linkClass } from "@/lib/ui";
import { PageHeader } from "@/components/page-header";
import { Indicator } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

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
        title="Product catalogue"
        description={`${products.length} product${products.length === 1 ? "" : "s"} shown`}
        actions={manage && (
          <>
            <Button variant="outline" asChild><Link href="/products/categories"><Tags data-icon="inline-start" />Categories</Link></Button>
            <Button asChild><Link href="/products/new"><Plus data-icon="inline-start" />Add product</Link></Button>
          </>
        )}
      />
      <form className="flex flex-wrap items-center gap-2">
        <InputGroup className="w-full sm:w-80">
          <InputGroupAddon><Search /></InputGroupAddon>
          <InputGroupInput name="q" defaultValue={sp.q} placeholder="Search by code, name or description" aria-label="Search products" />
        </InputGroup>
        <NativeSelect name="category" defaultValue={sp.category ?? ""} aria-label="Category">
          <NativeSelectOption value="">All categories</NativeSelectOption>
          {categories.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect name="status" defaultValue={status} aria-label="Status">
          <NativeSelectOption value="active">Active only</NativeSelectOption>
          <NativeSelectOption value="inactive">Inactive only</NativeSelectOption>
          <NativeSelectOption value="all">All statuses</NativeSelectOption>
        </NativeSelect>
        <Button type="submit" variant="outline">Search</Button>
      </form>
      <Card className="gap-0 py-0">
        {products.length === 0 ? (
          <EmptyState icon={Croissant} title="No products found" description="Try a different search or filter." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Code</TableHead><TableHead>Name</TableHead><TableHead>Category</TableHead>
                <TableHead>Description</TableHead><TableHead className="text-right">Price</TableHead><TableHead>Availability</TableHead><TableHead className="pr-4">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="pl-4 text-muted-foreground">{p.code}</TableCell>
                  <TableCell><Link href={`/products/${p.id}`} className={linkClass}>{p.name}</Link></TableCell>
                  <TableCell>{p.category.name}</TableCell>
                  <TableCell className="max-w-xs truncate text-muted-foreground">{p.description}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(p.sellingPrice)}</TableCell>
                  <TableCell>
                    {!p.trackStock ? <Indicator tone="special">Made to order</Indicator>
                      : p.stockQty === 0 ? <Indicator tone="bad">Out of stock</Indicator>
                      : <Indicator tone="good">{p.stockQty} in stock</Indicator>}
                  </TableCell>
                  <TableCell className="pr-4">{p.isActive ? <Indicator tone="good">Active</Indicator> : <Indicator>Inactive</Indicator>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
