import { Prisma, type OrderStatus } from "@prisma/client";
import { z } from "zod";
import { RuleError } from "./errors";
import { nextReference } from "./refs";
import { audit } from "./audit";

type Tx = Prisma.TransactionClient;

/** Allowed order status transitions (business rules). */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  RECEIVED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["IN_PREPARATION", "CANCELLED"],
  IN_PREPARATION: ["READY_FOR_COLLECTION", "CANCELLED"],
  READY_FOR_COLLECTION: ["COLLECTED", "CANCELLED"],
  COLLECTED: [],
  CANCELLED: [],
};

export const orderLinesSchema = z
  .string()
  .transform((s) => JSON.parse(s))
  .pipe(
    z
      .array(z.object({
        productId: z.coerce.number({ error: "Choose a product on every line." }).int().positive("Choose a product on every line."),
        quantity: z.coerce.number({ error: "Enter a quantity on every line." }).int("Quantities must be whole numbers.").positive("Quantities must be at least 1.").max(1000, "Quantity is too large."),
      }))
      .min(1, "An order must contain at least one item."),
  );

export const specialSchema = z.object({
  isSpecial: z.string().optional().transform((v) => v === "on" || v === "true"),
  cakeSize: z.string().trim().max(50).optional(),
  flavour: z.string().trim().max(50).optional(),
  designNotes: z.string().trim().max(2000).optional(),
  specialInstructions: z.string().trim().max(2000).optional(),
  collectionDetails: z.string().trim().max(255).optional(),
});

export function parseCollection(dateStr: string, timeStr: string) {
  if (!dateStr || !timeStr) throw new RuleError("Enter the required collection date and time.");
  const at = new Date(`${dateStr}T${timeStr}:00`);
  if (isNaN(at.getTime())) throw new RuleError("The collection date or time is not valid.");
  if (at.getTime() < Date.now()) throw new RuleError("Collection date and time must be in the future.");
  const hour = at.getHours();
  if (hour < 6 || hour >= 21) throw new RuleError("Collection time must be during opening hours (06:00–21:00).");
  return at;
}

/** Creates an order using current product prices from the database (never prices sent by the browser). */
export async function createOrderTx(
  tx: Tx,
  args: {
    customerId: number;
    collectionAt: Date;
    lines: { productId: number; quantity: number }[];
    special: z.infer<typeof specialSchema>;
    createdById: number | null;
    actorId: number;
  },
) {
  const ids = args.lines.map((l) => l.productId);
  if (new Set(ids).size !== ids.length) throw new RuleError("Each product should appear only once in an order; increase the quantity instead.");
  const products = await tx.product.findMany({ where: { id: { in: ids } } });
  const items = args.lines.map((l) => {
    const p = products.find((x) => x.id === l.productId);
    if (!p || !p.isActive) throw new RuleError("One of the selected products is no longer available.");
    return { productId: p.id, quantity: l.quantity, unitPrice: p.sellingPrice };
  });
  const s = args.special;
  const needsSpecial = s.isSpecial || products.some((p) => !p.trackStock);
  if (needsSpecial) {
    if (!s.flavour || !s.cakeSize || !s.designNotes) throw new RuleError("Special orders need the size, flavour and design notes.");
  }
  const total = items.reduce((sum, i) => sum.add(i.unitPrice.mul(i.quantity)), new Prisma.Decimal(0));
  const reference = await nextReference(tx, "ORD");
  const order = await tx.customerOrder.create({
    data: {
      reference,
      customerId: args.customerId,
      collectionAt: args.collectionAt,
      totalCost: total,
      isSpecial: needsSpecial,
      cakeSize: needsSpecial ? s.cakeSize : null,
      flavour: needsSpecial ? s.flavour : null,
      designNotes: needsSpecial ? s.designNotes : null,
      specialInstructions: s.specialInstructions || null,
      collectionDetails: s.collectionDetails || null,
      createdById: args.createdById,
      items: { create: items },
    },
  });
  await audit(tx, args.actorId, "ORDER_CREATED", "CustomerOrder", order.id, { reference, total: total.toFixed(2), special: needsSpecial });
  return order;
}
