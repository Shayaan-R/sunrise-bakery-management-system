import { notFound } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money, dateTime } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { OrderProgress } from "@/components/order-progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function MyOrder({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("shop.use");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  // Customers can only see their own orders.
  const o = await prisma.customerOrder.findFirst({ where: { id, customer: { userId: user.id } }, include: { items: { include: { product: true } } } });
  if (!o) notFound();
  return (
    <>
      <PageHeader back={{ href: "/shop/orders", label: "My orders" }} title={`Order ${o.reference}`} description={`Collection ${dateTime(o.collectionAt)}`} actions={<StatusBadge status={o.status} />} />
      {o.status === "CANCELLED" ? (
        <Alert variant="destructive"><CircleAlert /><AlertTitle>This order was cancelled</AlertTitle><AlertDescription>{o.cancellationReason}</AlertDescription></Alert>
      ) : <OrderProgress status={o.status} />}
      <Card className="max-w-3xl gap-0 py-0">
        <Table>
          <TableHeader><TableRow><TableHead className="pl-4">Product</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead className="text-right">Price</TableHead><TableHead className="pr-4 text-right">Total</TableHead></TableRow></TableHeader>
          <TableBody>{o.items.map((i) => <TableRow key={i.id}><TableCell className="pl-4">{i.product.name}</TableCell><TableCell className="text-right tabular-nums">{i.quantity}</TableCell><TableCell className="text-right tabular-nums">{money(i.unitPrice)}</TableCell><TableCell className="pr-4 text-right tabular-nums">{money(Number(i.unitPrice) * i.quantity)}</TableCell></TableRow>)}</TableBody>
          <TableFooter><TableRow><TableCell colSpan={3} className="pl-4 text-right">Total, paid on collection</TableCell><TableCell className="pr-4 text-right tabular-nums">{money(o.totalCost)}</TableCell></TableRow></TableFooter>
        </Table>
      </Card>
      {o.isSpecial && (
        <Card className="max-w-3xl">
          <CardHeader><CardTitle>Your design</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Size</dt><dd>{o.cakeSize}</dd></div>
              <div><dt className="text-muted-foreground">Flavour</dt><dd>{o.flavour}</dd></div>
              <div className="sm:col-span-2"><dt className="text-muted-foreground">Design notes</dt><dd>{o.designNotes}</dd></div>
            </dl>
          </CardContent>
        </Card>
      )}
    </>
  );
}
