import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { date, qty, dateTime } from "@/lib/format";
import { linkClass } from "@/lib/ui";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function DeliveryDetail({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("deliveries.receive");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const d = await prisma.ingredientDelivery.findUnique({ where: { id }, include: { supplier: true, receivedBy: true, batches: { include: { ingredient: true } } } });
  if (!d) notFound();
  return (
    <>
      <PageHeader back={{ href: "/deliveries", label: "Deliveries" }} title={`Delivery ${d.reference}`} description={`From ${d.supplier.name} on ${date(d.deliveryDate)}. Recorded by ${d.receivedBy.fullName}, ${dateTime(d.createdAt)}.`} />
      <Card className="gap-0 py-0">
        <Table>
          <TableHeader><TableRow><TableHead className="pl-4">Ingredient</TableHead><TableHead>Batch number</TableHead><TableHead className="text-right">Quantity received</TableHead><TableHead className="text-right">Remaining</TableHead><TableHead className="pr-4">Expiry date</TableHead></TableRow></TableHeader>
          <TableBody>
            {d.batches.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="pl-4"><Link href={`/ingredients/${b.ingredientId}`} className={linkClass}>{b.ingredient.name}</Link></TableCell>
                <TableCell>{b.batchNumber}</TableCell>
                <TableCell className="text-right tabular-nums">{qty(b.quantityReceived, b.ingredient.unit)}</TableCell>
                <TableCell className="text-right tabular-nums">{qty(b.quantityRemaining, b.ingredient.unit)}</TableCell>
                <TableCell className="pr-4">{date(b.expiryDate)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
