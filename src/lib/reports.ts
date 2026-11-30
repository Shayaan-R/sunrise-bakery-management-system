import "server-only";
import type { OrderStatus, ProductionStatus } from "@prisma/client";
import { prisma } from "./db";
import { isoDate, toNum, dbDate } from "./format";

export type Range = { from: Date; to: Date };

/** Parses ?from=&to= into an inclusive local-date range (default: last `days` days). */
export function parseRange(sp: { from?: string; to?: string }, days = 30): Range & { fromStr: string; toStr: string } {
  const toStr = sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) ? sp.to : isoDate();
  const d = new Date(toStr + "T00:00:00");
  d.setDate(d.getDate() - (days - 1));
  const fromStr = sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : isoDate(d);
  return { from: new Date(fromStr + "T00:00:00"), to: new Date(toStr + "T23:59:59.999"), fromStr, toStr };
}

async function saleLines(r: Range, categoryId?: number) {
  return prisma.saleItem.findMany({
    where: { sale: { saleDate: { gte: r.from, lte: r.to } }, ...(categoryId ? { product: { categoryId } } : {}) },
    select: { quantity: true, unitPrice: true, saleId: true, sale: { select: { saleDate: true } }, product: { select: { id: true, code: true, name: true, category: { select: { name: true } } } } },
  });
}

/** Revenue, units and number of sales per day (local dates), including days with no sales. */
export async function salesByDay(r: Range, categoryId?: number) {
  const lines = await saleLines(r, categoryId);
  const map = new Map<string, { revenue: number; units: number; sales: Set<number> }>();
  for (let d = new Date(r.from); d <= r.to; d.setDate(d.getDate() + 1)) map.set(isoDate(d), { revenue: 0, units: 0, sales: new Set() });
  for (const l of lines) {
    const k = isoDate(l.sale.saleDate);
    const e = map.get(k);
    if (!e) continue;
    e.revenue += toNum(l.unitPrice) * l.quantity;
    e.units += l.quantity;
    e.sales.add(l.saleId);
  }
  return [...map].map(([date, e]) => ({ date, revenue: Math.round(e.revenue * 100) / 100, units: e.units, sales: e.sales.size }));
}

export async function salesByMonth(r: Range, categoryId?: number) {
  const days = await salesByDay(r, categoryId);
  const map = new Map<string, { revenue: number; units: number; sales: number }>();
  for (const d of days) {
    const k = d.date.slice(0, 7);
    const e = map.get(k) ?? { revenue: 0, units: 0, sales: 0 };
    e.revenue += d.revenue; e.units += d.units; e.sales += d.sales;
    map.set(k, e);
  }
  return [...map].map(([month, e]) => ({ month, ...e, revenue: Math.round(e.revenue * 100) / 100 }));
}

export async function bestSellers(r: Range, categoryId?: number, limit = 10) {
  const lines = await saleLines(r, categoryId);
  const map = new Map<number, { code: string; name: string; category: string; units: number; revenue: number }>();
  for (const l of lines) {
    const e = map.get(l.product.id) ?? { code: l.product.code, name: l.product.name, category: l.product.category.name, units: 0, revenue: 0 };
    e.units += l.quantity;
    e.revenue += toNum(l.unitPrice) * l.quantity;
    map.set(l.product.id, e);
  }
  return [...map.values()].sort((a, b) => b.units - a.units).slice(0, limit).map((e) => ({ ...e, revenue: Math.round(e.revenue * 100) / 100 }));
}

export async function ordersReport(r: Range, status?: OrderStatus | "PENDING") {
  return prisma.customerOrder.findMany({
    where: {
      collectionAt: { gte: r.from, lte: r.to },
      ...(status === "PENDING" ? { status: { in: ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION"] } } : status ? { status } : {}),
    },
    include: { customer: true },
    orderBy: { collectionAt: "asc" },
  });
}

export async function productionReport(r: Range, categoryId?: number, status?: ProductionStatus) {
  const batches = await prisma.productionBatch.findMany({
    where: { productionDate: { gte: dbDate(isoDate(r.from)), lte: dbDate(isoDate(r.to)) }, ...(categoryId ? { product: { categoryId } } : {}), ...(status ? { status } : {}) },
    include: { product: { include: { category: true } } },
    orderBy: { productionDate: "desc" },
  });
  const byProduct = new Map<number, { code: string; name: string; category: string; batches: number; planned: number; actual: number; waste: number }>();
  for (const b of batches) {
    if (b.status !== "COMPLETED") continue;
    const e = byProduct.get(b.productId) ?? { code: b.product.code, name: b.product.name, category: b.product.category.name, batches: 0, planned: 0, actual: 0, waste: 0 };
    e.batches++; e.planned += b.plannedQty; e.actual += b.actualQty ?? 0; e.waste += b.wasteQty;
    byProduct.set(b.productId, e);
  }
  return { batches, summary: [...byProduct.values()].sort((a, b) => b.waste / Math.max(1, b.actual) - a.waste / Math.max(1, a.actual)) };
}

export async function wastageReport(r: Range, categoryId?: number) {
  const [production, productWaste, ingredientWaste] = await Promise.all([
    productionReport(r, categoryId, "COMPLETED"),
    prisma.stockMovement.findMany({
      where: { movementType: "WASTE", itemType: "PRODUCT", createdAt: { gte: r.from, lte: r.to }, ...(categoryId ? { product: { categoryId } } : {}) },
      include: { product: true, user: true }, orderBy: { createdAt: "desc" },
    }),
    prisma.stockMovement.findMany({
      where: { movementType: { in: ["WASTE", "ADJUSTMENT"] }, itemType: "INGREDIENT", quantity: { lt: 0 }, createdAt: { gte: r.from, lte: r.to } },
      include: { ingredient: true, user: true }, orderBy: { createdAt: "desc" },
    }),
  ]);
  return { production: production.summary, productWaste, ingredientWaste };
}

export async function deliveriesReport(r: Range, supplierId?: number) {
  return prisma.ingredientDelivery.findMany({
    where: { deliveryDate: { gte: dbDate(isoDate(r.from)), lte: dbDate(isoDate(r.to)) }, ...(supplierId ? { supplierId } : {}) },
    include: { supplier: true, receivedBy: true, batches: { include: { ingredient: true } } },
    orderBy: { deliveryDate: "desc" },
  });
}
