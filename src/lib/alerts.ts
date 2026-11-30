import "server-only";
import { prisma } from "./db";
import { todayDb } from "./format";
import { getSettings } from "./settings";

/** Ingredients at or below their reorder level (business rule: warn authorised users). */
export async function lowStockIngredients() {
  const rows = await prisma.$queryRaw<{ id: number; code: string; name: string; unit: string; current_qty: string; reorder_level: string }[]>`
    SELECT id, code, name, unit, current_qty, reorder_level FROM ingredients
    WHERE current_qty <= reorder_level ORDER BY (current_qty / NULLIF(reorder_level,0)) ASC`;
  return rows.map((r) => ({ id: r.id, code: r.code, name: r.name, unit: r.unit, currentQty: Number(r.current_qty), reorderLevel: Number(r.reorder_level) }));
}

/** Batches with stock remaining that have expired or expire within the near-expiry period (a system setting). */
export async function expiringBatches(days?: number) {
  const window = days ?? (await getSettings()).nearExpiryDays;
  const limit = todayDb();
  limit.setUTCDate(limit.getUTCDate() + window);
  return prisma.ingredientBatch.findMany({
    where: { quantityRemaining: { gt: 0 }, expiryDate: { not: null, lte: limit } },
    include: { ingredient: true },
    orderBy: { expiryDate: "asc" },
  });
}
