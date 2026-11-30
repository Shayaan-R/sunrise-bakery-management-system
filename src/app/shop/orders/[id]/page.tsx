import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money, dateTime, label } from "@/lib/format";
import { PageHeader, Section, StatusBadge, Alert } from "@/components/ui";

const FLOW = ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION", "COLLECTED"];

export default async function MyOrder({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("shop.use");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  // Customers can only see their own orders.
  const o = await prisma.customerOrder.findFirst({ where: { id, customer: { userId: user.id } }, include: { items: { include: { product: true } } } });
  if (!o) notFound();
  const step = FLOW.indexOf(o.status);
  return (
    <>
      <PageHeader title={`Order ${o.reference}`} subtitle={`Collection ${dateTime(o.collectionAt)}`} actions={<><Link href="/shop/orders" className="btn-secondary">Back</Link><StatusBadge status={o.status} /></>} />
      {o.status === "CANCELLED" ? <div className="mb-6"><Alert tone="red" title="This order was cancelled">{o.cancellationReason}</Alert></div> : (
        <ol className="card card-pad mb-6 grid grid-cols-5 gap-2 text-center text-xs">
          {FLOW.map((s, i) => <li key={s} className={`rounded-lg px-2 py-2 font-medium ${i < step ? "bg-emerald-50 text-emerald-700" : i === step ? "bg-brand-600 text-white" : "bg-stone-100 text-stone-500"}`}>{label(s)}</li>)}
        </ol>
      )}
      <Section title="Items" className="max-w-3xl">
        <table className="table">
          <thead><tr><th>Product</th><th className="text-right">Qty</th><th className="text-right">Price</th><th className="text-right">Total</th></tr></thead>
          <tbody>
            {o.items.map((i) => <tr key={i.id}><td>{i.product.name}</td><td className="text-right">{i.quantity}</td><td className="text-right">{money(i.unitPrice)}</td><td className="text-right">{money(Number(i.unitPrice) * i.quantity)}</td></tr>)}
            <tr><td colSpan={3} className="text-right font-semibold">Total (pay on collection)</td><td className="text-right font-bold">{money(o.totalCost)}</td></tr>
          </tbody>
        </table>
        {o.isSpecial && <div className="border-t border-stone-100 p-5 text-sm"><strong>Your design:</strong> {o.cakeSize} · {o.flavour} · {o.designNotes}</div>}
      </Section>
    </>
  );
}
