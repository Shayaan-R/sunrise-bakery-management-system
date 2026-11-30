"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { run, RuleError, type ActionResult } from "@/lib/action";
import { consumeIngredient, receiveIngredientBatch } from "@/lib/stock";
import { nextReference } from "@/lib/refs";
import { dbDate, isoDate } from "@/lib/format";

const optionalText = z.string().trim().max(255).optional().transform((v) => v || null);

// ---------- Suppliers ----------
const supplierSchema = z.object({
  id: z.coerce.number().int().optional(),
  name: z.string().trim().min(2, "Enter the supplier name.").max(100),
  contactPerson: optionalText,
  phone: z.string().trim().max(30).optional().refine((v) => !v || /^[+0-9 ()-]{7,30}$/.test(v), "Enter a valid phone number.").transform((v) => v || null),
  email: z.string().trim().optional().refine((v) => !v || z.email().safeParse(v).success, "Enter a valid email address.").transform((v) => v || null),
  address: optionalText,
  isActive: z.string().optional(),
});

export async function saveSupplier(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("suppliers.manage");
    const raw = Object.fromEntries(fd);
    const d = supplierSchema.parse({ ...raw, id: raw.id || undefined });
    const data = { name: d.name, contactPerson: d.contactPerson, phone: d.phone, email: d.email, address: d.address, isActive: d.id ? d.isActive === "on" : true };
    await prisma.$transaction(async (tx) => {
      const s = d.id ? await tx.supplier.update({ where: { id: d.id }, data }) : await tx.supplier.create({ data });
      await audit(tx, user.id, d.id ? "SUPPLIER_UPDATED" : "SUPPLIER_CREATED", "Supplier", s.id, { name: s.name });
    });
    revalidatePath("/suppliers");
    return { ok: true, message: d.id ? "Supplier updated." : "Supplier registered." };
  });
}

// ---------- Ingredients ----------
const ingredientSchema = z.object({
  id: z.coerce.number().int().optional(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z]{2,4}-\d{3,5}$/, "Ingredient code must look like ING-018."),
  name: z.string().trim().min(2, "Enter the ingredient name.").max(100),
  unit: z.string().trim().min(1, "Enter a unit of measurement.").max(20),
  reorderLevel: z.coerce.number({ error: "Enter a reorder level." }).min(0, "Reorder level cannot be negative."),
  supplierId: z.string().optional().transform((v) => (v ? Number(v) : null)),
  isActive: z.string().optional(),
});

export async function saveIngredient(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("ingredients.manage");
    const raw = Object.fromEntries(fd);
    const d = ingredientSchema.parse({ ...raw, id: raw.id || undefined });
    const data = {
      code: d.code, name: d.name, unit: d.unit, reorderLevel: new Prisma.Decimal(d.reorderLevel), supplierId: d.supplierId,
      isActive: d.id ? d.isActive === "on" : true,
    };
    const id = await prisma.$transaction(async (tx) => {
      const i = d.id ? await tx.ingredient.update({ where: { id: d.id }, data }) : await tx.ingredient.create({ data });
      await audit(tx, user.id, d.id ? "INGREDIENT_UPDATED" : "INGREDIENT_CREATED", "Ingredient", i.id, { code: i.code, reorderLevel: d.reorderLevel });
      return i.id;
    });
    revalidatePath("/ingredients");
    return { ok: true, message: d.id ? "Ingredient updated." : "Ingredient added.", id };
  });
}

const adjustSchema = z.object({
  ingredientId: z.coerce.number().int(),
  direction: z.enum(["add", "remove"]),
  quantity: z.coerce.number({ error: "Enter a quantity." }).positive("Quantity must be greater than zero."),
  reason: z.string().trim().min(5, "Give a clear reason for the adjustment (at least 5 characters)."),
  expiryDate: z.string().optional(),
});

/** Authorised stock adjustment (e.g. stock count correction, spillage). Always audited. */
export async function adjustIngredientStock(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("stock.adjust");
    const d = adjustSchema.parse(Object.fromEntries(fd));
    await prisma.$transaction(async (tx) => {
      const reference = `ADJ-${Date.now().toString(36).toUpperCase()}`;
      if (d.direction === "add") {
        await receiveIngredientBatch(tx, {
          ingredientId: d.ingredientId, deliveryId: null, batchNumber: reference, quantity: d.quantity,
          expiryDate: d.expiryDate ? dbDate(d.expiryDate) : null, reference, userId: user.id, movementType: "ADJUSTMENT", reason: d.reason,
        });
      } else {
        await consumeIngredient(tx, { ingredientId: d.ingredientId, quantity: d.quantity, movementType: "ADJUSTMENT", reference, reason: d.reason, userId: user.id, allowExpired: true });
      }
      await audit(tx, user.id, "STOCK_ADJUSTMENT", "Ingredient", d.ingredientId, { change: d.direction === "add" ? d.quantity : -d.quantity, reason: d.reason, reference });
    });
    revalidatePath(`/ingredients/${d.ingredientId}`);
    revalidatePath("/ingredients");
    return { ok: true, message: "Stock adjustment recorded." };
  });
}

const disposeSchema = z.object({ batchId: z.coerce.number().int(), ingredientId: z.coerce.number().int() });

/** Writes off whatever remains in an expired batch. */
export async function disposeExpiredBatch(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("stock.adjust");
    const d = disposeSchema.parse(Object.fromEntries(fd));
    await prisma.$transaction(async (tx) => {
      const b = await tx.ingredientBatch.findUnique({ where: { id: d.batchId } });
      if (!b) throw new RuleError("Batch not found.");
      const remaining = Number(b.quantityRemaining);
      if (remaining <= 0) throw new RuleError("This batch has no stock remaining.");
      await tx.ingredientBatch.update({ where: { id: b.id }, data: { quantityRemaining: 0 } });
      const ing = await tx.ingredient.update({ where: { id: b.ingredientId }, data: { currentQty: { decrement: b.quantityRemaining } } });
      await tx.stockMovement.create({
        data: { itemType: "INGREDIENT", ingredientId: b.ingredientId, movementType: "WASTE", quantity: b.quantityRemaining.negated(), balanceAfter: ing.currentQty, reference: b.batchNumber, reason: "Expired batch disposed", userId: user.id },
      });
      await audit(tx, user.id, "EXPIRED_BATCH_DISPOSED", "Ingredient", b.ingredientId, { batch: b.batchNumber, quantity: remaining });
    });
    revalidatePath(`/ingredients/${d.ingredientId}`);
    revalidatePath("/ingredients");
    return { ok: true, message: "Expired stock written off." };
  });
}

// ---------- Deliveries ----------
const lineSchema = z.object({
  ingredientId: z.coerce.number({ error: "Choose an ingredient on every line." }).int().positive("Choose an ingredient on every line."),
  batchNumber: z.string().trim().min(1, "Enter a batch number on every line.").max(40),
  quantity: z.coerce.number({ error: "Enter a quantity on every line." }).positive("Delivered quantities must be greater than zero."),
  expiryDate: z.string().optional(),
});
const deliverySchema = z.object({
  supplierId: z.coerce.number({ error: "Choose a supplier." }).int().positive("Choose a supplier."),
  deliveryDate: z.string().min(1, "Enter the delivery date."),
  supplierReference: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(255).optional(),
  lines: z.string().transform((s) => JSON.parse(s)).pipe(z.array(lineSchema).min(1, "Add at least one delivered ingredient.")),
});

export async function recordDelivery(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("deliveries.receive");
    const d = deliverySchema.parse(Object.fromEntries(fd));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.deliveryDate) || isNaN(dbDate(d.deliveryDate).getTime())) throw new RuleError("Delivery date is not valid.");
    if (d.deliveryDate > isoDate()) throw new RuleError("Delivery date cannot be in the future.");
    const deliveryDate = dbDate(d.deliveryDate);
    const seen = new Set<string>();
    for (const l of d.lines) {
      const key = `${l.ingredientId}:${l.batchNumber}`;
      if (seen.has(key)) throw new RuleError(`Batch ${l.batchNumber} is listed twice for the same ingredient.`);
      seen.add(key);
      if (l.expiryDate) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(l.expiryDate) || isNaN(dbDate(l.expiryDate).getTime())) throw new RuleError("One of the expiry dates is not a valid date.");
        if (l.expiryDate < d.deliveryDate) throw new RuleError(`Batch ${l.batchNumber}: expiry date cannot be before the delivery date.`);
      }
    }
    const ref = await prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.findUnique({ where: { id: d.supplierId } });
      if (!supplier?.isActive) throw new RuleError("The selected supplier is not active.");
      const reference = await nextReference(tx, "DEL", deliveryDate);
      const notes = [d.supplierReference && `Supplier ref: ${d.supplierReference}`, d.notes].filter(Boolean).join(" · ") || null;
      const delivery = await tx.ingredientDelivery.create({ data: { reference, supplierId: d.supplierId, deliveryDate, receivedById: user.id, notes } });
      for (const l of d.lines) {
        const exists = await tx.ingredientBatch.findUnique({ where: { ingredientId_batchNumber: { ingredientId: l.ingredientId, batchNumber: l.batchNumber } } });
        if (exists) throw new RuleError(`Batch number ${l.batchNumber} has already been recorded for this ingredient.`);
        await receiveIngredientBatch(tx, {
          ingredientId: l.ingredientId, deliveryId: delivery.id, batchNumber: l.batchNumber, quantity: l.quantity,
          expiryDate: l.expiryDate ? dbDate(l.expiryDate) : null, reference, userId: user.id,
        });
      }
      return reference;
    });
    revalidatePath("/deliveries");
    revalidatePath("/ingredients");
    return { ok: true, message: `Delivery ${ref} recorded and stock updated.`, id: ref };
  });
}
