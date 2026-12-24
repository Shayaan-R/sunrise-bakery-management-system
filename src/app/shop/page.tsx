// Module owner: Ahmed Razan Ali Naseer (25046914). Practice project, written with AI assistance.
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDateTime, money } from "@/lib/utils";
import { AdminService } from "@/services/AdminService";
import { ProductService } from "@/services/ProductService";
import { changePassword, createOrder, logout } from "@/app/actions";
import { ActionButton, PasswordSheet, ShopOrder } from "@/components/forms";
import { LogOut } from "lucide-react";
import { BrandMark, EmptyRow, PageHeader, Section, StatusBadge, TabLinks } from "@/components/layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const TABS = [{ value: "products", label: "Products and ordering" }, { value: "orders", label: "My orders" }];

/** The customer area: browse products, submit standard or special orders, and view order status. */
export default async function ShopPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser("shop.use");
  const sp = await searchParams;
  // "order" was the old address of the order form, which is now part of the products page.
  const tab = sp.tab === "orders" ? "orders" : "products";
  const { customerAccess } = await AdminService.settings();
  const [products, orders] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true }, include: { category: true }, orderBy: [{ category: { name: "asc" } }, { name: "asc" }] }),
    prisma.customerOrder.findMany({ where: { customer: { userId: user.id } }, include: { items: { include: { product: true } } }, orderBy: { id: "desc" } }),
  ]);

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-20 border-b bg-background">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 md:px-6">
          <BrandMark />
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted-foreground sm:inline">Signed in as <span className="font-medium text-foreground">{user.name}</span></span>
            <PasswordSheet action={changePassword} />
            <ActionButton action={logout} values={{}} label="Sign out" variant="ghost" size="default" icon={<LogOut />} />
          </div>
        </div>
      </header>
    <main className="mx-auto flex max-w-7xl flex-col gap-6 p-4 md:p-6">
      <PageHeader
        title={tab === "orders" ? "My orders" : "Order for collection"}
        description={tab === "orders" ? "Every order you have placed, newest first, with its current status." : "Tap products to add them, choose when you will collect, then submit. The bakery confirms each order before preparing it."}
      />
      {!customerAccess ? (
        <Alert>
          <AlertTitle>Online ordering is currently unavailable</AlertTitle>
          <AlertDescription>Please contact the bakery to place an order or to ask about an existing one.</AlertDescription>
        </Alert>
      ) : (
        <>
          <TabLinks base="/shop" current={tab} tabs={TABS} />
          {tab === "products" && (
            <ShopOrder
              action={createOrder}
              products={products.map((p) => ({
                id: p.id, name: p.name, category: p.category.name, price: Number(p.sellingPrice), stock: p.stockQty,
                imageUpdatedAt: p.imageUpdatedAt?.toISOString() ?? null, description: p.description, availability: ProductService.availability(p),
              }))}
            />
          )}
          {tab === "orders" && (
            <Section title="Orders">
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
    </div>
  );
}
