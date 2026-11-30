"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { run, RuleError, type ActionResult } from "@/lib/action";
import { consumeIngredient, changeProductStock, estimateRequirements, usableQuantity, type Requirement } from "@/lib/stock";
import { nextReference } from "@/lib/refs";
import { dbDate, isoDate } from "@/lib/format";

// ---------- Recipes ----------
const recipeSchema = z.object({
  id: z.coerce.number().int().optional(),
  productId: z.coerce.number({ error: "Choose a product." }).int().positive("Choose a product."),
  name: z.string().trim().min(3, "Enter a recipe name.").max(100),
  standardYield: z.coerce.number({ error: "Enter the standard yield." }).int("Standard yield must be a whole number.").positive("Standard yield must be at least 1."),
  instructions: z.string().trim().max(5000).optional(),
  lines: z
    .string()
    .transform((s) => JSON.parse(s))
    .pipe(
      z
        .array(z.object({
          ingredientId: z.coerce.number({ error: "Choose an ingredient on every line." }).int().positive("Choose an ingredient on every line."),
          quantity: z.coerce.number({ error: "Enter a quantity on every line." }).positive("Ingredient quantities must be greater than zero."),
        }))
        .min(1, "A recipe needs at least one ingredient."),
    ),
});

export async function saveRecipe(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("recipes.manage");
    const raw = Object.fromEntries(fd);
    const d = recipeSchema.parse({ ...raw, id: raw.id || undefined });
    const ids = d.lines.map((l) => l.ingredientId);
    if (new Set(ids).size !== ids.length) throw new RuleError("Each ingredient can only appear once in a recipe.");
    const id = await prisma.$transaction(async (tx) => {
      const lines = d.lines.map((l) => ({ ingredientId: l.ingredientId, quantity: new Prisma.Decimal(l.quantity.toFixed(3)) }));
      let recipeId: number;
      if (d.id) {
        await tx.recipeIngredient.deleteMany({ where: { recipeId: d.id } });
        await tx.recipe.update({ where: { id: d.id }, data: { productId: d.productId, name: d.name, standardYield: d.standardYield, instructions: d.instructions || null, ingredients: { create: lines } } });
        recipeId = d.id;
      } else {
        // Only one active recipe per product: the new recipe replaces the old one, which is kept for history.
        await tx.recipe.updateMany({ where: { productId: d.productId, isActive: true }, data: { isActive: false } });
        const r = await tx.recipe.create({ data: { productId: d.productId, name: d.name, standardYield: d.standardYield, instructions: d.instructions || null, ingredients: { create: lines } } });
        recipeId = r.id;
      }
      await audit(tx, user.id, d.id ? "RECIPE_UPDATED" : "RECIPE_CREATED", "Recipe", recipeId, { name: d.name, yield: d.standardYield, ingredients: lines.length });
      return recipeId;
    });
    revalidatePath("/recipes");
    return { ok: true, message: d.id ? "Recipe updated." : "Recipe saved and set as the active recipe for this product.", id };
  });
}

// ---------- Planning ----------
type PlanLine = { productId: number; plannedQty: number };

export type PlanEstimate = { lines: { productId: number; name: string; plannedQty: number; recipe: string | null }[]; requirements: Requirement[]; hasShortfall: boolean; error?: string };

/** Live estimate used by the planning screen: total ingredients needed for all lines vs usable stock. */
export async function estimatePlan(lines: PlanLine[]): Promise<PlanEstimate> {
  await authorize("production.view");
  const valid = lines.filter((l) => l.productId > 0 && l.plannedQty > 0);
  const totals = new Map<number, Requirement>();
  const out: PlanEstimate["lines"] = [];
  for (const l of valid) {
    const product = await prisma.product.findUnique({ where: { id: l.productId }, include: { recipes: { where: { isActive: true }, take: 1 } } });
    if (!product) continue;
    const recipe = product.recipes[0];
    out.push({ productId: l.productId, name: product.name, plannedQty: l.plannedQty, recipe: recipe?.name ?? null });
    if (!recipe) continue;
    for (const r of await estimateRequirements(prisma, recipe.id, l.plannedQty)) {
      const t = totals.get(r.ingredientId);
      if (t) t.required = Math.round((t.required + r.required) * 1000) / 1000;
      else totals.set(r.ingredientId, { ...r });
    }
  }
  const requirements = [...totals.values()].map((r) => ({ ...r, shortfall: Math.max(0, Math.round((r.required - r.available) * 1000) / 1000) }));
  requirements.sort((a, b) => b.shortfall - a.shortfall || a.name.localeCompare(b.name));
  return { lines: out, requirements, hasShortfall: requirements.some((r) => r.shortfall > 0) };
}

const planSchema = z.object({
  productionDate: z.string().min(1, "Choose a production date."),
  responsibleId: z.coerce.number({ error: "Choose the responsible staff member." }).int().positive("Choose the responsible staff member."),
  lines: z
    .string()
    .transform((s) => JSON.parse(s))
    .pipe(
      z
        .array(z.object({
          productId: z.coerce.number({ error: "Choose a product on every line." }).int().positive("Choose a product on every line."),
          plannedQty: z.coerce.number({ error: "Enter a target quantity on every line." }).int("Target quantities must be whole numbers.").positive("Target quantities must be greater than zero.").max(10000, "Target quantity is too large."),
        }))
        .min(1, "Add at least one product to the plan."),
    ),
});

export async function createProductionPlan(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("production.plan");
    const d = planSchema.parse(Object.fromEntries(fd));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.productionDate) || isNaN(dbDate(d.productionDate).getTime())) throw new RuleError("Production date is not valid.");
    if (d.productionDate < isoDate()) throw new RuleError("Production date cannot be in the past.");
    const productionDate = dbDate(d.productionDate);
    const count = await prisma.$transaction(async (tx) => {
      const staff = await tx.user.findUnique({ where: { id: d.responsibleId } });
      if (!staff?.isActive || !["PRODUCTION", "MANAGER"].includes(staff.role)) throw new RuleError("The responsible person must be an active production staff member or manager.");
      for (const l of d.lines) {
        const product = await tx.product.findUnique({ where: { id: l.productId }, include: { recipes: { where: { isActive: true }, take: 1 } } });
        if (!product?.isActive) throw new RuleError("Only active products can be added to a production plan.");
        if (!product.recipes[0]) throw new RuleError(`${product.name} has no active recipe. Add a recipe before planning production.`);
        const batchCode = await nextReference(tx, "PB", productionDate);
        const b = await tx.productionBatch.create({
          data: { batchCode, productId: product.id, recipeId: product.recipes[0].id, plannedQty: l.plannedQty, productionDate, responsibleId: d.responsibleId, status: "PLANNED" },
        });
        await audit(tx, user.id, "PRODUCTION_PLANNED", "ProductionBatch", b.id, { batchCode, product: product.code, plannedQty: l.plannedQty });
      }
      return d.lines.length;
    });
    revalidatePath("/production");
    return { ok: true, message: `${count} batch${count > 1 ? "es" : ""} added to the production plan for ${d.productionDate}.` };
  });
}

// ---------- Batch lifecycle ----------
const idSchema = z.object({ id: z.coerce.number().int() });

export async function startBatch(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("production.record");
    const { id } = idSchema.parse(Object.fromEntries(fd));
    await prisma.$transaction(async (tx) => {
      const b = await tx.productionBatch.findUnique({ where: { id } });
      if (!b) throw new RuleError("Batch not found.");
      if (b.status !== "PLANNED") throw new RuleError("Only planned batches can be started.");
      await tx.productionBatch.update({ where: { id }, data: { status: "IN_PROGRESS" } });
      await audit(tx, user.id, "PRODUCTION_STARTED", "ProductionBatch", id, { batchCode: b.batchCode });
    });
    revalidatePath(`/production/${id}`);
    revalidatePath("/production");
    return { ok: true, message: "Batch marked as in progress." };
  });
}

export async function cancelBatch(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("production.plan");
    const { id } = idSchema.parse(Object.fromEntries(fd));
    const reason = String(fd.get("reason") ?? "").trim();
    if (reason.length < 3) throw new RuleError("Give a reason for cancelling the batch.");
    await prisma.$transaction(async (tx) => {
      const b = await tx.productionBatch.findUnique({ where: { id } });
      if (!b) throw new RuleError("Batch not found.");
      if (b.status === "COMPLETED" || b.status === "CANCELLED") throw new RuleError("Completed or cancelled batches cannot be cancelled.");
      await tx.productionBatch.update({ where: { id }, data: { status: "CANCELLED", notes: reason } });
      await audit(tx, user.id, "PRODUCTION_CANCELLED", "ProductionBatch", id, { batchCode: b.batchCode, reason });
    });
    revalidatePath(`/production/${id}`);
    revalidatePath("/production");
    return { ok: true, message: "Batch cancelled." };
  });
}

const completeSchema = z
  .object({
    id: z.coerce.number().int(),
    actualQty: z.coerce.number({ error: "Enter the actual quantity produced." }).int("Actual quantity must be a whole number.").min(0, "Actual quantity cannot be negative."),
    wasteQty: z.coerce.number({ error: "Enter the waste quantity (0 if none)." }).int("Waste must be a whole number.").min(0, "Waste cannot be negative."),
    notes: z.string().trim().max(255).optional(),
    usage: z
      .string()
      .transform((s) => JSON.parse(s))
      .pipe(z.array(z.object({ ingredientId: z.coerce.number().int(), quantity: z.coerce.number({ error: "Enter every ingredient quantity used." }).min(0, "Ingredient usage cannot be negative.") }))),
  })
  .refine((d) => d.wasteQty <= d.actualQty, { message: "Damaged/wasted quantity cannot be more than the quantity produced." });

/**
 * Finalises a batch. Business rule: the batch cannot be finalised if any ingredient quantity
 * is unavailable. Ingredient use, finished-goods stock and the batch status are updated in one
 * transaction, so a failure leaves nothing partly saved.
 */
export async function completeBatch(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("production.record");
    const d = completeSchema.parse(Object.fromEntries(fd));
    await prisma.$transaction(async (tx) => {
      const b = await tx.productionBatch.findUnique({ where: { id: d.id }, include: { product: true } });
      if (!b) throw new RuleError("Batch not found.");
      if (b.status === "COMPLETED") throw new RuleError("This batch has already been completed.");
      if (b.status === "CANCELLED") throw new RuleError("A cancelled batch cannot be completed.");
      const shortages: string[] = [];
      for (const u of d.usage) {
        if (u.quantity <= 0) continue;
        const available = await usableQuantity(tx, u.ingredientId);
        if (available + 1e-9 < u.quantity) {
          const ing = await tx.ingredient.findUnique({ where: { id: u.ingredientId } });
          shortages.push(`${ing?.name}: need ${u.quantity} ${ing?.unit}, usable ${Math.round(available * 1000) / 1000} ${ing?.unit}`);
        }
      }
      if (shortages.length) throw new RuleError(`Batch cannot be finalised – insufficient ingredient stock. ${shortages.join("; ")}.`);
      for (const u of d.usage) {
        if (u.quantity <= 0) continue;
        const allocations = await consumeIngredient(tx, { ingredientId: u.ingredientId, quantity: u.quantity, movementType: "PRODUCTION_USE", reference: b.batchCode, userId: user.id });
        for (const a of allocations) {
          await tx.productionIngredientUsage.create({ data: { productionBatchId: b.id, ingredientId: u.ingredientId, ingredientBatchId: a.batchId, quantityUsed: new Prisma.Decimal(a.quantity.toFixed(3)) } });
        }
      }
      const good = d.actualQty - d.wasteQty;
      if (good > 0) await changeProductStock(tx, { productId: b.productId, delta: good, movementType: "PRODUCTION_OUTPUT", reference: b.batchCode, userId: user.id });
      await tx.productionBatch.update({
        where: { id: b.id },
        data: { status: "COMPLETED", actualQty: d.actualQty, wasteQty: d.wasteQty, notes: d.notes || b.notes, completedAt: new Date() },
      });
      await audit(tx, user.id, "PRODUCTION_COMPLETED", "ProductionBatch", b.id, { batchCode: b.batchCode, planned: b.plannedQty, actual: d.actualQty, waste: d.wasteQty });
    });
    revalidatePath(`/production/${d.id}`);
    revalidatePath("/production");
    return { ok: true, message: "Batch completed. Ingredient stock and product availability have been updated." };
  });
}
