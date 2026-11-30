import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { money, dateTime, label } from "@/lib/format";
import { TRANSITIONS } from "@/lib/orders";
import { PageHeader, Section, StatusBadge, Badge, Alert } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/form";
import { updateOrderStatus, confirmPreparation } from "@/app/actions/orders";

const FLOW = ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION", "COLLECTED"] as const;

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("orders.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const o = await prisma.customerOrder.findUnique({ where: { id }, include: { customer: true, createdBy: true, items: { include: { product: true } } } });
  if (!o) notFound();
  const history = await prisma.auditLog.findMany({ where: { entity: "CustomerOrder", entityId: String(id) }, include: { user: true }, orderBy: { createdAt: "asc" } });
  const next = TRANSITIONS[o.status].filter((s) => s !== "CANCELLED");
  const stepIndex = FLOW.indexOf(o.status as (typeof FLOW)[number]);

  return (
    <>
      <PageHeader title={`Order ${o.reference}`} subtitle={`Placed ${dateTime(o.orderDate)}${o.createdBy ? ` by ${o.createdBy.fullName}` : " online by customer"}`} actions={<><Link href="/orders" className="btn-secondary">Back</Link><StatusBadge status={o.status} /></>} />

      {o.status !== "CANCELLED" ? (
        <ol className="card card-pad mb-6 grid grid-cols-5 gap-2 text-center text-xs">
          {FLOW.map((s, i) => (
            <li key={s} className={`rounded-lg px-2 py-2 font-medium ${i < stepIndex ? "bg-emerald-50 text-emerald-700" : i === stepIndex ? "bg-brand-600 text-white" : "bg-stone-100 text-stone-500"}`}>{i < stepIndex ? "✓ " : ""}{label(s)}</li>
          ))}
        </ol>
      ) : (
        <div className="mb-6"><Alert tone="red" title="Order cancelled">{o.cancellationReason}</Alert></div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Section title="Items">
            <table className="table">
              <thead><tr><th>Product</th><th className="text-right">Qty</th><th className="text-right">Unit price</th><th className="text-right">Line total</th></tr></thead>
              <tbody>
                {o.items.map((i) => (
                  <tr key={i.id}><td>{i.product.name} <span className="font-mono text-xs text-stone-400">{i.product.code}</span></td><td className="text-right">{i.quantity}</td><td className="text-right">{money(i.unitPrice)}</td><td className="text-right">{money(Number(i.unitPrice) * i.quantity)}</td></tr>
                ))}
                <tr><td colSpan={3} className="text-right font-semibold">Total</td><td className="text-right text-base font-bold">{money(o.totalCost)}</td></tr>
              </tbody>
            </table>
          </Section>
          {o.isSpecial && (
            <Section title="Special order details" actions={<Badge tone="violet">Special</Badge>}>
              <dl className="grid gap-4 p-5 text-sm sm:grid-cols-2">
                <div><dt className="label">Size</dt><dd>{o.cakeSize}</dd></div>
                <div><dt className="label">Flavour</dt><dd>{o.flavour}</dd></div>
                <div className="sm:col-span-2"><dt className="label">Design notes</dt><dd className="whitespace-pre-wrap">{o.designNotes}</dd></div>
              </dl>
            </Section>
          )}
          <Section title="History">
            <ul className="divide-y divide-stone-100 text-sm">
              {history.map((h) => {
                const d = JSON.parse(h.details ?? "{}");
                return (
                  <li key={h.id} className="flex justify-between gap-3 px-5 py-2.5">
                    <span>{h.action === "ORDER_STATUS" ? `${label(d.from)} → ${label(d.to)}` : h.action === "ORDER_CANCELLED" ? `Cancelled: ${d.reason}` : h.action === "ORDER_PREPARED" ? "Preparation confirmed" : "Order created"}</span>
                    <span className="text-xs text-stone-500">{h.user.fullName} · {dateTime(h.createdAt)}</span>
                  </li>
                );
              })}
            </ul>
          </Section>
        </div>
        <div className="space-y-6">
          <Section title="Customer & collection">
            <dl className="space-y-3 p-5 text-sm">
              <div><dt className="label">Customer</dt><dd>{o.customer.fullName}<div className="text-stone-500">{o.customer.phone}{o.customer.email ? ` · ${o.customer.email}` : ""}</div></dd></div>
              <div><dt className="label">Collection</dt><dd className="font-medium">{dateTime(o.collectionAt)}</dd>{o.collectionDetails && <dd className="text-stone-500">{o.collectionDetails}</dd>}</div>
              {o.specialInstructions && <div><dt className="label">Customer instructions</dt><dd className="whitespace-pre-wrap">{o.specialInstructions}</dd></div>}
              <div><dt className="label">Preparation</dt><dd>{o.preparationConfirmed ? <Badge tone="green">Confirmed prepared</Badge> : <Badge>Not yet confirmed</Badge>}</dd></div>
            </dl>
          </Section>
          {(next.length > 0 || o.status === "IN_PREPARATION") && (
            <Section title="Update order">
              <div className="space-y-3 p-5">
                {o.status === "IN_PREPARATION" && !o.preparationConfirmed && can(user.role, "orders.confirmPreparation") && (
                  <ActionForm action={confirmPreparation}>
                    <input type="hidden" name="id" value={o.id} />
                    <p className="mb-2 text-sm text-stone-600">Confirm that all items have been prepared and packed.</p>
                    <SubmitButton className="btn-secondary w-full">✓ Confirm products prepared</SubmitButton>
                  </ActionForm>
                )}
                {can(user.role, "orders.updateStatus") && next.map((s) => (
                  <ActionForm key={s} action={updateOrderStatus}>
                    <input type="hidden" name="id" value={o.id} />
                    <input type="hidden" name="to" value={s} />
                    <SubmitButton className="btn-primary w-full">Mark as {label(s)}</SubmitButton>
                  </ActionForm>
                ))}
              </div>
            </Section>
          )}
          {TRANSITIONS[o.status].includes("CANCELLED") && can(user.role, "orders.cancel") && (
            <Section title="Cancel order">
              <ActionForm action={updateOrderStatus} className="space-y-2 p-5" confirm="Cancel this order? This cannot be undone.">
                <input type="hidden" name="id" value={o.id} />
                <input type="hidden" name="to" value="CANCELLED" />
                <input name="reason" className="input" placeholder="Reason for cancellation" required />
                <SubmitButton className="btn-danger w-full">Cancel order</SubmitButton>
              </ActionForm>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}
