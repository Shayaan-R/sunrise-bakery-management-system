"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { run, RuleError, type ActionResult } from "@/lib/action";
import { changeProductStock } from "@/lib/stock";
import { nextReference } from "@/lib/refs";

const saleSchema = z.object({
  paymentMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER", "OTHER"], { error: "Choose a payment method." }),
  lines: z
    .string()
    .transform((s) => JSON.parse(s))
    .pipe(
      z
        .array(z.object({
          productId: z.coerce.number().int().positive(),
          quantity: z.coerce.number().int("Quantities must be whole numbers.").positive("Quantities must be at least 1.").max(500, "Quantity is too large."),
        }))
        .min(1, "Add at least one product to the sale."),
    ),
});

/**
 * Records a counter sale. The total is calculated from current database prices,
 * and stock for each item is reduced in the same transaction.
 */
export async function recordSale(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("sales.record");
    const d = saleSchema.parse(Object.fromEntries(fd));
    const sale = await prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({ where: { id: { in: d.lines.map((l) => l.productId) } } });
      const items = d.lines.map((l) => {
        const p = products.find((x) => x.id === l.productId);
        if (!p || !p.isActive) throw new RuleError("One of the products is not available for sale.");
        if (!p.trackStock) throw new RuleError(`${p.name} is made to order and must be sold through a customer order.`);
        return { productId: p.id, quantity: l.quantity, unitPrice: p.sellingPrice };
      });
      const total = items.reduce((s, i) => s.add(i.unitPrice.mul(i.quantity)), new Prisma.Decimal(0));
      const reference = await nextReference(tx, "SAL");
      const s = await tx.sale.create({ data: { reference, staffId: user.id, total, paymentMethod: d.paymentMethod, items: { create: items } } });
      for (const i of items) {
        await changeProductStock(tx, { productId: i.productId, delta: -i.quantity, movementType: "SALE", reference, userId: user.id });
      }
      return s;
    });
    revalidatePath("/sales");
    return { ok: true, message: `Sale ${sale.reference} recorded – total MVR ${Number(sale.total).toFixed(2)}.`, id: sale.id };
  });
}
