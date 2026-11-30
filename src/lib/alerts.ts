import "server-only";
import { prisma } from "./db";
import { todayDb } from "./format";

export const NEAR_EXPIRY_DAYS = 7;

/** Ingredients at or below their reorder level (business rule: warn authorised users). */
export async function lowStockIngredients() {
  const rows = await prisma.$queryRaw<{ id: number; code: string; name: string; unit: string; current_qty: string; reorder_level: string }[]>`
    SELECT id, code, name, unit, current_qty, reorder_level FROM ingredients
    WHERE is_active = 1 AND current_qty <= reorder_level ORDER BY (current_qty / NULLIF(reorder_level,0)) ASC`;
  return rows.map((r) => ({ id: r.id, code: r.code, name: r.name, unit: r.unit, currentQty: Number(r.current_qty), reorderLevel: Number(r.reorder_level) }));
}

/** Batches with stock remaining that have expired or expire within NEAR_EXPIRY_DAYS. */
export async function expiringBatches(days = NEAR_EXPIRY_DAYS) {
  const limit = todayDb();
  limit.setUTCDate(limit.getUTCDate() + days);
  return prisma.ingredientBatch.findMany({
    where: { quantityRemaining: { gt: 0 }, expiryDate: { not: null, lte: limit } },
    include: { ingredient: true },
    orderBy: { expiryDate: "asc" },
  });
}
