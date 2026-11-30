import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { date, qty, dateTime } from "@/lib/format";
import { PageHeader, Section } from "@/components/ui";

export default async function DeliveryDetail({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("deliveries.receive");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const d = await prisma.ingredientDelivery.findUnique({ where: { id }, include: { supplier: true, receivedBy: true, batches: { include: { ingredient: true } } } });
  if (!d) notFound();
  return (
    <>
      <PageHeader title={`Delivery ${d.reference}`} subtitle={`${d.supplier.name} · ${date(d.deliveryDate)} · received by ${d.receivedBy.fullName} (${dateTime(d.createdAt)})`} actions={<Link href="/deliveries" className="btn-secondary">Back</Link>} />
      {d.notes && <p className="mb-4 text-sm text-stone-600">{d.notes}</p>}
      <Section title="Delivered batches">
        <table className="table">
          <thead><tr><th>Ingredient</th><th>Batch no.</th><th className="text-right">Quantity received</th><th className="text-right">Remaining</th><th>Expiry date</th></tr></thead>
          <tbody>
            {d.batches.map((b) => (
              <tr key={b.id}>
                <td><Link href={`/ingredients/${b.ingredientId}`} className="link">{b.ingredient.name}</Link></td>
                <td className="font-mono text-xs">{b.batchNumber}</td>
                <td className="text-right">{qty(b.quantityReceived, b.ingredient.unit)}</td>
                <td className="text-right">{qty(b.quantityRemaining, b.ingredient.unit)}</td>
                <td>{date(b.expiryDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </>
  );
}
