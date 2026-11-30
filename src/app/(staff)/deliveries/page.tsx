import Link from "next/link";
import { Plus, Truck } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { date } from "@/lib/format";
import { linkClass } from "@/lib/ui";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function DeliveriesPage() {
  await requirePermission("deliveries.receive");
  const deliveries = await prisma.ingredientDelivery.findMany({
    include: { supplier: true, receivedBy: true, _count: { select: { batches: true } } },
    orderBy: [{ deliveryDate: "desc" }, { id: "desc" }],
    take: 100,
  });
  return (
    <>
      <PageHeader title="Ingredient deliveries" description="Most recent deliveries first" actions={<Button asChild><Link href="/deliveries/new"><Plus data-icon="inline-start" />Receive delivery</Link></Button>} />
      <Card className="gap-0 py-0">
        {deliveries.length === 0 ? <EmptyState icon={Truck} title="No deliveries recorded yet" /> : (
          <Table>
            <TableHeader><TableRow><TableHead className="pl-4">Reference</TableHead><TableHead>Delivery date</TableHead><TableHead>Supplier</TableHead><TableHead className="text-right">Batches</TableHead><TableHead className="pr-4">Received by</TableHead></TableRow></TableHeader>
            <TableBody>
              {deliveries.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="pl-4"><Link href={`/deliveries/${d.id}`} className={linkClass}>{d.reference}</Link></TableCell>
                  <TableCell>{date(d.deliveryDate)}</TableCell>
                  <TableCell>{d.supplier.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{d._count.batches}</TableCell>
                  <TableCell className="pr-4">{d.receivedBy.fullName}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
