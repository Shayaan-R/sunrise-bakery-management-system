import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money, dateTime, label } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function SaleDetail({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("sales.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const s = await prisma.sale.findUnique({ where: { id }, include: { staff: true, items: { include: { product: true } } } });
  if (!s) notFound();
  return (
    <>
      <PageHeader back={{ href: "/sales/history", label: "Sales history" }} title={`Sale ${s.reference}`} description={`${dateTime(s.saleDate)}, recorded by ${s.staff.fullName}, paid by ${label(s.paymentMethod).toLowerCase()}`} />
      <Card className="max-w-3xl gap-0 py-0">
        <Table>
          <TableHeader><TableRow><TableHead className="pl-4">Product</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead className="text-right">Unit price</TableHead><TableHead className="pr-4 text-right">Line total</TableHead></TableRow></TableHeader>
          <TableBody>
            {s.items.map((i) => <TableRow key={i.id}><TableCell className="pl-4">{i.product.name}</TableCell><TableCell className="text-right tabular-nums">{i.quantity}</TableCell><TableCell className="text-right tabular-nums">{money(i.unitPrice)}</TableCell><TableCell className="pr-4 text-right tabular-nums">{money(Number(i.unitPrice) * i.quantity)}</TableCell></TableRow>)}
          </TableBody>
          <TableFooter><TableRow><TableCell colSpan={3} className="pl-4 text-right">Total</TableCell><TableCell className="pr-4 text-right text-base tabular-nums">{money(s.total)}</TableCell></TableRow></TableFooter>
        </Table>
      </Card>
    </>
  );
}
