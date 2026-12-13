import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { STATUS_LABELS, addDays, dayRange, fmtDate, fmtDateTime, isoDate, money, parseDate, today } from "@/lib/utils";
import { Choice, EmptyRow, FilterBar, FilterField, PAGE_SIZE, PageHeader, Pager, Section, Stat } from "@/components/layout";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const METHODS = ["CASH", "CARD", "BANK_TRANSFER"] as const;
const validDate = (v: string | undefined, fallback: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : fallback);

/** Every counter sale, filtered by date range, payment method, staff member and product. */
export default async function SalesHistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireUser("sales.record");
  const sp = await searchParams;
  const to = validDate(sp.to, isoDate(today()));
  const from = validDate(sp.from, isoDate(addDays(parseDate(to), -6)));
  const page = Math.max(1, Number(sp.page) || 1);
  const method = METHODS.find((m) => m === sp.method);
  const staffId = Number(sp.staff) || undefined;
  const q = sp.q?.trim();

  const where: Prisma.SaleWhereInput = {
    saleDate: dayRange(from, to),
    ...(method ? { paymentMethod: method } : {}),
    ...(staffId ? { staffId } : {}),
    ...(q ? { OR: [{ reference: { contains: q } }, { items: { some: { product: { name: { contains: q } } } } }] } : {}),
  };
  const [sales, total, sums, byMethod, staff] = await Promise.all([
    prisma.sale.findMany({ where, include: { staff: true, items: { include: { product: true } } }, orderBy: { id: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.sale.count({ where }),
    prisma.sale.aggregate({ where, _sum: { total: true } }),
    prisma.sale.groupBy({ by: ["paymentMethod"], where, _sum: { total: true } }),
    prisma.user.findMany({ where: { sales: { some: {} } }, select: { id: true, fullName: true }, orderBy: { fullName: "asc" } }),
  ]);
  const revenue = Number(sums._sum.total ?? 0);
  const methodTotal = (m: string) => money(Number(byMethod.find((b) => b.paymentMethod === m)?._sum.total ?? 0));

  return (
    <>
      <PageHeader title="Sales History" description="Every sale recorded at the counter. Choose dates, a payment method, a staff member or search by reference or product." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Sales" value={total} hint={`${fmtDate(parseDate(from))} to ${fmtDate(parseDate(to))}`} />
        <Stat label="Revenue" value={money(revenue)} hint={total ? `Average ${money(revenue / total)} per sale` : undefined} />
        <Stat label="Cash" value={methodTotal("CASH")} />
        <Stat label="Card" value={methodTotal("CARD")} hint={`Bank transfer ${methodTotal("BANK_TRANSFER")}`} />
      </div>
      <Section title="Sales">
        <div className="flex flex-col gap-4">
          <FilterBar clearHref="/sales/history">
            <FilterField label="From"><Input type="date" name="from" defaultValue={from} max={to} className="w-40" /></FilterField>
            <FilterField label="To"><Input type="date" name="to" defaultValue={to} max={isoDate(today())} className="w-40" /></FilterField>
            <FilterField label="Payment method">
              <Choice name="method" defaultValue={method ?? ""} className="w-44" emptyLabel="All methods" options={METHODS.map((m) => ({ value: m, label: STATUS_LABELS[m] }))} />
            </FilterField>
            <FilterField label="Staff member">
              <Choice name="staff" defaultValue={staffId ? String(staffId) : ""} className="w-44" emptyLabel="All staff" options={staff.map((u) => ({ value: String(u.id), label: u.fullName }))} />
            </FilterField>
            <FilterField label="Reference or product"><Input type="search" name="q" defaultValue={q} placeholder="For example Croissant" className="w-64" /></FilterField>
          </FilterBar>
          <Table>
            <TableHeader><TableRow><TableHead>Reference</TableHead><TableHead>Date and time</TableHead><TableHead>Staff member</TableHead><TableHead>Products sold</TableHead><TableHead>Payment method</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
            <TableBody>
              {sales.length === 0 && <EmptyRow columns={6} text="No sales match these filters." />}
              {sales.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.reference}</TableCell>
                  <TableCell>{fmtDateTime(s.saleDate)}</TableCell>
                  <TableCell>{s.staff.fullName}</TableCell>
                  <TableCell className="whitespace-normal">{s.items.map((i) => `${i.quantity} x ${i.product.name}`).join(", ")}</TableCell>
                  <TableCell>{STATUS_LABELS[s.paymentMethod]}</TableCell>
                  <TableCell className="text-right">{money(s.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pager base="/sales/history" params={sp} page={page} total={total} />
        </div>
      </Section>
    </>
  );
}
