import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDateTime, money } from "@/lib/utils";
import { AdminService } from "@/services/AdminService";
import { ProductService } from "@/services/ProductService";
import { createOrder, logout } from "@/app/actions";
import { ActionButton, ActionForm, OrderFields } from "@/components/forms";
import { EmptyRow, FilterBar, FilterField, PageHeader, Section, StatusBadge, TabLinks } from "@/components/layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const TABS = [{ value: "products", label: "Products" }, { value: "order", label: "Place an Order" }, { value: "orders", label: "My Orders" }];

/** The customer area: browse products, submit standard or special orders, and view order status. */
export default async function ShopPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser("shop.use");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.value === sp.tab) ? sp.tab! : "products";
  const { customerAccess } = await AdminService.settings();
  const [categories, products, orders] = await Promise.all([
    prisma.productCategory.findMany({ orderBy: { name: "asc" } }),
    prisma.product.findMany({
      where: { isActive: true, ...(sp.q ? { name: { contains: sp.q } } : {}), ...(Number(sp.category) ? { categoryId: Number(sp.category) } : {}) },
      include: { category: true }, orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
    }),
    prisma.customerOrder.findMany({ where: { customer: { userId: user.id } }, include: { items: { include: { product: true } } }, orderBy: { id: "desc" } }),
  ]);

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-5 p-4 md:p-6">
      <PageHeader title="Sunrise Bakery" description={`Signed in as ${user.name}`}>
        <ActionButton action={logout} values={{}} label="Sign out" size="default" />
      </PageHeader>
      {!customerAccess ? (
        <Alert>
          <AlertTitle>Online ordering is currently unavailable</AlertTitle>
          <AlertDescription>Please contact the bakery to place an order or to ask about an existing one.</AlertDescription>
        </Alert>
      ) : (
        <>
          <TabLinks base="/shop" current={tab} tabs={TABS} />
          {tab === "products" && (
            <Section title="Our products">
              <div className="flex flex-col gap-4">
                <FilterBar clearHref="/shop">
                  <FilterField label="Search by name"><Input name="q" defaultValue={sp.q} className="w-56" /></FilterField>
                  <FilterField label="Category">
                    <NativeSelect name="category" defaultValue={sp.category ?? ""}>
                      <NativeSelectOption value="">All categories</NativeSelectOption>
                      {categories.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
                    </NativeSelect>
                  </FilterField>
                </FilterBar>
                <Table>
                  <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Category</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Price</TableHead><TableHead>Availability today</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {products.length === 0 && <EmptyRow columns={5} text="No products match your search." />}
                    {products.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.name}</TableCell><TableCell>{p.category.name}</TableCell>
                        <TableCell className="max-w-72 whitespace-normal text-muted-foreground">{p.description}</TableCell>
                        <TableCell className="text-right">{money(p.sellingPrice)}</TableCell><TableCell><StatusBadge status={ProductService.availability(p)} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <p className="text-sm text-muted-foreground">Products that are out of stock today can still be ordered for a later collection date. <Link href="/shop?tab=order" className="underline">Place an order</Link>.</p>
              </div>
            </Section>
          )}
          {tab === "order" && (
            <Section title="Place an order" description="Choose your products and when you would like to collect them. Tick Special order for a custom cake.">
              <div className="max-w-2xl">
                <ActionForm action={createOrder} submitLabel="Submit order">
                  <OrderFields withCustomer={false} products={products.map((p) => ({ value: String(p.id), label: `${p.name} (${money(p.sellingPrice)})`, price: Number(p.sellingPrice) }))} />
                </ActionForm>
              </div>
            </Section>
          )}
          {tab === "orders" && (
            <Section title="My orders">
              <Table>
                <TableHeader><TableRow><TableHead>Reference</TableHead><TableHead>Ordered</TableHead><TableHead>Collection</TableHead><TableHead>Items</TableHead><TableHead className="text-right">Total cost</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                <TableBody>
                  {orders.length === 0 && <EmptyRow columns={6} text="You have not placed any orders yet." />}
                  {orders.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-medium">{o.reference}</TableCell><TableCell>{fmtDateTime(o.orderDate)}</TableCell><TableCell>{fmtDateTime(o.collectionAt)}</TableCell>
                      <TableCell className="whitespace-normal">
                        {o.items.map((i) => `${i.quantity} x ${i.product.name}`).join(", ")}
                        {o.isSpecial && <div className="text-muted-foreground">Special order: {o.cakeSize}, {o.flavour}. {o.designNotes}</div>}
                        {o.status === "CANCELLED" && <div className="text-muted-foreground">Cancelled: {o.cancelReason}</div>}
                      </TableCell>
                      <TableCell className="text-right">{money(o.totalCost)}</TableCell><TableCell><StatusBadge status={o.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Section>
          )}
        </>
      )}
    </main>
  );
}
