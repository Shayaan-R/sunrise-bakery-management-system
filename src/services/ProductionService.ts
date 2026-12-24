// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import { z } from "zod";
import { prisma, nextReference, transaction, type Tx } from "@/lib/db";
import { assertCan, type Actor } from "@/lib/auth";
import { RuleError, dayRange, isoDate, parseDate, qty, round3, today } from "@/lib/utils";
import { InventoryService } from "./InventoryService";
import { ProductService } from "./ProductService";

const recipeSchema = z.object({
  productId: z.coerce.number({ error: "Choose a product." }).int().positive("Choose a product."),
  name: z.string().trim().min(2, "Enter a recipe name.").max(100),
  standardYield: z.coerce.number({ error: "Enter the standard yield." }).int("Standard yield must be a whole number.").positive("Standard yield must be at least 1.").max(100000),
  lines: z.array(z.object({
    ingredientId: z.coerce.number({ error: "Choose an ingredient on every line." }).int().positive("Choose an ingredient on every line."),
    quantity: z.coerce.number({ error: "Enter a quantity on every line." }).positive("Ingredient quantities must be greater than zero.").max(999999),
  })).min(1, "A recipe needs at least one ingredient."),
});

const planSchema = z.object({
  productId: z.coerce.number({ error: "Choose a product." }).int().positive("Choose a product."),
  plannedQty: z.coerce.number({ error: "Enter the target quantity." }).int("Target quantity must be a whole number.").positive("Target quantity must be at least 1.").max(100000),
  productionDate: z.string().min(1, "Enter the production date."),
  staffId: z.coerce.number({ error: "Choose the responsible staff member." }).int().positive("Choose the responsible staff member."),
});

const completeSchema = z.object({
  batchId: z.coerce.number().int().positive(),
  actualQty: z.coerce.number({ error: "Enter the actual quantity produced." }).int("Actual quantity must be a whole number.").min(0, "Actual quantity cannot be negative.").max(100000),
  wasteQty: z.coerce.number({ error: "Enter the wasted quantity (0 if none)." }).int("Wasted quantity must be a whole number.").min(0, "Wasted quantity cannot be negative.").max(100000),
  usage: z.array(z.object({
    ingredientId: z.coerce.number().int().positive(),
    quantity: z.coerce.number({ error: "Enter the quantity used for every ingredient." }).min(0, "Ingredient usage cannot be negative.").max(999999),
  })),
});

export type Demand = { productId: number; code: string; name: string; ordered: number; orders: number; inStock: number; toMake: number; shortfall: number };

export type Requirement = { ingredientId: number; name: string; unit: string; required: number; available: number; shortfall: number };

/** Recipes, daily production plans and batch recording. */
export class ProductionService {
  /** Saves a new recipe version for a product. Earlier versions are kept as history but only one is active. */
  static async saveRecipe(actor: Actor, input: unknown) {
    assertCan(actor, "recipes.manage");
    const d = recipeSchema.parse(input);
    if (new Set(d.lines.map((l) => l.ingredientId)).size !== d.lines.length) throw new RuleError("Each ingredient can appear only once in a recipe.");
    await transaction(async (tx) => {
      await tx.recipe.updateMany({ where: { productId: d.productId, isActive: true }, data: { isActive: false } });
      await tx.recipe.create({ data: { productId: d.productId, name: d.name, standardYield: d.standardYield, ingredients: { create: d.lines } } });
    });
  }

  /** Scales a recipe to a quantity and compares each ingredient with the usable stock. */
  static async estimate(tx: Tx, recipeId: number, quantity: number): Promise<Requirement[]> {
    const recipe = await tx.recipe.findUniqueOrThrow({ where: { id: recipeId }, include: { ingredients: { include: { ingredient: true } } } });
    const out: Requirement[] = [];
    for (const line of recipe.ingredients) {
      const required = round3((Number(line.quantity) * quantity) / recipe.standardYield);
      const available = await InventoryService.usable(tx, line.ingredientId);
      out.push({ ingredientId: line.ingredientId, name: line.ingredient.name, unit: line.ingredient.unit, required, available, shortfall: round3(Math.max(0, required - available)) });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Total ingredient needs of every open batch on one production date, against usable stock. */
  static async requirementsForDate(date: Date): Promise<Requirement[]> {
    const batches = await prisma.productionBatch.findMany({ where: { productionDate: date, status: { in: ["PLANNED", "IN_PROGRESS"] } } });
    const totals = new Map<number, Requirement>();
    for (const batch of batches) {
      for (const r of await ProductionService.estimate(prisma, batch.recipeId, batch.plannedQty)) {
        const t = totals.get(r.ingredientId);
        if (t) t.required = round3(t.required + r.required);
        else totals.set(r.ingredientId, { ...r });
      }
    }
    return [...totals.values()].map((t) => ({ ...t, shortfall: round3(Math.max(0, t.required - t.available)) })).sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Customer orders due for collection on a date that still need their products (Received, Confirmed or
   * In Preparation), per product, against current product stock plus the batches on that date still to be made.
   * Lets the manager plan production according to demand. Stock is shared with the counter, so it is a guide.
   */
  static async demandForDate(date: Date): Promise<Demand[]> {
    const day = isoDate(date);
    const [items, batches] = await Promise.all([
      prisma.orderItem.findMany({
        where: { order: { collectionAt: dayRange(day, day), status: { in: ["RECEIVED", "CONFIRMED", "IN_PREPARATION"] } } },
        include: { product: true },
      }),
      prisma.productionBatch.findMany({ where: { productionDate: date, status: { in: ["PLANNED", "IN_PROGRESS"] } } }),
    ]);
    const rows = new Map<number, Demand & { orderIds: Set<number> }>();
    for (const i of items) {
      const r = rows.get(i.productId) ?? { productId: i.productId, code: i.product.code, name: i.product.name, ordered: 0, orders: 0, inStock: i.product.stockQty, toMake: 0, shortfall: 0, orderIds: new Set<number>() };
      r.ordered += i.quantity;
      r.orderIds.add(i.orderId);
      rows.set(i.productId, r);
    }
    for (const b of batches) {
      const r = rows.get(b.productId);
      if (r) r.toMake += b.plannedQty;
    }
    return [...rows.values()]
      .map(({ orderIds, ...r }) => ({ ...r, orders: orderIds.size, shortfall: Math.max(0, r.ordered - r.inStock - r.toMake) }))
      .sort((a, b) => b.shortfall - a.shortfall || a.name.localeCompare(b.name));
  }

  private static shortageMessage(short: Requirement[]) {
    return short.map((r) => `${r.name} needs ${qty(r.required)} ${r.unit}, only ${qty(r.available)} ${r.unit} available`).join("; ");
  }

  /** Adds a batch to the production plan of a date. Returns a warning if ingredients are short. */
  static async planBatch(actor: Actor, input: unknown) {
    assertCan(actor, "production.plan");
    const d = planSchema.parse(input);
    const productionDate = parseDate(d.productionDate);
    if (productionDate < today()) throw new RuleError("The production date cannot be in the past.");
    return transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: d.productId }, include: { recipes: { where: { isActive: true } } } });
      if (!product?.isActive) throw new RuleError("Choose an active product.");
      const recipe = product.recipes[0];
      if (!recipe) throw new RuleError(`${product.name} has no recipe yet. Add a recipe before planning it.`);
      const staff = await tx.user.findUnique({ where: { id: d.staffId } });
      if (!staff?.isActive || !["PRODUCTION", "MANAGER", "ADMIN"].includes(staff.role)) throw new RuleError("Choose an active member of production staff.");
      const reference = await nextReference(tx, "PB");
      await tx.productionBatch.create({ data: { reference, productId: product.id, recipeId: recipe.id, plannedQty: d.plannedQty, productionDate, staffId: d.staffId } });
      const short = (await ProductionService.estimate(tx, recipe.id, d.plannedQty)).filter((r) => r.shortfall > 0);
      return { reference, warning: short.length ? `Insufficient stock: ${ProductionService.shortageMessage(short)}.` : null };
    });
  }

  /** Confirms that production of a planned batch starts. Refused while the estimated ingredients are short. */
  static async startBatch(actor: Actor, batchId: number) {
    assertCan(actor, "production.record");
    await transaction(async (tx) => {
      const batch = await tx.productionBatch.findUniqueOrThrow({ where: { id: batchId } });
      if (batch.status !== "PLANNED") throw new RuleError("Only a planned batch can be started.");
      const short = (await ProductionService.estimate(tx, batch.recipeId, batch.plannedQty)).filter((r) => r.shortfall > 0);
      if (short.length) throw new RuleError(`Cannot start this batch: ${ProductionService.shortageMessage(short)}.`);
      await tx.productionBatch.update({ where: { id: batchId }, data: { status: "IN_PROGRESS" } });
    });
  }

  /**
   * Finalises a batch: records actual output, waste and ingredient usage, takes the ingredients out of stock
   * and adds the good units to product stock. Refused, with nothing saved, if any ingredient is unavailable.
   */
  static async completeBatch(actor: Actor, input: unknown) {
    assertCan(actor, "production.record");
    const d = completeSchema.parse(input);
    if (d.actualQty + d.wasteQty === 0) throw new RuleError("Enter the quantity produced or the quantity wasted.");
    await transaction(async (tx) => {
      const batch = await tx.productionBatch.findUniqueOrThrow({ where: { id: d.batchId }, include: { recipe: { include: { ingredients: true } } } });
      if (batch.status !== "IN_PROGRESS") throw new RuleError("Start the batch before recording its output.");
      const recipeIds = batch.recipe.ingredients.map((i) => i.ingredientId);
      const usage = d.usage.filter((u) => recipeIds.includes(u.ingredientId));
      if (usage.length !== recipeIds.length) throw new RuleError("Enter the quantity used for every ingredient in the recipe.");

      const short: Requirement[] = [];
      for (const u of usage) {
        const available = await InventoryService.usable(tx, u.ingredientId);
        if (u.quantity > available) {
          const ing = await tx.ingredient.findUniqueOrThrow({ where: { id: u.ingredientId } });
          short.push({ ingredientId: ing.id, name: ing.name, unit: ing.unit, required: u.quantity, available, shortfall: round3(u.quantity - available) });
        }
      }
      if (short.length) throw new RuleError(`Cannot finalise this batch: ${ProductionService.shortageMessage(short)}.`);

      for (const u of usage) {
        if (u.quantity > 0) await InventoryService.consume(tx, actor, { ingredientId: u.ingredientId, quantity: u.quantity, type: "PRODUCTION_USE", reference: batch.reference });
        await tx.productionIngredientUsage.create({ data: { batchId: batch.id, ingredientId: u.ingredientId, quantity: u.quantity } });
      }
      if (d.actualQty > 0) await ProductService.changeStock(tx, actor, { productId: batch.productId, delta: d.actualQty, type: "PRODUCTION_OUTPUT", reference: batch.reference });
      await tx.productionBatch.update({ where: { id: batch.id }, data: { status: "COMPLETED", actualQty: d.actualQty, wasteQty: d.wasteQty, completedAt: new Date() } });
    });
  }

  /** Removes a batch from the plan. Nothing has been taken from stock before completion, so stock is unchanged. */
  static async cancelBatch(actor: Actor, batchId: number) {
    assertCan(actor, "production.plan");
    const batch = await prisma.productionBatch.findUniqueOrThrow({ where: { id: batchId } });
    if (batch.status === "COMPLETED" || batch.status === "CANCELLED") throw new RuleError("A completed or cancelled batch cannot be cancelled.");
    await prisma.productionBatch.update({ where: { id: batchId }, data: { status: "CANCELLED" } });
  }
}
