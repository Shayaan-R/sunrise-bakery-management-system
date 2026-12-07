import Link from "next/link";
import type { OrderStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser, can } from "@/lib/auth";
import { STATUS_LABELS, dayRange, fmtDateTime, money } from "@/lib/utils";
import { createOrder } from "@/app/actions";
import { FormSheet, OrderFields } from "@/components/forms";
import { EmptyRow, FilterBar, FilterField, PAGE_SIZE, PageHeader, Pager, Section, StatusBadge } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const STATUSES: OrderStatus[] = ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION", "COLLECTED", "CANCELLED"];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser("orders.view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where = {
    ...(STATUSES.includes(sp.status as OrderStatus) ? { status: sp.status as OrderStatus } : {}),
    ...(sp.type === "special" ? { isSpecial: true } : sp.type === "standard" ? { isSpecial: false } : {}),
    ...(sp.q ? { OR: [{ reference: { contains: sp.q } }, { customer: { name: { contains: sp.q } } }, { customer: { phone: { contains: sp.q } } }] } : {}),
    ...(sp.from && sp.to ? { collectionAt: dayRange(sp.from, sp.to) } : {}),
  };
  const [orders, total, products] = await Promise.all([
    prisma.customerOrder.findMany({ where, include: { customer: true, _count: { select: { items: true } } }, orderBy: { id: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.customerOrder.count({ where }),
    prisma.product.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <>
      <PageHeader title="Customer Orders" description="Standard and special orders, from Received through to Collected or Cancelled.">
        {can(user.role, "orders.manage") && (
          <FormSheet trigger="New order" title="New customer order" description="The total is calculated from the current product prices." action={createOrder} submitLabel="Create order">
            <OrderFields withCustomer products={products.map((p) => ({ value: String(p.id), label: `${p.name} (${money(p.sellingPrice)})`, price: Number(p.sellingPrice) }))} />
          </FormSheet>
        )}
      </PageHeader>
      <Section title="Orders">
        <div className="flex flex-col gap-4">
          <FilterBar clearHref="/orders">
            <FilterField label="Search reference, customer or phone"><Input name="q" defaultValue={sp.q} className="w-64" /></FilterField>
            <FilterField label="Status">
              <NativeSelect name="status" defaultValue={sp.status ?? ""}>
                <NativeSelectOption value="">All statuses</NativeSelectOption>
                {STATUSES.map((s) => <NativeSelectOption key={s} value={s}>{STATUS_LABELS[s]}</NativeSelectOption>)}
              </NativeSelect>
            </FilterField>
            <FilterField label="Order type">
              <NativeSelect name="type" defaultValue={sp.type ?? ""}>
                <NativeSelectOption value="">All orders</NativeSelectOption>
                <NativeSelectOption value="standard">Standard</NativeSelectOption>
                <NativeSelectOption value="special">Special</NativeSelectOption>
              </NativeSelect>
            </FilterField>
            <FilterField label="Collection from"><Input type="date" name="from" defaultValue={sp.from} /></FilterField>
            <FilterField label="Collection to"><Input type="date" name="to" defaultValue={sp.to} /></FilterField>
          </FilterBar>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference</TableHead><TableHead>Customer</TableHead><TableHead>Order date</TableHead><TableHead>Collection</TableHead>
                <TableHead>Type</TableHead><TableHead className="text-right">Items</TableHead><TableHead className="text-right">Total cost</TableHead><TableHead>Status</TableHead><TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.length === 0 && <EmptyRow columns={9} text="No orders match these filters." />}
              {orders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-medium">{o.reference}</TableCell>
                  <TableCell>{o.customer.name}</TableCell>
                  <TableCell>{fmtDateTime(o.orderDate)}</TableCell>
                  <TableCell>{fmtDateTime(o.collectionAt)}</TableCell>
                  <TableCell>{o.isSpecial ? "Special" : "Standard"}</TableCell>
                  <TableCell className="text-right">{o._count.items}</TableCell>
                  <TableCell className="text-right">{money(o.totalCost)}</TableCell>
                  <TableCell><StatusBadge status={o.status} /></TableCell>
                  <TableCell className="text-right"><Button variant="outline" size="sm" asChild><Link href={`/orders/${o.id}`}>Open</Link></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pager base="/orders" params={sp} page={page} total={total} />
        </div>
      </Section>
    </>
  );
}
