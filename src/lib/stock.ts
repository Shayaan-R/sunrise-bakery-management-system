import { Prisma, type MovementType } from "@prisma/client";
import { RuleError } from "./errors";
import { toNum, todayDb } from "./format";

type Tx = Prisma.TransactionClient;
const D = (n: number) => new Prisma.Decimal(n.toFixed(3));


/** Batches that can still be used: stock remaining and not expired (no expiry date counts as usable). */
function usableBatchFilter(ingredientId: number) {
  return {
    ingredientId,
    quantityRemaining: { gt: 0 },
    OR: [{ expiryDate: null }, { expiryDate: { gte: todayDb() } }],
  } satisfies Prisma.IngredientBatchWhereInput;
}

/** Quantity of an ingredient available for production (excludes expired batches). */
export async function usableQuantity(tx: Tx, ingredientId: number) {
  const agg = await tx.ingredientBatch.aggregate({
    where: usableBatchFilter(ingredientId),
    _sum: { quantityRemaining: true },
  });
  return toNum(agg._sum.quantityRemaining);
}

export type Requirement = {
  ingredientId: number;
  code: string;
  name: string;
  unit: string;
  required: number;
  available: number;
  shortfall: number;
};

/** Scales a recipe to the planned quantity and compares it with usable stock. */
export async function estimateRequirements(tx: Tx, recipeId: number, plannedQty: number): Promise<Requirement[]> {
  const recipe = await tx.recipe.findUnique({
    where: { id: recipeId },
    include: { ingredients: { include: { ingredient: true } } },
  });
  if (!recipe) throw new RuleError("Recipe not found.");
  const factor = plannedQty / recipe.standardYield;
  const out: Requirement[] = [];
  for (const ri of recipe.ingredients) {
    const required = Math.round(toNum(ri.quantity) * factor * 1000) / 1000;
    const available = await usableQuantity(tx, ri.ingredientId);
    out.push({
      ingredientId: ri.ingredientId,
      code: ri.ingredient.code,
      name: ri.ingredient.name,
      unit: ri.ingredient.unit,
      required,
      available,
      shortfall: Math.max(0, Math.round((required - available) * 1000) / 1000),
    });
  }
  return out;
}

async function recordMovement(
  tx: Tx,
  data: {
    ingredientId?: number;
    productId?: number;
    movementType: MovementType;
    quantity: number;
    balanceAfter: number;
    reference?: string;
    reason?: string;
    userId: number;
  },
) {
  await tx.stockMovement.create({
    data: {
      itemType: data.ingredientId ? "INGREDIENT" : "PRODUCT",
      ingredientId: data.ingredientId,
      productId: data.productId,
      movementType: data.movementType,
      quantity: D(data.quantity),
      balanceAfter: D(data.balanceAfter),
      reference: data.reference,
      reason: data.reason,
      userId: data.userId,
    },
  });
}

/** Adds a received batch to stock. */
export async function receiveIngredientBatch(
  tx: Tx,
  args: { ingredientId: number; deliveryId: number | null; batchNumber: string; quantity: number; expiryDate: Date | null; reference: string; userId: number; movementType?: MovementType; reason?: string },
) {
  if (args.quantity <= 0) throw new RuleError("Received quantity must be greater than zero.");
  await tx.ingredientBatch.create({
    data: {
      ingredientId: args.ingredientId,
      deliveryId: args.deliveryId,
      batchNumber: args.batchNumber,
      quantityReceived: D(args.quantity),
      quantityRemaining: D(args.quantity),
      expiryDate: args.expiryDate,
    },
  });
  const ing = await tx.ingredient.update({
    where: { id: args.ingredientId },
    data: { currentQty: { increment: D(args.quantity) } },
  });
  await recordMovement(tx, {
    ingredientId: args.ingredientId,
    movementType: args.movementType ?? "DELIVERY",
    quantity: args.quantity,
    balanceAfter: toNum(ing.currentQty),
    reference: args.reference,
    reason: args.reason,
    userId: args.userId,
  });
}

/**
 * Removes stock from an ingredient, first-expiring batch first (FEFO).
 * For production use, expired batches are skipped and a shortage is an error.
 * Returns the batch allocations so production usage can be recorded per batch.
 */
export async function consumeIngredient(
  tx: Tx,
  args: { ingredientId: number; quantity: number; movementType: MovementType; reference: string; reason?: string; userId: number; allowExpired?: boolean },
) {
  const where = args.allowExpired
    ? { ingredientId: args.ingredientId, quantityRemaining: { gt: 0 } }
    : usableBatchFilter(args.ingredientId);
  const batches = await tx.ingredientBatch.findMany({
    where,
    orderBy: [{ expiryDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
  });
  const total = batches.reduce((s, b) => s + toNum(b.quantityRemaining), 0);
  if (total + 1e-9 < args.quantity) {
    const ing = await tx.ingredient.findUnique({ where: { id: args.ingredientId } });
    throw new RuleError(
      `Insufficient stock of ${ing?.name ?? "ingredient"}: ${args.quantity} ${ing?.unit ?? ""} needed but only ${Math.round(total * 1000) / 1000} ${ing?.unit ?? ""} usable.`,
    );
  }
  let remaining = args.quantity;
  const allocations: { batchId: number; quantity: number }[] = [];
  for (const b of batches) {
    if (remaining <= 1e-9) break;
    const take = Math.min(remaining, toNum(b.quantityRemaining));
    await tx.ingredientBatch.update({ where: { id: b.id }, data: { quantityRemaining: { decrement: D(take) } } });
    allocations.push({ batchId: b.id, quantity: take });
    remaining -= take;
  }
  const ing = await tx.ingredient.update({
    where: { id: args.ingredientId },
    data: { currentQty: { decrement: D(args.quantity) } },
  });
  await recordMovement(tx, {
    ingredientId: args.ingredientId,
    movementType: args.movementType,
    quantity: -args.quantity,
    balanceAfter: toNum(ing.currentQty),
    reference: args.reference,
    reason: args.reason,
    userId: args.userId,
  });
  return allocations;
}

/** Changes finished-product stock. Prevents stock going below zero for stock-tracked products. */
export async function changeProductStock(
  tx: Tx,
  args: { productId: number; delta: number; movementType: MovementType; reference: string; reason?: string; userId: number },
) {
  const product = await tx.product.findUnique({ where: { id: args.productId } });
  if (!product) throw new RuleError("Product not found.");
  if (!product.trackStock) return product;
  if (product.stockQty + args.delta < 0) {
    throw new RuleError(`Not enough ${product.name} available: ${product.stockQty} in stock, ${-args.delta} requested.`);
  }
  const updated = await tx.product.update({
    where: { id: args.productId },
    data: { stockQty: { increment: args.delta } },
  });
  await recordMovement(tx, {
    productId: args.productId,
    movementType: args.movementType,
    quantity: args.delta,
    balanceAfter: updated.stockQty,
    reference: args.reference,
    reason: args.reason,
    userId: args.userId,
  });
  return updated;
}
