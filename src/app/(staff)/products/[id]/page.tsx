import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { money, dateTime, label, qty } from "@/lib/format";
import { linkClass } from "@/lib/ui";
import { PageHeader } from "@/components/page-header";
import { Indicator } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { setProductActive } from "@/app/actions/products";
import { ProductForm } from "../product-form";

export default async function ProductDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("products.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const product = await prisma.product.findUnique({ where: { id }, include: { category: true, recipes: { where: { isActive: true } } } });
  if (!product) notFound();
  const [categories, movements] = await Promise.all([
    prisma.productCategory.findMany({ orderBy: { name: "asc" } }),
    prisma.stockMovement.findMany({ where: { productId: id }, include: { user: true }, orderBy: { createdAt: "desc" }, take: 15 }),
  ]);
  const manage = can(user.role, "products.manage");

  return (
    <>
      <PageHeader
        back={{ href: "/products", label: "Product catalogue" }}
        title={product.name}
        description={`${product.code}, ${product.category.name}, ${money(product.sellingPrice)}`}
        actions={
          <>
            {product.isActive ? <Indicator tone="good">Active</Indicator> : <Indicator>Inactive</Indicator>}
            {manage && (
              <ActionForm
                action={setProductActive}
                confirm={product.isActive ? { title: `Deactivate ${product.name}?`, description: "It will no longer be offered for counter sales or orders. You can reactivate it later.", action: "Deactivate", destructive: true } : undefined}
              >
                <input type="hidden" name="id" value={product.id} />
                <input type="hidden" name="active" value={product.isActive ? "0" : "1"} />
                <SubmitButton variant={product.isActive ? "destructive" : "default"}>{product.isActive ? "Deactivate" : "Reactivate"}</SubmitButton>
              </ActionForm>
            )}
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader><CardTitle>Product details</CardTitle></CardHeader>
          <CardContent>
            {manage ? (
              <ProductForm product={product} categories={categories} canChangePrice={can(user.role, "products.changePrice")} />
            ) : (
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div><dt className="text-muted-foreground">Code</dt><dd>{product.code}</dd></div>
                <div><dt className="text-muted-foreground">Category</dt><dd>{product.category.name}</dd></div>
                <div><dt className="text-muted-foreground">Selling price</dt><dd>{money(product.sellingPrice)}</dd></div>
                <div><dt className="text-muted-foreground">Status</dt><dd>{product.isActive ? "Active" : "Inactive"}</dd></div>
                <div className="sm:col-span-2"><dt className="text-muted-foreground">Description</dt><dd>{product.description}</dd></div>
              </dl>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Availability</CardTitle>
            <CardDescription>{product.trackStock ? "Finished stock is tracked for this product" : "Made to order, stock is not tracked"}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {product.trackStock && <div className="text-3xl font-semibold tabular-nums">{product.stockQty} <span className="text-base font-normal text-muted-foreground">in stock</span></div>}
            <div className="text-muted-foreground">
              Recipe: {product.recipes[0] ? <Link className={linkClass} href={`/recipes/${product.recipes[0].id}`}>{product.recipes[0].name}</Link> : "none defined"}
            </div>
          </CardContent>
        </Card>
      </div>
      <Card className="gap-0 pb-0">
        <CardHeader className="pb-4"><CardTitle>Recent stock movements</CardTitle></CardHeader>
        {movements.length === 0 ? <EmptyState icon={ArrowLeftRight} title="No stock movements yet" /> : (
          <Table>
            <TableHeader>
              <TableRow><TableHead className="pl-6">When</TableHead><TableHead>Type</TableHead><TableHead className="text-right">Change</TableHead><TableHead className="text-right">Balance</TableHead><TableHead>Reference</TableHead><TableHead className="pr-6">By</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {movements.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="pl-6">{dateTime(m.createdAt)}</TableCell>
                  <TableCell>{label(m.movementType)}</TableCell>
                  <TableCell className={`text-right tabular-nums ${Number(m.quantity) < 0 ? "text-red-600" : "text-emerald-600"}`}>{Number(m.quantity) > 0 ? "+" : ""}{qty(m.quantity)}</TableCell>
                  <TableCell className="text-right tabular-nums">{qty(m.balanceAfter)}</TableCell>
                  <TableCell>{m.reference}{m.reason && <div className="text-xs text-muted-foreground">{m.reason}</div>}</TableCell>
                  <TableCell className="pr-6">{m.user.fullName}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
