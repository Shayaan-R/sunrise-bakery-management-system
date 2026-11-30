import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money, dateTime, label } from "@/lib/format";
import { PageHeader, Section } from "@/components/ui";

export default async function SaleDetail({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("sales.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const s = await prisma.sale.findUnique({ where: { id }, include: { staff: true, items: { include: { product: true } } } });
  if (!s) notFound();
  return (
    <>
      <PageHeader title={`Sale ${s.reference}`} subtitle={`${dateTime(s.saleDate)} · ${s.staff.fullName} · ${label(s.paymentMethod)}`} actions={<Link href="/sales/history" className="btn-secondary">Back</Link>} />
      <Section title="Items" className="max-w-3xl">
        <table className="table">
          <thead><tr><th>Product</th><th className="text-right">Qty</th><th className="text-right">Unit price</th><th className="text-right">Line total</th></tr></thead>
          <tbody>
            {s.items.map((i) => <tr key={i.id}><td>{i.product.name}</td><td className="text-right">{i.quantity}</td><td className="text-right">{money(i.unitPrice)}</td><td className="text-right">{money(Number(i.unitPrice) * i.quantity)}</td></tr>)}
            <tr><td colSpan={3} className="text-right font-semibold">Total</td><td className="text-right text-base font-bold">{money(s.total)}</td></tr>
          </tbody>
        </table>
      </Section>
    </>
  );
}
