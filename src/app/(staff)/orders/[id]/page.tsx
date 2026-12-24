// Module owner: Ahmed Razan Ali Naseer (25046914). Practice project, written with AI assistance.
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser, can } from "@/lib/auth";
import { STATUS_LABELS, fmtDateTime, money } from "@/lib/utils";
import { TRANSITIONS } from "@/services/OrderService";
import { cancelOrder, changeOrderStatus, prepareAllItems, setItemPrepared } from "@/app/actions";
import { ActionButton, FormField, FormSheet } from "@/components/forms";
import { PageHeader, Section, StatusBadge } from "@/components/layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("orders.view");
  const order = await prisma.customerOrder.findUnique({
    where: { id: Number((await params).id) || 0 },
    include: { customer: true, createdBy: true, items: { include: { product: true }, orderBy: { id: "asc" } } },
  });
  if (!order) notFound();
  const history = await prisma.auditLog.findMany({ where: { entity: "CustomerOrder", entityId: order.id }, include: { user: true }, orderBy: { id: "asc" } });
  const next = TRANSITIONS[order.status].filter((s) => s !== "CANCELLED");
  const waiting = order.items.filter((i) => !i.prepared).length;
  const preparing = order.status === "IN_PREPARATION";
  const canPrepare = preparing && can(user.role, "orders.prepare");

  return (
    <>
      <PageHeader title={`Order ${order.reference}`} description={`${order.customer.name}, ${order.customer.phone}`}>
        <Button variant="outline" asChild><Link href="/orders">Back to orders</Link></Button>
        {can(user.role, "orders.manage") && next.map((s) => (
          <ActionButton key={s} action={changeOrderStatus} values={{ id: order.id, status: s }} label={`Mark as ${STATUS_LABELS[s]}`} variant="default" size="default" />
        ))}
        {can(user.role, "orders.cancel") && TRANSITIONS[order.status].includes("CANCELLED") && (
          <FormSheet trigger="Cancel order" title={`Cancel order ${order.reference}`} description="The cancellation is recorded in the audit log with your name and the time." action={cancelOrder} submitLabel="Cancel this order" variant="outline">
            <input type="hidden" name="id" value={order.id} />
            <FormField name="reason" label="Reason for cancelling"><Input id="reason" name="reason" /></FormField>
          </FormSheet>
        )}
      </PageHeader>

      {preparing && waiting > 0 && (
        <Alert>
          <AlertTitle>{waiting} item(s) not yet confirmed as prepared</AlertTitle>
          <AlertDescription>
            The order cannot be marked Ready for Collection until every item has been confirmed as prepared.
            {canPrepare && <div className="mt-2"><ActionButton action={prepareAllItems} values={{ id: order.id }} label="Mark all items prepared" size="default" /></div>}
          </AlertDescription>
        </Alert>
      )}
      {order.status === "CANCELLED" && (
        <Alert variant="destructive">
          <AlertTitle>This order was cancelled</AlertTitle>
          <AlertDescription>Reason: {order.cancelReason}</AlertDescription>
        </Alert>
      )}

      <Section title="Order details">
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-xs font-medium text-muted-foreground">Status</dt><dd className="mt-1"><StatusBadge status={order.status} /></dd></div>
          <div><dt className="text-xs font-medium text-muted-foreground">Order date</dt><dd className="mt-1">{fmtDateTime(order.orderDate)}</dd></div>
          <div><dt className="text-xs font-medium text-muted-foreground">Required collection</dt><dd className="mt-1">{fmtDateTime(order.collectionAt)}</dd></div>
          <div><dt className="text-xs font-medium text-muted-foreground">Entered by</dt><dd className="mt-1">{order.createdBy.fullName}</dd></div>
          <div><dt className="text-xs font-medium text-muted-foreground">Order type</dt><dd className="mt-1">{order.isSpecial ? "Special order" : "Standard order"}</dd></div>
          {order.isSpecial && <div><dt className="text-xs font-medium text-muted-foreground">Size</dt><dd className="mt-1">{order.cakeSize}</dd></div>}
          {order.isSpecial && <div><dt className="text-xs font-medium text-muted-foreground">Flavour</dt><dd className="mt-1">{order.flavour}</dd></div>}
          {order.isSpecial && <div className="sm:col-span-2"><dt className="text-xs font-medium text-muted-foreground">Design notes</dt><dd className="mt-1">{order.designNotes}</dd></div>}
          {order.instructions && <div className="sm:col-span-2"><dt className="text-xs font-medium text-muted-foreground">Customer instructions</dt><dd className="mt-1">{order.instructions}</dd></div>}
          {order.collectionDetails && <div className="sm:col-span-2"><dt className="text-xs font-medium text-muted-foreground">Agreed collection details</dt><dd className="mt-1">{order.collectionDetails}</dd></div>}
        </dl>
      </Section>

      <Section title="Order items" description="Staff confirm each item when it has been prepared.">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead className="text-right">Unit price</TableHead>
              <TableHead className="text-right">Line total</TableHead><TableHead className="text-right">In stock</TableHead><TableHead>Preparation</TableHead><TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.items.map((i) => (
              <TableRow key={i.id}>
                <TableCell className="font-medium">{i.product.code} {i.product.name}</TableCell>
                <TableCell className="text-right">{i.quantity}</TableCell>
                <TableCell className="text-right">{money(i.unitPrice)}</TableCell>
                <TableCell className="text-right">{money(Number(i.unitPrice) * i.quantity)}</TableCell>
                <TableCell className="text-right">{i.product.stockQty}</TableCell>
                <TableCell><StatusBadge status={i.prepared ? "Prepared" : "Not prepared"} /></TableCell>
                <TableCell className="text-right">
                  {canPrepare && <ActionButton action={setItemPrepared} values={{ id: i.id, prepared: !i.prepared }} label={i.prepared ? "Undo" : "Confirm prepared"} />}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow><TableCell colSpan={3}>Total cost</TableCell><TableCell className="text-right">{money(order.totalCost)}</TableCell><TableCell colSpan={3} /></TableRow>
          </TableFooter>
        </Table>
      </Section>

      <Section title="Order history">
        <Table>
          <TableHeader><TableRow><TableHead>Date and time</TableHead><TableHead>User</TableHead><TableHead>Event</TableHead></TableRow></TableHeader>
          <TableBody>
            {history.map((h) => (
              <TableRow key={h.id}><TableCell>{fmtDateTime(h.createdAt)}</TableCell><TableCell>{h.user.fullName}</TableCell><TableCell className="whitespace-normal">{h.details}</TableCell></TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </>
  );
}
