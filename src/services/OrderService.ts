// Module owner: Ahmed Razan Ali Naseer (25046914). Practice project, written with AI assistance.
import { z } from "zod";
import type { OrderStatus } from "@prisma/client";
import { prisma, nextReference, transaction } from "@/lib/db";
import { assertCan, can, type Actor } from "@/lib/auth";
import { RuleError, STATUS_LABELS } from "@/lib/utils";
import { AdminService } from "./AdminService";
import { ProductService } from "./ProductService";

const optionalText = (max: number) => z.preprocess((v) => (v === "" || v == null ? undefined : v), z.string().trim().max(max).optional());

const orderSchema = z.object({
  customerName: optionalText(100),
  customerPhone: optionalText(30),
  collectionAt: z.string().min(1, "Enter the collection date and time."),
  lines: z.array(z.object({
    productId: z.coerce.number({ error: "Choose a product on every line." }).int().positive("Choose a product on every line."),
    quantity: z.coerce.number({ error: "Enter a quantity on every line." }).int("Quantities must be whole numbers.").positive("Quantities must be at least 1.").max(1000, "Quantity is too large."),
  })).min(1, "An order must have at least one item."),
  isSpecial: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  cakeSize: optionalText(50),
  flavour: optionalText(50),
  designNotes: optionalText(1000),
  instructions: optionalText(1000),
  collectionDetails: optionalText(255),
});

/** The only status changes the system allows. Collected and Cancelled are final. */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  RECEIVED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["IN_PREPARATION", "CANCELLED"],
  IN_PREPARATION: ["READY_FOR_COLLECTION", "CANCELLED"],
  READY_FOR_COLLECTION: ["COLLECTED", "CANCELLED"],
  COLLECTED: [],
  CANCELLED: [],
};

/** Customer orders and special requests. */
export class OrderService {
  /** Creates an order for a walk-in or phone customer (staff) or for the signed-in customer. */
  static async createOrder(actor: Actor, input: unknown) {
    const byCustomer = actor.role === "CUSTOMER";
    if (byCustomer) {
      assertCan(actor, "shop.use");
      if (!(await AdminService.settings()).customerAccess) throw new RuleError("Online ordering is currently unavailable.");
    } else assertCan(actor, "orders.manage");
    const d = orderSchema.parse(input);

    const collectionAt = new Date(d.collectionAt);
    if (isNaN(collectionAt.getTime())) throw new RuleError("Enter a valid collection date and time.");
    if (collectionAt <= new Date()) throw new RuleError("The collection date and time must be in the future.");
    if (new Set(d.lines.map((l) => l.productId)).size !== d.lines.length) throw new RuleError("Each product can appear only once in an order. Increase the quantity instead.");
    if (d.isSpecial && (!d.cakeSize || !d.flavour || !d.designNotes)) throw new RuleError("A special order needs the size, flavour and design notes.");
    if (!byCustomer && (!d.customerName || !/^[0-9+ ]{7,20}$/.test(d.customerPhone ?? ""))) throw new RuleError("Enter the customer's name and a valid phone number.");

    return transaction(async (tx) => {
      const customer = byCustomer
        ? await tx.customer.findUniqueOrThrow({ where: { userId: actor.id } })
        : await tx.customer.upsert({ where: { phone: d.customerPhone! }, create: { name: d.customerName!, phone: d.customerPhone! }, update: {} });
      const products = await tx.product.findMany({ where: { id: { in: d.lines.map((l) => l.productId) } } });
      const items = d.lines.map((line) => {
        const product = products.find((p) => p.id === line.productId);
        if (!product?.isActive) throw new RuleError("One of the chosen products is no longer available.");
        return { productId: product.id, quantity: line.quantity, unitPrice: product.sellingPrice };
      });
      // The total always comes from the current prices in the database, never from the browser.
      const totalCost = items.reduce((sum, i) => sum + Number(i.unitPrice) * i.quantity, 0);
      const reference = await nextReference(tx, "ORD");
      const order = await tx.customerOrder.create({
        data: {
          reference, customerId: customer.id, collectionAt, totalCost, createdById: actor.id, isSpecial: d.isSpecial,
          cakeSize: d.isSpecial ? d.cakeSize : null, flavour: d.isSpecial ? d.flavour : null, designNotes: d.isSpecial ? d.designNotes : null,
          instructions: d.instructions ?? null, collectionDetails: d.collectionDetails ?? null,
          items: { create: items },
        },
      });
      await AdminService.audit(tx, actor, "ORDER_STATUS", "CustomerOrder", order.id, `${reference} created with status Received`);
      return order;
    });
  }

  /** Staff confirm that one order item has been prepared. Needed before the order can be Ready for Collection. */
  static async setPrepared(actor: Actor, itemId: number, prepared: boolean) {
    assertCan(actor, "orders.prepare");
    const item = await prisma.orderItem.findUniqueOrThrow({ where: { id: itemId }, include: { order: true } });
    if (item.order.status !== "IN_PREPARATION") throw new RuleError("Items can only be marked while the order is In Preparation.");
    await prisma.orderItem.update({ where: { id: itemId }, data: { prepared } });
  }

  /** Confirms every item of an order as prepared in one step. Returns how many items were changed. */
  static async prepareAll(actor: Actor, orderId: number) {
    assertCan(actor, "orders.prepare");
    const order = await prisma.customerOrder.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status !== "IN_PREPARATION") throw new RuleError("Items can only be marked while the order is In Preparation.");
    const { count } = await prisma.orderItem.updateMany({ where: { orderId, prepared: false }, data: { prepared: true } });
    return count;
  }

  /** Moves an order to its next status, enforcing the allowed order of statuses and the preparation rule. */
  static async changeStatus(actor: Actor, orderId: number, to: OrderStatus) {
    assertCan(actor, "orders.manage");
    if (to === "CANCELLED") throw new RuleError("Use Cancel order and give a reason.");
    await transaction(async (tx) => {
      const order = await tx.customerOrder.findUniqueOrThrow({ where: { id: orderId }, include: { items: { include: { product: true } } } });
      if (!TRANSITIONS[order.status].includes(to)) {
        throw new RuleError(`An order that is ${STATUS_LABELS[order.status]} cannot be changed to ${STATUS_LABELS[to]}.`);
      }
      if (to === "READY_FOR_COLLECTION") {
        const waiting = order.items.filter((i) => !i.prepared);
        if (waiting.length) {
          throw new RuleError(`Cannot mark Ready for Collection: ${waiting.length} item(s) not confirmed as prepared (${waiting.map((i) => i.product.name).join(", ")}).`);
        }
        // The prepared products are set aside for the customer, so they leave product stock here.
        for (const item of order.items) await ProductService.changeStock(tx, actor, { productId: item.productId, delta: -item.quantity, type: "ORDER", reference: order.reference });
      }
      await tx.customerOrder.update({ where: { id: orderId }, data: { status: to, collectedAt: to === "COLLECTED" ? new Date() : undefined } });
      await AdminService.audit(tx, actor, "ORDER_STATUS", "CustomerOrder", orderId, `${order.reference}: ${STATUS_LABELS[order.status]} to ${STATUS_LABELS[to]}`);
    });
  }

  /** Cancels an order. Managers and administrators only, with a reason, and always audited. */
  static async cancel(actor: Actor, orderId: number, reason: unknown) {
    if (!can(actor.role, "orders.cancel")) throw new RuleError("Access denied: only the Bakery Manager or Administrator can cancel an order.");
    const text = z.object({ reason: z.string({ error: "Give a reason for cancelling." }).trim().min(5, "Give a reason of at least 5 characters.").max(255) }).parse({ reason }).reason;
    await transaction(async (tx) => {
      const order = await tx.customerOrder.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
      if (!TRANSITIONS[order.status].includes("CANCELLED")) throw new RuleError(`An order that is ${STATUS_LABELS[order.status]} cannot be cancelled.`);
      // Products that were set aside go back into stock.
      if (order.status === "READY_FOR_COLLECTION") {
        for (const item of order.items) await ProductService.changeStock(tx, actor, { productId: item.productId, delta: item.quantity, type: "ORDER_RETURN", reference: order.reference });
      }
      await tx.customerOrder.update({ where: { id: orderId }, data: { status: "CANCELLED", cancelReason: text } });
      await AdminService.audit(tx, actor, "ORDER_CANCELLED", "CustomerOrder", orderId, `${order.reference} cancelled (was ${STATUS_LABELS[order.status]}). Reason: ${text}`);
    });
  }
}
