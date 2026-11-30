import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { money, dateTime, label, qty } from "@/lib/format";
import { PageHeader, Section, Badge, Empty, Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/form";
import { setProductActive, recordProductWaste } from "@/app/actions/products";
import { ProductForm } from "../product-form";

export default async function ProductDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("products.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const product = await prisma.product.findUnique({ where: { id }, include: { category: true, recipes: { where: { isActive: true } } } });
  if (!product) notFound();
  const [categories, movements, priceHistory] = await Promise.all([
    prisma.productCategory.findMany({ orderBy: { name: "asc" } }),
    prisma.stockMovement.findMany({ where: { productId: id }, include: { user: true }, orderBy: { createdAt: "desc" }, take: 15 }),
    prisma.auditLog.findMany({ where: { entity: "Product", entityId: String(id), action: "PRICE_CHANGE" }, include: { user: true }, orderBy: { createdAt: "desc" } }),
  ]);
  const manage = can(user.role, "products.manage");

  return (
    <>
      <PageHeader
        title={product.name}
        subtitle={`${product.code} · ${product.category.name} · ${money(product.sellingPrice)}`}
        actions={
          <>
            <Link href="/products" className="btn-secondary">Back</Link>
            {manage && (
              <ActionForm action={setProductActive} confirm={product.isActive ? "Deactivate this product? It will be hidden from sales and orders." : undefined}>
                <input type="hidden" name="id" value={product.id} />
                <input type="hidden" name="active" value={product.isActive ? "0" : "1"} />
                <SubmitButton className={product.isActive ? "btn-danger" : "btn-primary"}>{product.isActive ? "Deactivate" : "Reactivate"}</SubmitButton>
              </ActionForm>
            )}
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          {manage ? (
            <Section title="Product details"><div className="p-5"><ProductForm product={product} categories={categories} canChangePrice={can(user.role, "products.changePrice")} /></div></Section>
          ) : (
            <Section title="Product details">
              <dl className="grid gap-3 p-5 text-sm sm:grid-cols-2">
                <div><dt className="label">Code</dt><dd>{product.code}</dd></div>
                <div><dt className="label">Category</dt><dd>{product.category.name}</dd></div>
                <div><dt className="label">Price</dt><dd>{money(product.sellingPrice)}</dd></div>
                <div><dt className="label">Status</dt><dd>{product.isActive ? "Active" : "Inactive"}</dd></div>
                <div className="sm:col-span-2"><dt className="label">Description</dt><dd>{product.description}</dd></div>
              </dl>
            </Section>
          )}
          <Section title="Recent stock movements">
            {movements.length === 0 ? <Empty>No stock movements recorded.</Empty> : (
              <table className="table">
                <thead><tr><th>When</th><th>Type</th><th className="text-right">Change</th><th className="text-right">Balance</th><th>Reference</th><th>By</th></tr></thead>
                <tbody>
                  {movements.map((m) => (
                    <tr key={m.id}>
                      <td>{dateTime(m.createdAt)}</td>
                      <td>{label(m.movementType)}</td>
                      <td className={`text-right font-medium ${Number(m.quantity) < 0 ? "text-red-600" : "text-emerald-600"}`}>{Number(m.quantity) > 0 ? "+" : ""}{qty(m.quantity)}</td>
                      <td className="text-right">{qty(m.balanceAfter)}</td>
                      <td className="font-mono text-xs">{m.reference}{m.reason && <div className="font-sans text-stone-500">{m.reason}</div>}</td>
                      <td>{m.user.fullName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>
        </div>
        <div className="space-y-6">
          <Section title="Availability">
            <div className="p-5 text-sm">
              {product.trackStock ? <div className="text-3xl font-bold">{product.stockQty} <span className="text-base font-normal text-stone-500">in stock</span></div> : <Badge tone="blue">Made to order — stock not tracked</Badge>}
              <div className="mt-3 text-stone-600">Recipe: {product.recipes[0] ? <Link className="link" href={`/recipes/${product.recipes[0].id}`}>{product.recipes[0].name}</Link> : "none defined"}</div>
            </div>
          </Section>
          {product.trackStock && can(user.role, "stock.adjust") && (
            <Section title="Record waste">
              <ActionForm action={recordProductWaste} className="space-y-3 p-5" resetOnSuccess>
                <input type="hidden" name="id" value={product.id} />
                <Field label="Quantity"><input name="quantity" type="number" min="1" step="1" className="input" required /></Field>
                <Field label="Reason"><input name="reason" className="input" placeholder="e.g. Unsold at end of day" required /></Field>
                <SubmitButton className="btn-secondary">Record waste</SubmitButton>
              </ActionForm>
            </Section>
          )}
          <Section title="Price history">
            {priceHistory.length === 0 ? <Empty>No price changes recorded.</Empty> : (
              <ul className="divide-y divide-stone-100 text-sm">
                {priceHistory.map((h) => {
                  const d = JSON.parse(h.details ?? "{}");
                  return <li key={h.id} className="px-5 py-2.5"><span className="font-medium">MVR {d.from} → MVR {d.to}</span><div className="text-xs text-stone-500">{h.user.fullName} · {dateTime(h.createdAt)}</div></li>;
                })}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
