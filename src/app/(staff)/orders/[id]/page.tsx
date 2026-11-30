import { notFound } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { money, dateTime, label } from "@/lib/format";
import { TRANSITIONS } from "@/lib/orders";
import { PageHeader } from "@/components/page-header";
import { Indicator, StatusBadge } from "@/components/status-badge";
import { OrderProgress } from "@/components/order-progress";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { updateOrderStatus, confirmPreparation } from "@/app/actions/orders";

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("orders.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const o = await prisma.customerOrder.findUnique({ where: { id }, include: { customer: true, createdBy: true, items: { include: { product: true } } } });
  if (!o) notFound();
  const history = await prisma.auditLog.findMany({ where: { entity: "CustomerOrder", entityId: String(id) }, include: { user: true }, orderBy: { createdAt: "asc" } });
  const next = TRANSITIONS[o.status].filter((s) => s !== "CANCELLED");
  const canPrepare = o.status === "IN_PREPARATION" && !o.preparationConfirmed && can(user.role, "orders.confirmPreparation");
  const canMove = can(user.role, "orders.updateStatus") && next.length > 0;
  const canCancel = TRANSITIONS[o.status].includes("CANCELLED") && can(user.role, "orders.cancel");

  return (
    <>
      <PageHeader
        back={{ href: "/orders", label: "Customer orders" }}
        title={`Order ${o.reference}`}
        description={`Placed ${dateTime(o.orderDate)} ${o.createdBy ? `by ${o.createdBy.fullName}` : "online by the customer"}`}
        actions={<StatusBadge status={o.status} />}
      />
      {o.status === "CANCELLED" ? (
        <Alert variant="destructive"><CircleAlert /><AlertTitle>This order was cancelled</AlertTitle><AlertDescription>{o.cancellationReason}</AlertDescription></Alert>
      ) : (
        <OrderProgress status={o.status} />
      )}
      <div className="grid items-start gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="gap-0 py-0">
            <Table>
              <TableHeader><TableRow><TableHead className="pl-4">Product</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead className="text-right">Unit price</TableHead><TableHead className="pr-4 text-right">Line total</TableHead></TableRow></TableHeader>
              <TableBody>
                {o.items.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="pl-4">{i.product.name} <span className="text-xs text-muted-foreground">{i.product.code}</span></TableCell>
                    <TableCell className="text-right tabular-nums">{i.quantity}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(i.unitPrice)}</TableCell>
                    <TableCell className="pr-4 text-right tabular-nums">{money(Number(i.unitPrice) * i.quantity)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter><TableRow><TableCell colSpan={3} className="pl-4 text-right">Total</TableCell><TableCell className="pr-4 text-right text-base tabular-nums">{money(o.totalCost)}</TableCell></TableRow></TableFooter>
            </Table>
          </Card>
          {o.isSpecial && (
            <Card>
              <CardHeader><CardTitle>Special order details</CardTitle></CardHeader>
              <CardContent>
                <dl className="grid gap-4 text-sm sm:grid-cols-2">
                  <div><dt className="text-muted-foreground">Size</dt><dd>{o.cakeSize}</dd></div>
                  <div><dt className="text-muted-foreground">Flavour</dt><dd>{o.flavour}</dd></div>
                  <div className="sm:col-span-2"><dt className="text-muted-foreground">Design notes</dt><dd className="whitespace-pre-wrap">{o.designNotes}</dd></div>
                </dl>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader><CardTitle>Order history</CardTitle></CardHeader>
            <CardContent>
              <ol className="flex flex-col gap-3 text-sm">
                {history.map((h) => {
                  const d = JSON.parse(h.details ?? "{}");
                  const text = h.action === "ORDER_STATUS" ? `${label(d.from)} to ${label(d.to)}` : h.action === "ORDER_CANCELLED" ? `Cancelled: ${d.reason}` : h.action === "ORDER_PREPARED" ? "Preparation confirmed" : "Order created";
                  return (
                    <li key={h.id} className="flex justify-between gap-3">
                      <span>{text}</span>
                      <span className="text-xs text-muted-foreground">{h.user.fullName}, {dateTime(h.createdAt)}</span>
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>
        </div>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader><CardTitle>Customer and collection</CardTitle></CardHeader>
            <CardContent>
              <dl className="flex flex-col gap-3 text-sm">
                <div><dt className="text-muted-foreground">Customer</dt><dd>{o.customer.fullName}</dd><dd className="text-muted-foreground">{o.customer.phone}{o.customer.email ? `, ${o.customer.email}` : ""}</dd></div>
                <div><dt className="text-muted-foreground">Collection</dt><dd className="font-medium">{dateTime(o.collectionAt)}</dd>{o.collectionDetails && <dd className="text-muted-foreground">{o.collectionDetails}</dd>}</div>
                {o.specialInstructions && <div><dt className="text-muted-foreground">Customer instructions</dt><dd className="whitespace-pre-wrap">{o.specialInstructions}</dd></div>}
                <div><dt className="text-muted-foreground">Preparation</dt><dd className="pt-1">{o.preparationConfirmed ? <Indicator tone="good">Confirmed prepared</Indicator> : <Indicator>Not yet confirmed</Indicator>}</dd></div>
              </dl>
            </CardContent>
          </Card>
          {(canPrepare || canMove) && (
            <Card>
              <CardHeader><CardTitle>Update order</CardTitle></CardHeader>
              <CardContent className="flex flex-col gap-3">
                {canPrepare && (
                  <ActionForm action={confirmPreparation}>
                    <input type="hidden" name="id" value={o.id} />
                    <p className="mb-2 text-sm text-muted-foreground">Confirm that every item has been prepared and packed.</p>
                    <SubmitButton variant="outline" className="w-full">Confirm products prepared</SubmitButton>
                  </ActionForm>
                )}
                {canMove && next.map((s) => (
                  <ActionForm key={s} action={updateOrderStatus}>
                    <input type="hidden" name="id" value={o.id} />
                    <input type="hidden" name="to" value={s} />
                    <SubmitButton className="w-full">Mark as {label(s)}</SubmitButton>
                  </ActionForm>
                ))}
              </CardContent>
            </Card>
          )}
          {canCancel && (
            <Card>
              <CardHeader><CardTitle>Cancel order</CardTitle><CardDescription>Prepared items go back into stock</CardDescription></CardHeader>
              <CardContent>
                <ActionForm action={updateOrderStatus} confirm={{ title: `Cancel order ${o.reference}?`, description: "The customer's order will be cancelled. This can't be undone.", action: "Cancel order", destructive: true }}>
                  <input type="hidden" name="id" value={o.id} />
                  <input type="hidden" name="to" value="CANCELLED" />
                  <FieldGroup>
                    <Field><FieldLabel htmlFor="reason">Reason</FieldLabel><Input id="reason" name="reason" required /></Field>
                    <div><SubmitButton variant="destructive" className="w-full">Cancel order</SubmitButton></div>
                  </FieldGroup>
                </ActionForm>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
