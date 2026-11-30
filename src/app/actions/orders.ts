"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { OrderStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { run, RuleError, type ActionResult } from "@/lib/action";
import { changeProductStock } from "@/lib/stock";
import { TRANSITIONS, orderLinesSchema, specialSchema, parseCollection, createOrderTx } from "@/lib/orders";
import { label } from "@/lib/format";

const staffOrderSchema = z.object({
  customerMode: z.enum(["existing", "new"]),
  customerId: z.string().optional(),
  newName: z.string().trim().optional(),
  newPhone: z.string().trim().optional(),
  newEmail: z.string().trim().optional(),
  collectionDate: z.string(),
  collectionTime: z.string(),
  lines: orderLinesSchema,
});

export async function createStaffOrder(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("orders.create");
    const raw = Object.fromEntries(fd);
    const d = staffOrderSchema.parse(raw);
    const special = specialSchema.parse(raw);
    const collectionAt = parseCollection(d.collectionDate, d.collectionTime);
    const order = await prisma.$transaction(async (tx) => {
      let customerId: number;
      if (d.customerMode === "existing") {
        customerId = Number(d.customerId);
        if (!customerId || !(await tx.customer.findUnique({ where: { id: customerId } }))) throw new RuleError("Choose the customer for this order.");
      } else {
        if (!d.newName || d.newName.length < 2) throw new RuleError("Enter the new customer's name.");
        if (!d.newPhone || !/^[+0-9 ()-]{7,30}$/.test(d.newPhone)) throw new RuleError("Enter a valid phone number for the new customer.");
        if (d.newEmail && !z.email().safeParse(d.newEmail).success) throw new RuleError("Enter a valid email address for the new customer.");
        customerId = (await tx.customer.create({ data: { fullName: d.newName, phone: d.newPhone, email: d.newEmail || null } })).id;
      }
      return createOrderTx(tx, { customerId, collectionAt, lines: d.lines, special, createdById: user.id, actorId: user.id });
    });
    revalidatePath("/orders");
    return { ok: true, message: `Order ${order.reference} created.`, id: order.id };
  });
}

const statusSchema = z.object({
  id: z.coerce.number().int(),
  to: z.enum(["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION", "COLLECTED", "CANCELLED"]),
  reason: z.string().trim().optional(),
});

export async function updateOrderStatus(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const d = statusSchema.parse(Object.fromEntries(fd));
    const user = await authorize(d.to === "CANCELLED" ? "orders.cancel" : "orders.updateStatus");
    await prisma.$transaction(async (tx) => {
      const order = await tx.customerOrder.findUnique({ where: { id: d.id }, include: { items: true } });
      if (!order) throw new RuleError("Order not found.");
      if (!TRANSITIONS[order.status].includes(d.to as OrderStatus)) {
        throw new RuleError(`An order that is ${label(order.status)} cannot be moved to ${label(d.to)}.`);
      }
      if (d.to === "READY_FOR_COLLECTION" && !order.preparationConfirmed) {
        throw new RuleError("This order cannot be marked Ready for Collection until staff confirm the products have been prepared.");
      }
      if (d.to === "CANCELLED") {
        if (!d.reason || d.reason.length < 3) throw new RuleError("Enter a reason for cancelling the order.");
        // Prepared items go back into stock so availability stays accurate.
        if (order.preparationConfirmed) {
          for (const i of order.items) {
            await changeProductStock(tx, { productId: i.productId, delta: i.quantity, movementType: "ORDER_RETURN", reference: order.reference, reason: "Order cancelled", userId: user.id });
          }
        }
        await audit(tx, user.id, "ORDER_CANCELLED", "CustomerOrder", order.id, { reference: order.reference, from: order.status, reason: d.reason });
      } else {
        await audit(tx, user.id, "ORDER_STATUS", "CustomerOrder", order.id, { reference: order.reference, from: order.status, to: d.to });
      }
      await tx.customerOrder.update({ where: { id: order.id }, data: { status: d.to as OrderStatus, cancellationReason: d.to === "CANCELLED" ? d.reason : undefined } });
    });
    revalidatePath(`/orders/${d.id}`);
    revalidatePath("/orders");
    return { ok: true, message: `Order status updated to ${label(d.to)}.` };
  });
}

/** Staff confirm the items are prepared; finished stock is allocated to the order at this point. */
export async function confirmPreparation(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("orders.confirmPreparation");
    const id = Number(fd.get("id"));
    await prisma.$transaction(async (tx) => {
      const order = await tx.customerOrder.findUnique({ where: { id }, include: { items: true } });
      if (!order) throw new RuleError("Order not found.");
      if (order.status !== "IN_PREPARATION") throw new RuleError("Preparation can only be confirmed while the order is In Preparation.");
      if (order.preparationConfirmed) throw new RuleError("Preparation has already been confirmed.");
      for (const i of order.items) {
        await changeProductStock(tx, { productId: i.productId, delta: -i.quantity, movementType: "ORDER_FULFILMENT", reference: order.reference, userId: user.id });
      }
      await tx.customerOrder.update({ where: { id }, data: { preparationConfirmed: true } });
      await audit(tx, user.id, "ORDER_PREPARED", "CustomerOrder", id, { reference: order.reference });
    });
    revalidatePath(`/orders/${id}`);
    return { ok: true, message: "Preparation confirmed. The order can now be marked Ready for Collection." };
  });
}
