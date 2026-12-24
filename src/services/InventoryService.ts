// Module owner: Mohamed Shafie (25046932). Practice project, written with AI assistance.
import { z } from "zod";
import type { MovementType } from "@prisma/client";
import { prisma, nextReference, transaction, type Tx } from "@/lib/db";
import { assertCan, type Actor } from "@/lib/auth";
import { RuleError, addDays, parseDate, qty, round3, today } from "@/lib/utils";
import { AdminService } from "./AdminService";

const optionalId = z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().optional());
const optionalText = (max: number) => z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().max(max).optional());

const supplierSchema = z.object({
  id: optionalId,
  name: z.string().trim().min(2, "Enter the supplier name.").max(100),
  contactPerson: optionalText(100),
  phone: z.string().trim().regex(/^[0-9+ ]{7,20}$/, "Enter a valid phone number."),
  email: z.preprocess((v) => (v === "" ? undefined : v), z.email("Enter a valid email address.").optional()),
  address: optionalText(255),
  isActive: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
});

const ingredientSchema = z.object({
  id: optionalId,
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/, "Ingredient code must be 2 to 20 letters, numbers or dashes."),
  name: z.string().trim().min(2, "Enter the ingredient name.").max(100),
  unit: z.enum(["kg", "g", "L", "ml", "pcs"], { error: "Choose a unit." }),
  reorderLevel: z.coerce.number({ error: "Enter the reorder level." }).min(0, "Reorder level cannot be negative.").max(999999),
  supplierId: optionalId,
});

const deliverySchema = z.object({
  supplierId: z.coerce.number({ error: "Choose a supplier." }).int().positive("Choose a supplier."),
  deliveryDate: z.string().min(1, "Enter the delivery date."),
  lines: z.array(z.object({
    ingredientId: z.coerce.number({ error: "Choose an ingredient on every line." }).int().positive("Choose an ingredient on every line."),
    batchNumber: z.string().trim().min(1, "Enter a batch number on every line.").max(40),
    quantity: z.coerce.number({ error: "Enter a quantity on every line." }).positive("Delivered quantities must be greater than zero.").max(999999),
    expiryDate: z.string().optional(),
  })).min(1, "Add at least one ingredient to the delivery."),
});

const adjustSchema = z.object({
  ingredientId: z.coerce.number().int().positive("Choose an ingredient."),
  batchId: optionalId,
  direction: z.enum(["INCREASE", "DECREASE", "WASTE"], { error: "Choose the type of adjustment." }),
  quantity: z.coerce.number({ error: "Enter a quantity." }).positive("Quantity must be greater than zero.").max(999999),
  reason: z.string().trim().min(5, "Give a reason of at least 5 characters.").max(255),
});

export type ExpiryState = "EXPIRED" | "NEAR" | "OK" | "NONE";

/** Suppliers, ingredients, deliveries, ingredient batches and every ingredient stock movement. */
export class InventoryService {
  static expiryState(expiry: Date | null, nearExpiryDays: number): ExpiryState {
    if (!expiry) return "NONE";
    if (expiry < today()) return "EXPIRED";
    return expiry <= addDays(today(), nearExpiryDays) ? "NEAR" : "OK";
  }

  static async saveSupplier(actor: Actor, input: unknown) {
    assertCan(actor, "suppliers.manage");
    const d = supplierSchema.parse(input);
    const clash = await prisma.supplier.findUnique({ where: { name: d.name } });
    if (clash && clash.id !== d.id) throw new RuleError("A supplier with that name is already registered.");
    const { id, ...data } = d;
    const clean = { ...data, contactPerson: data.contactPerson ?? null, email: data.email ?? null, address: data.address ?? null };
    if (id) await prisma.supplier.update({ where: { id }, data: clean });
    else await prisma.supplier.create({ data: clean });
  }

  /** Quantity is never edited here: it only changes through deliveries, production and adjustments. */
  static async saveIngredient(actor: Actor, input: unknown) {
    assertCan(actor, "ingredients.manage");
    const d = ingredientSchema.parse(input);
    const clash = await prisma.ingredient.findUnique({ where: { code: d.code } });
    if (clash && clash.id !== d.id) throw new RuleError(`Ingredient code ${d.code} is already used by ${clash.name}. Codes must be unique.`);
    const data = { code: d.code, name: d.name, unit: d.unit, reorderLevel: d.reorderLevel, supplierId: d.supplierId ?? null };
    if (d.id) await prisma.ingredient.update({ where: { id: d.id }, data });
    else await prisma.ingredient.create({ data });
  }

  /** Records a delivery: one batch per line, stock increased and a movement written, all in one transaction. */
  static async receiveDelivery(actor: Actor, input: unknown) {
    assertCan(actor, "deliveries.receive");
    const d = deliverySchema.parse(input);
    const deliveryDate = parseDate(d.deliveryDate);
    if (deliveryDate > today()) throw new RuleError("The delivery date cannot be in the future.");
    return transaction(async (tx) => {
      const supplier = await tx.supplier.findUnique({ where: { id: d.supplierId } });
      if (!supplier?.isActive) throw new RuleError("Choose an active supplier.");
      const reference = await nextReference(tx, "DEL");
      const delivery = await tx.ingredientDelivery.create({ data: { reference, supplierId: d.supplierId, deliveryDate, receivedById: actor.id } });
      for (const line of d.lines) {
        const expiryDate = line.expiryDate ? parseDate(line.expiryDate) : null;
        if (expiryDate && expiryDate <= deliveryDate) throw new RuleError(`Batch ${line.batchNumber}: the expiry date must be after the delivery date.`);
        const ingredient = await tx.ingredient.findUnique({ where: { id: line.ingredientId } });
        if (!ingredient) throw new RuleError("Choose an ingredient on every line.");
        if (await tx.ingredientBatch.findUnique({ where: { ingredientId_batchNumber: { ingredientId: line.ingredientId, batchNumber: line.batchNumber } } })) {
          throw new RuleError(`Batch number ${line.batchNumber} already exists for ${ingredient.name}.`);
        }
        await InventoryService.addBatch(tx, actor, { ingredientId: line.ingredientId, deliveryId: delivery.id, batchNumber: line.batchNumber, quantity: line.quantity, expiryDate, type: "DELIVERY", reference });
      }
      return reference;
    });
  }

  /** Authorised stock adjustment (stock count correction or waste write-off). Always audited. */
  static async adjustStock(actor: Actor, input: unknown) {
    assertCan(actor, "stock.adjust");
    const d = adjustSchema.parse(input);
    await transaction(async (tx) => {
      const ingredient = await tx.ingredient.findUniqueOrThrow({ where: { id: d.ingredientId } });
      const reference = await nextReference(tx, "ADJ");
      if (d.direction === "INCREASE") {
        await InventoryService.addBatch(tx, actor, { ingredientId: d.ingredientId, deliveryId: null, batchNumber: reference, quantity: d.quantity, expiryDate: null, type: "ADJUSTMENT", reference, reason: d.reason });
      } else {
        await InventoryService.consume(tx, actor, { ingredientId: d.ingredientId, quantity: d.quantity, type: d.direction === "WASTE" ? "WASTE" : "ADJUSTMENT", reference, reason: d.reason, includeExpired: true, batchId: d.batchId });
      }
      const sign = d.direction === "INCREASE" ? "+" : "-";
      await AdminService.audit(tx, actor, "STOCK_ADJUSTED", "Ingredient", d.ingredientId, `${ingredient.name}: ${sign}${qty(d.quantity)} ${ingredient.unit} (${d.direction === "WASTE" ? "waste" : "adjustment"}). Reason: ${d.reason}`);
    });
  }

  private static async addBatch(tx: Tx, actor: Actor, a: { ingredientId: number; deliveryId: number | null; batchNumber: string; quantity: number; expiryDate: Date | null; type: MovementType; reference: string; reason?: string }) {
    await tx.ingredientBatch.create({
      data: { ingredientId: a.ingredientId, deliveryId: a.deliveryId, batchNumber: a.batchNumber, quantityReceived: a.quantity, quantityRemaining: a.quantity, expiryDate: a.expiryDate },
    });
    const updated = await tx.ingredient.update({ where: { id: a.ingredientId }, data: { currentQty: { increment: a.quantity } } });
    await tx.stockMovement.create({
      data: { ingredientId: a.ingredientId, type: a.type, quantity: a.quantity, balanceAfter: updated.currentQty, reference: a.reference, reason: a.reason, userId: actor.id },
    });
  }

  /** Stock that production may use: batches with quantity left that have not expired. */
  static async usable(tx: Tx, ingredientId: number) {
    const sum = await tx.ingredientBatch.aggregate({
      where: { ingredientId, quantityRemaining: { gt: 0 }, OR: [{ expiryDate: null }, { expiryDate: { gte: today() } }] },
      _sum: { quantityRemaining: true },
    });
    return Number(sum._sum.quantityRemaining ?? 0);
  }

  /**
   * Takes stock out of an ingredient's batches, earliest expiry first.
   * Production skips expired batches; adjustments and write-offs may use them.
   */
  static async consume(tx: Tx, actor: Actor, a: { ingredientId: number; quantity: number; type: MovementType; reference: string; reason?: string; includeExpired?: boolean; batchId?: number }) {
    const ingredient = await tx.ingredient.findUniqueOrThrow({ where: { id: a.ingredientId } });
    const batches = (await tx.ingredientBatch.findMany({
      where: {
        ingredientId: a.ingredientId,
        quantityRemaining: { gt: 0 },
        ...(a.batchId ? { id: a.batchId } : {}),
        ...(a.includeExpired ? {} : { OR: [{ expiryDate: null }, { expiryDate: { gte: today() } }] }),
      },
    })).sort((x, y) => (x.expiryDate?.getTime() ?? Infinity) - (y.expiryDate?.getTime() ?? Infinity) || x.id - y.id);
    const available = round3(batches.reduce((sum, b) => sum + Number(b.quantityRemaining), 0));
    if (available < a.quantity) {
      throw new RuleError(`Not enough ${ingredient.name}: ${qty(a.quantity)} ${ingredient.unit} needed, only ${qty(available)} ${ingredient.unit} available.`);
    }
    // Each decrement only happens if that much is still there when the UPDATE runs, so a batch or the total can
    // never go below zero, even if another transaction used the same stock after it was read above.
    const busy = () => new RuleError(`The stock of ${ingredient.name} was changed by someone else at the same moment. Nothing was saved; please try again.`);
    let left = a.quantity;
    for (const batch of batches) {
      if (left <= 0) break;
      const take = Math.min(left, Number(batch.quantityRemaining));
      const used = await tx.ingredientBatch.updateMany({ where: { id: batch.id, quantityRemaining: { gte: take } }, data: { quantityRemaining: { decrement: take } } });
      if (used.count === 0) throw busy();
      left = round3(left - take);
    }
    const total = await tx.ingredient.updateMany({ where: { id: a.ingredientId, currentQty: { gte: a.quantity } }, data: { currentQty: { decrement: a.quantity } } });
    if (total.count === 0) throw busy();
    const updated = await tx.ingredient.findUniqueOrThrow({ where: { id: a.ingredientId } });
    await tx.stockMovement.create({
      data: { ingredientId: a.ingredientId, type: a.type, quantity: -a.quantity, balanceAfter: updated.currentQty, reference: a.reference, reason: a.reason, userId: actor.id },
    });
  }

  /** Warnings for authorised users: ingredients at or below reorder level, and batches expired or near expiry. */
  static async alerts() {
    const { nearExpiryDays } = await AdminService.settings();
    const ingredients = await prisma.ingredient.findMany({ orderBy: { name: "asc" } });
    const lowStock = ingredients.filter((i) => Number(i.currentQty) <= Number(i.reorderLevel));
    const batches = await prisma.ingredientBatch.findMany({
      where: { quantityRemaining: { gt: 0 }, expiryDate: { lte: addDays(today(), nearExpiryDays) } },
      include: { ingredient: true },
      orderBy: { expiryDate: "asc" },
    });
    return {
      nearExpiryDays,
      lowStock,
      expired: batches.filter((b) => b.expiryDate! < today()),
      nearExpiry: batches.filter((b) => b.expiryDate! >= today()),
    };
  }
}
