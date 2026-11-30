"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { run, RuleError, type ActionResult } from "@/lib/action";
import { orderLinesSchema, specialSchema, parseCollection, createOrderTx } from "@/lib/orders";

const schema = z.object({ collectionDate: z.string(), collectionTime: z.string(), lines: orderLinesSchema });

/** Customers place orders for themselves only; the customer record comes from their login. */
export async function createCustomerOrder(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("shop.use");
    const raw = Object.fromEntries(fd);
    const d = schema.parse(raw);
    const special = specialSchema.parse(raw);
    const collectionAt = parseCollection(d.collectionDate, d.collectionTime);
    if (collectionAt.getTime() - Date.now() < 24 * 3600 * 1000) throw new RuleError("Online orders need at least 24 hours' notice. For sooner collection, please call the bakery.");
    const customer = await prisma.customer.findUnique({ where: { userId: user.id } });
    if (!customer) throw new RuleError("Your customer profile could not be found.");
    const order = await prisma.$transaction((tx) => createOrderTx(tx, { customerId: customer.id, collectionAt, lines: d.lines, special, createdById: null, actorId: user.id }));
    revalidatePath("/shop/orders");
    return { ok: true, message: `Order ${order.reference} placed. We will confirm it shortly.`, id: order.id };
  });
}
