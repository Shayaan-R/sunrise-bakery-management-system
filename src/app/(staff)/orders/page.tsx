// Module owner: Ahmed Razan Ali Naseer (25046914). Practice project, written with AI assistance.
import Link from "next/link";
import type { OrderStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser, can } from "@/lib/auth";
import { STATUS_LABELS, dayRange, fmtDateTime, isoDate, money, today } from "@/lib/utils";
import { TRANSITIONS } from "@/services/OrderService";
import { changeOrderStatus, createOrder } from "@/app/actions";
import { Choice, ActionButton, FormSheet, OrderFields, DatePicker } from "@/components/forms";
import { EmptyRow, FilterBar, FilterField, PAGE_SIZE, PageHeader, Pager, Section, SortHead, StatusBadge, TabLinks } from "@/components/layout";
import { readSort, type SortDir } from "@/lib/sort";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const STATUSES: OrderStatus[] = ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION", "COLLECTED", "CANCELLED"];
const OPEN: OrderStatus[] = ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION"];
const TABS = [{ value: "open", label: "Open" }, { value: "due", label: "Due today" }, { value: "ready", label: "Ready for collection" }, { value: "all", label: "All orders" }];
/** The label of the one-click button that moves an order on to its next status. */
const NEXT_LABEL: Partial<Record<OrderStatus, string>> = { CONFIRMED: "Confirm", IN_PREPARATION: "Start preparing", READY_FOR_COLLECTION: "Ready", COLLECTED: "Collected" };

const ORDER_SORT: Record<string, (d: SortDir) => object> = {
  reference: (d) => ({ reference: d }),
  customer: (d) => ({ customer: { name: d } }),
  collection: (d) => ({ collectionAt: d }),
  total: (d) => ({ totalCost: d }),
  status: (d) => ({ status: d }),
};

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser("orders.view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  // Open orders come first, soonest collection at the top. A status filter on its own searches every order.
  const tab = TABS.some((t) => t.value === sp.tab) ? sp.tab! : sp.status ? "all" : "open";
  const day = isoDate(today());
  const where = {
    ...(tab === "open" ? { status: { in: OPEN } } : tab === "due" ? { status: { in: OPEN }, collectionAt: dayRange(day, day) } : tab === "ready" ? { status: "READY_FOR_COLLECTION" as const } : {}),
    ...(STATUSES.includes(sp.status as OrderStatus) ? { status: sp.status as OrderStatus } : {}),
    ...(sp.type === "special" ? { isSpecial: true } : sp.type === "standard" ? { isSpecial: false } : {}),
    ...(sp.q ? { OR: [{ reference: { contains: sp.q } }, { customer: { name: { contains: sp.q } } }, { customer: { phone: { contains: sp.q } } }] } : {}),
    ...(sp.from && sp.to ? { collectionAt: dayRange(sp.from, sp.to) } : {}),
  };
  // Open orders: soonest collection first. All orders: newest first.
  const t = { base: "/orders", params: sp, sort: readSort(sp, Object.keys(ORDER_SORT), tab === "all" ? { key: "reference", dir: "desc" } : { key: "collection", dir: "asc" }) };
  const [orders, total, products] = await Promise.all([
    prisma.customerOrder.findMany({
      where,
      include: { customer: true, items: { select: { prepared: true } } },
      orderBy: [ORDER_SORT[t.sort.key](t.sort.dir), { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.customerOrder.count({ where }),
    prisma.product.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);
  const customers = can(user.role, "orders.manage") ? await prisma.customer.findMany({ select: { name: true, phone: true }, orderBy: { name: "asc" } }) : [];
  const canManage = can(user.role, "orders.manage");

  return (
    <>
      <PageHeader title="Customer Orders" description="Standard and special orders, from Received through to Collected or Cancelled.">
        {can(user.role, "orders.manage") && (
          <FormSheet trigger="New order" title="New customer order" description="The total is calculated from the current product prices." action={createOrder} submitLabel="Create order">
            <OrderFields withCustomer customers={customers} products={products.map((p) => ({ value: String(p.id), label: `${p.name} (${money(p.sellingPrice)}, ${p.stockQty} in stock)`, price: Number(p.sellingPrice) }))} />
          </FormSheet>
        )}
      </PageHeader>
      <TabLinks base="/orders" current={tab} tabs={TABS} />
      <Section title={TABS.find((t) => t.value === tab)!.label}>
        <div className="flex flex-col gap-4">
          <FilterBar clearHref={`/orders?tab=${tab}`} hidden={{ tab }}>
            <FilterField label="Search reference, customer or phone"><Input name="q" defaultValue={sp.q} className="w-64" /></FilterField>
            <FilterField label="Status">
              <Choice name="status" defaultValue={sp.status ?? ""} className="w-44" emptyLabel="All statuses" options={STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))} />
            </FilterField>
            <FilterField label="Order type">
              <Choice name="type" defaultValue={sp.type ?? ""} className="w-44" emptyLabel="All orders" options={[{ value: "standard", label: "Standard" }, { value: "special", label: "Special" }]} />
            </FilterField>
            <FilterField label="Collection from"><DatePicker name="from" defaultValue={sp.from} clearable placeholder="Any date" className="w-40" /></FilterField>
            <FilterField label="Collection to"><DatePicker name="to" defaultValue={sp.to} clearable placeholder="Any date" className="w-40" /></FilterField>
          </FilterBar>
          <Table>
            <TableHeader>
              <TableRow>
                <SortHead table={t} column="reference" label="Reference and type" first="desc" /><SortHead table={t} column="customer" label="Customer" /><SortHead table={t} column="collection" label="Collection" />
                <SortHead table={t} column="total" label="Total cost" align="right" first="desc" /><SortHead table={t} column="status" label="Status" /><TableHead><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.length === 0 && <EmptyRow columns={6} text="No orders match these filters." />}
              {orders.map((o) => {
                const next = TRANSITIONS[o.status].find((t) => t !== "CANCELLED");
                const waiting = o.items.filter((i) => !i.prepared).length;
                return (
                <TableRow key={o.id}>
                  <TableCell className="min-w-40 whitespace-normal">
                    <Link href={`/orders/${o.id}`} className="font-medium underline-offset-4 hover:underline">{o.reference}</Link>
                    <p className="text-xs text-muted-foreground">{o.isSpecial ? "Special" : "Standard"}, ordered {fmtDateTime(o.orderDate)}</p>
                  </TableCell>
                  <TableCell>{o.customer.name}<p className="text-xs text-muted-foreground">{o.customer.phone}</p></TableCell>
                  <TableCell>{fmtDateTime(o.collectionAt)}</TableCell>
                  <TableCell className="text-right">{money(o.totalCost)}<p className="text-xs text-muted-foreground">{o.items.length} item(s)</p></TableCell>
                  <TableCell><StatusBadge status={o.status} /></TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      {canManage && next && (next === "READY_FOR_COLLECTION" && waiting > 0
                        ? <Button variant="outline" size="sm" asChild><Link href={`/orders/${o.id}`}>{waiting} to prepare</Link></Button>
                        : <ActionButton action={changeOrderStatus} values={{ id: o.id, status: next }} label={NEXT_LABEL[next]!} />)}
                      <Button variant="ghost" size="sm" asChild><Link href={`/orders/${o.id}`}>Open</Link></Button>
                    </div>
                  </TableCell>
                </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <Pager base="/orders" params={sp} page={page} total={total} />
        </div>
      </Section>
    </>
  );
}
