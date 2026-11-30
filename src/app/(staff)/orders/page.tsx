import Link from "next/link";
import type { Prisma, OrderStatus } from "@prisma/client";
import { Plus, ReceiptText, Search } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { money, dateTime, label } from "@/lib/format";
import { linkClass } from "@/lib/ui";
import { PageHeader } from "@/components/page-header";
import { Indicator, StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { LinkTabs } from "@/components/link-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const STATUSES: OrderStatus[] = ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION", "COLLECTED", "CANCELLED"];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; from?: string; to?: string; special?: string }> }) {
  const user = await requirePermission("orders.view");
  const sp = await searchParams;
  const status = sp.status ?? "open";
  const where: Prisma.CustomerOrderWhereInput = {
    ...(status === "open" ? { status: { notIn: ["COLLECTED", "CANCELLED"] } } : status !== "all" ? { status: status as OrderStatus } : {}),
    ...(sp.q ? { OR: [{ reference: { contains: sp.q } }, { customer: { fullName: { contains: sp.q } } }, { customer: { phone: { contains: sp.q } } }] } : {}),
    ...(sp.special ? { isSpecial: true } : {}),
    ...(sp.from || sp.to ? { collectionAt: { ...(sp.from ? { gte: new Date(sp.from + "T00:00:00") } : {}), ...(sp.to ? { lte: new Date(sp.to + "T23:59:59") } : {}) } } : {}),
  };
  const [orders, counts] = await Promise.all([
    prisma.customerOrder.findMany({ where, include: { customer: true, _count: { select: { items: true } } }, orderBy: { collectionAt: status === "open" ? "asc" : "desc" }, take: 200 }),
    prisma.customerOrder.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const openCount = counts.filter((c) => c.status !== "COLLECTED" && c.status !== "CANCELLED").reduce((s, c) => s + c._count, 0);
  const qs = (s: string) => `/orders?status=${s}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`;

  return (
    <>
      <PageHeader title="Customer orders" description="Track orders from received to collected" actions={can(user.role, "orders.create") && <Button asChild><Link href="/orders/new"><Plus data-icon="inline-start" />New order</Link></Button>} />
      <LinkTabs active={status} items={[{ key: "open", label: `Open (${openCount})`, href: qs("open") }, ...STATUSES.map((s) => ({ key: s, label: `${label(s)} (${count(s)})`, href: qs(s) })), { key: "all", label: "All", href: qs("all") }]} />
      <form className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="status" value={status} />
        <InputGroup className="w-full sm:w-80">
          <InputGroupAddon><Search /></InputGroupAddon>
          <InputGroupInput name="q" defaultValue={sp.q} placeholder="Reference, customer name or phone" aria-label="Search orders" />
        </InputGroup>
        <Input type="date" name="from" defaultValue={sp.from} className="w-40" aria-label="Collection from" />
        <Input type="date" name="to" defaultValue={sp.to} className="w-40" aria-label="Collection to" />
        <div className="flex items-center gap-2 px-1"><Checkbox id="special" name="special" value="1" defaultChecked={!!sp.special} /><Label htmlFor="special" className="font-normal">Special orders only</Label></div>
        <Button type="submit" variant="outline">Search</Button>
      </form>
      <Card className="gap-0 py-0">
        {orders.length === 0 ? <EmptyState icon={ReceiptText} title="No orders found" /> : (
          <Table>
            <TableHeader><TableRow><TableHead className="pl-4">Reference</TableHead><TableHead>Customer</TableHead><TableHead>Collection</TableHead><TableHead className="text-right">Items</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Type</TableHead><TableHead className="pr-4">Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {orders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="pl-4"><Link href={`/orders/${o.id}`} className={linkClass}>{o.reference}</Link></TableCell>
                  <TableCell>{o.customer.fullName}<div className="text-xs text-muted-foreground">{o.customer.phone}</div></TableCell>
                  <TableCell>{dateTime(o.collectionAt)}</TableCell>
                  <TableCell className="text-right tabular-nums">{o._count.items}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(o.totalCost)}</TableCell>
                  <TableCell>{o.isSpecial ? <Indicator tone="special">Special</Indicator> : <span className="text-muted-foreground">Standard</span>}</TableCell>
                  <TableCell className="pr-4"><StatusBadge status={o.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
