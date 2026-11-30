import Link from "next/link";
import type { PaymentMethod, Prisma } from "@prisma/client";
import { Store } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money, dateTime, label, isoDate } from "@/lib/format";
import { linkClass } from "@/lib/ui";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function SalesHistory({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; method?: string }> }) {
  await requirePermission("sales.view");
  const sp = await searchParams;
  const from = sp.from ?? isoDate();
  const to = sp.to ?? isoDate();
  const where: Prisma.SaleWhereInput = {
    saleDate: { gte: new Date(from + "T00:00:00"), lte: new Date(to + "T23:59:59") },
    ...(sp.method ? { paymentMethod: sp.method as PaymentMethod } : {}),
  };
  const [sales, agg] = await Promise.all([
    prisma.sale.findMany({ where, include: { staff: true, _count: { select: { items: true } } }, orderBy: { saleDate: "desc" }, take: 300 }),
    prisma.sale.aggregate({ where, _sum: { total: true }, _count: true, _avg: { total: true } }),
  ]);
  return (
    <>
      <PageHeader title="Sales history" back={{ href: "/sales", label: "Counter sales" }} />
      <form className="flex flex-wrap items-center gap-2">
        <Input type="date" name="from" defaultValue={from} className="w-40" aria-label="From" />
        <Input type="date" name="to" defaultValue={to} className="w-40" aria-label="To" />
        <NativeSelect name="method" defaultValue={sp.method ?? ""} aria-label="Payment method">
          <NativeSelectOption value="">All payment methods</NativeSelectOption>
          {["CASH", "CARD", "BANK_TRANSFER", "OTHER"].map((m) => <NativeSelectOption key={m} value={m}>{label(m)}</NativeSelectOption>)}
        </NativeSelect>
        <Button type="submit" variant="outline">Show</Button>
      </form>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Sales" value={agg._count} />
        <StatCard label="Revenue" value={money(agg._sum.total)} />
        <StatCard label="Average sale" value={money(agg._avg.total)} />
      </div>
      <Card className="gap-0 py-0">
        {sales.length === 0 ? <EmptyState icon={Store} title="No sales in this period" /> : (
          <Table>
            <TableHeader><TableRow><TableHead className="pl-4">Reference</TableHead><TableHead>Date and time</TableHead><TableHead>Staff member</TableHead><TableHead className="text-right">Items</TableHead><TableHead>Payment</TableHead><TableHead className="pr-4 text-right">Total</TableHead></TableRow></TableHeader>
            <TableBody>
              {sales.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="pl-4"><Link href={`/sales/${s.id}`} className={linkClass}>{s.reference}</Link></TableCell>
                  <TableCell>{dateTime(s.saleDate)}</TableCell>
                  <TableCell>{s.staff.fullName}</TableCell>
                  <TableCell className="text-right tabular-nums">{s._count.items}</TableCell>
                  <TableCell>{label(s.paymentMethod)}</TableCell>
                  <TableCell className="pr-4 text-right tabular-nums">{money(s.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
