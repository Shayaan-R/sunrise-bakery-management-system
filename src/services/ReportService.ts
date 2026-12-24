// Module owner: Mohamed Shafie (25046932). Practice project, written with AI assistance.
import type { BatchStatus, OrderStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { addDays, dayRange, isoDate, localDay, parseDate, RuleError, today } from "@/lib/utils";
import { InventoryService } from "./InventoryService";
import { ProductionService } from "./ProductionService";

export type ReportFilter = { from: string; to: string; categoryId?: number; status?: string };

/** The nine reports and the filters each one uses. "status" holds the options of its status filter. */
export const REPORTS: Record<string, { label: string; dates: boolean; category: boolean; status?: { label: string; options: [string, string][] } }> = {
  daily: { label: "Daily Sales", dates: true, category: true },
  monthly: { label: "Monthly Sales", dates: true, category: true },
  best: { label: "Best Sellers", dates: true, category: true },
  pending: { label: "Pending Orders", dates: false, category: true, status: { label: "Order status", options: [["RECEIVED", "Received"], ["CONFIRMED", "Confirmed"], ["IN_PREPARATION", "In Preparation"], ["READY_FOR_COLLECTION", "Ready for Collection"]] } },
  stock: { label: "Stock Levels", dates: false, category: false, status: { label: "Stock status", options: [["LOW", "Low stock"], ["OK", "Above reorder level"]] } },
  expiry: { label: "Near Expiry", dates: false, category: false, status: { label: "Expiry status", options: [["EXPIRED", "Expired"], ["NEAR", "Near expiry"]] } },
  production: { label: "Production", dates: true, category: true, status: { label: "Batch status", options: [["PLANNED", "Planned"], ["IN_PROGRESS", "In Progress"], ["COMPLETED", "Completed"], ["CANCELLED", "Cancelled"]] } },
  wastage: { label: "Wastage", dates: true, category: true },
  deliveries: { label: "Supplier Deliveries", dates: true, category: false },
};

/** A CSV cell: text, a number, or empty. */
type Cell = string | number | null | undefined;
type CsvTable = { title?: string; header: string[]; rows: Cell[][] };

/**
 * One CSV cell. Text that a spreadsheet would run as a formula (starting with =, +, -, @) gets a leading
 * apostrophe, so a reason typed by a user can never execute when the file is opened.
 */
function csvCell(value: Cell) {
  if (value === null || value === undefined) return "";
  let text = typeof value === "number" ? String(Math.round(value * 1000) / 1000) : value;
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
const day = (d: Date | null | undefined) => (d ? isoDate(d) : "");
const time = (d: Date | null | undefined) => (d ? `${localDay(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : "");
const pence = (n: unknown) => Math.round(Number(n) * 100) / 100;

type SoldItem = { day: string; productId: number; code: string; name: string; category: string; quantity: number; amount: number; source: "COUNTER" | "ORDER" };

/** Read-only queries behind the manager dashboard and the reports screen. */
export class ReportService {
  /** Everything sold in a period: counter sale items plus the items of collected customer orders. */
  private static async soldItems(f: ReportFilter): Promise<SoldItem[]> {
    const range = dayRange(f.from, f.to);
    const product = f.categoryId ? { categoryId: f.categoryId } : {};
    const [saleItems, orderItems] = await Promise.all([
      prisma.saleItem.findMany({ where: { sale: { saleDate: range }, product }, include: { sale: true, product: { include: { category: true } } } }),
      prisma.orderItem.findMany({ where: { order: { status: "COLLECTED", collectedAt: range }, product }, include: { order: true, product: { include: { category: true } } } }),
    ]);
    const row = (i: (typeof saleItems)[number] | (typeof orderItems)[number], date: Date, source: SoldItem["source"]): SoldItem => ({
      day: localDay(date), productId: i.productId, code: i.product.code, name: i.product.name, category: i.product.category.name,
      quantity: i.quantity, amount: Number(i.unitPrice) * i.quantity, source,
    });
    return [...saleItems.map((i) => row(i, i.sale.saleDate, "COUNTER")), ...orderItems.map((i) => row(i, i.order.collectedAt!, "ORDER"))];
  }

  /** Daily or monthly sales totals. */
  static async sales(f: ReportFilter, period: "day" | "month") {
    const groups = new Map<string, { period: string; units: number; counter: number; orders: number; total: number }>();
    for (const item of await ReportService.soldItems(f)) {
      const key = period === "day" ? item.day : item.day.slice(0, 7);
      const g = groups.get(key) ?? { period: key, units: 0, counter: 0, orders: 0, total: 0 };
      g.units += item.quantity;
      if (item.source === "COUNTER") g.counter += item.amount;
      else g.orders += item.amount;
      g.total += item.amount;
      groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) => b.period.localeCompare(a.period));
  }

  static async bestSellers(f: ReportFilter) {
    const groups = new Map<number, { code: string; name: string; category: string; units: number; revenue: number }>();
    for (const item of await ReportService.soldItems(f)) {
      const g = groups.get(item.productId) ?? { code: item.code, name: item.name, category: item.category, units: 0, revenue: 0 };
      g.units += item.quantity;
      g.revenue += item.amount;
      groups.set(item.productId, g);
    }
    return [...groups.values()].sort((a, b) => b.units - a.units || b.revenue - a.revenue);
  }

  /** Orders that are not yet collected or cancelled, soonest collection first. */
  static async pendingOrders(f: ReportFilter) {
    const open: OrderStatus[] = ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION"];
    const status = open.includes(f.status as OrderStatus) ? [f.status as OrderStatus] : open;
    return prisma.customerOrder.findMany({
      where: { status: { in: status }, ...(f.categoryId ? { items: { some: { product: { categoryId: f.categoryId } } } } : {}) },
      include: { customer: true, items: { include: { product: true } } },
      orderBy: { collectionAt: "asc" },
    });
  }

  static async stockLevels(f: ReportFilter) {
    const ingredients = await prisma.ingredient.findMany({ include: { supplier: true }, orderBy: { name: "asc" } });
    return ingredients
      .map((i) => ({ ...i, low: Number(i.currentQty) <= Number(i.reorderLevel) }))
      .filter((i) => (f.status === "LOW" ? i.low : f.status === "OK" ? !i.low : true));
  }

  /** Ingredient batches that have expired or will expire within the warning period. */
  static async nearExpiry(f: ReportFilter) {
    const { nearExpiryDays, expired, nearExpiry } = await InventoryService.alerts();
    const rows = [...expired.map((b) => ({ ...b, state: "EXPIRED" as const })), ...nearExpiry.map((b) => ({ ...b, state: "NEAR" as const }))];
    return { nearExpiryDays, rows: rows.filter((r) => (f.status === "EXPIRED" || f.status === "NEAR" ? r.state === f.status : true)) };
  }

  /** Production batches in a period: planned output against actual output and waste. */
  static async production(f: ReportFilter) {
    const statuses: BatchStatus[] = ["PLANNED", "IN_PROGRESS", "COMPLETED", "CANCELLED"];
    return prisma.productionBatch.findMany({
      where: {
        productionDate: { gte: parseDate(f.from), lte: parseDate(f.to) },
        ...(statuses.includes(f.status as BatchStatus) ? { status: f.status as BatchStatus } : {}),
        ...(f.categoryId ? { product: { categoryId: f.categoryId } } : {}),
      },
      include: { product: { include: { category: true } }, staff: true },
      orderBy: [{ productionDate: "desc" }, { id: "desc" }],
    });
  }

  /** Waste per product from completed batches, finished products written off, and ingredient stock written off. */
  static async wastage(f: ReportFilter) {
    const batches = await ReportService.production({ ...f, status: "COMPLETED" });
    const groups = new Map<number, { code: string; name: string; category: string; batches: number; planned: number; actual: number; waste: number }>();
    for (const b of batches) {
      const g = groups.get(b.productId) ?? { code: b.product.code, name: b.product.name, category: b.product.category.name, batches: 0, planned: 0, actual: 0, waste: 0 };
      g.batches += 1;
      g.planned += b.plannedQty;
      g.actual += b.actualQty ?? 0;
      g.waste += b.wasteQty;
      groups.set(b.productId, g);
    }
    const ingredientWaste = await prisma.stockMovement.findMany({
      where: { type: "WASTE", ingredientId: { not: null }, createdAt: dayRange(f.from, f.to) },
      include: { ingredient: true, user: true },
      orderBy: { createdAt: "desc" },
    });
    const productWriteOffs = await prisma.stockMovement.findMany({
      where: { type: "WASTE", productId: { not: null }, createdAt: dayRange(f.from, f.to), ...(f.categoryId ? { product: { categoryId: f.categoryId } } : {}) },
      include: { product: { include: { category: true } }, user: true },
      orderBy: { createdAt: "desc" },
    });
    return { products: [...groups.values()].sort((a, b) => b.waste - a.waste), productWriteOffs, ingredientWaste };
  }

  static async deliveries(f: ReportFilter) {
    const supplierId = Number(f.status) || undefined;
    return prisma.ingredientDelivery.findMany({
      where: { deliveryDate: { gte: parseDate(f.from), lte: parseDate(f.to) }, ...(supplierId ? { supplierId } : {}) },
      include: { supplier: true, receivedBy: true, batches: { include: { ingredient: true } } },
      orderBy: [{ deliveryDate: "desc" }, { id: "desc" }],
    });
  }

  /** The filter for a report from the address (?tab, from, to, category, status), with the usual date range. */
  static filter(tab: string, sp: Record<string, string | undefined>): ReportFilter {
    const valid = (text: string | undefined, fallback: string) => (text && /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : fallback);
    const to = valid(sp.to, isoDate(today()));
    const from = valid(sp.from, isoDate(addDays(today(), tab === "monthly" ? -180 : -29)));
    return { from: from <= to ? from : to, to, categoryId: Number(sp.category) || undefined, status: sp.status || undefined };
  }

  /** A report as a CSV file (the same rows as the screen, in its usual order), for opening in a spreadsheet. */
  static async csv(tab: string, f: ReportFilter): Promise<{ filename: string; text: string }> {
    let tables: CsvTable[];
    if (tab === "daily" || tab === "monthly") {
      const rows = await ReportService.sales(f, tab === "daily" ? "day" : "month");
      tables = [{ header: [tab === "daily" ? "Date" : "Month", "Units sold", "Counter sales", "Collected orders", "Total sales"], rows: rows.map((r) => [r.period, r.units, pence(r.counter), pence(r.orders), pence(r.total)]) }];
    } else if (tab === "best") {
      const rows = await ReportService.bestSellers(f);
      tables = [{ header: ["Rank", "Code", "Product", "Category", "Units sold", "Sales value"], rows: rows.map((r, i) => [i + 1, r.code, r.name, r.category, r.units, pence(r.revenue)]) }];
    } else if (tab === "pending") {
      const rows = await ReportService.pendingOrders(f);
      tables = [{ header: ["Reference", "Customer", "Phone", "Collection", "Items", "Type", "Total cost", "Status"], rows: rows.map((o) => [o.reference, o.customer.name, o.customer.phone, time(o.collectionAt), o.items.map((i) => `${i.quantity} x ${i.product.name}`).join("; "), o.isSpecial ? "Special" : "Standard", pence(o.totalCost), o.status]) }];
    } else if (tab === "stock") {
      const rows = await ReportService.stockLevels(f);
      tables = [{ header: ["Code", "Ingredient", "Current quantity", "Reorder level", "Unit", "Supplier", "Stock status"], rows: rows.map((i) => [i.code, i.name, Number(i.currentQty), Number(i.reorderLevel), i.unit, i.supplier?.name, i.low ? "Low stock" : "In stock"]) }];
    } else if (tab === "expiry") {
      const { rows } = await ReportService.nearExpiry(f);
      tables = [{ header: ["Ingredient", "Batch number", "Remaining", "Unit", "Expiry date", "Expiry status"], rows: rows.map((b) => [b.ingredient.name, b.batchNumber, Number(b.quantityRemaining), b.ingredient.unit, day(b.expiryDate), b.state === "EXPIRED" ? "Expired" : "Near expiry"]) }];
    } else if (tab === "production") {
      const rows = await ReportService.production(f);
      tables = [{ header: ["Batch", "Production date", "Product", "Category", "Planned", "Actual", "Difference", "Waste", "Staff", "Status"], rows: rows.map((b) => [b.reference, day(b.productionDate), b.product.name, b.product.category.name, b.plannedQty, b.actualQty, b.actualQty === null ? null : b.actualQty - b.plannedQty, b.status === "COMPLETED" ? b.wasteQty : null, b.staff.fullName, b.status]) }];
    } else if (tab === "wastage") {
      const w = await ReportService.wastage(f);
      tables = [
        { title: "Product waste recorded in completed batches", header: ["Code", "Product", "Category", "Batches", "Planned", "Actual", "Wasted", "Waste rate %"], rows: w.products.map((p) => [p.code, p.name, p.category, p.batches, p.planned, p.actual, p.waste, p.actual + p.waste > 0 ? Math.round((p.waste / (p.actual + p.waste)) * 1000) / 10 : null]) },
        { title: "Finished products written off", header: ["Date and time", "Code", "Product", "Quantity", "Reason", "Recorded by"], rows: w.productWriteOffs.map((m) => [time(m.createdAt), m.product?.code, m.product?.name, Math.abs(Number(m.quantity)), m.reason, m.user.fullName]) },
        { title: "Ingredient stock written off as waste", header: ["Date and time", "Ingredient", "Quantity", "Unit", "Reason", "Recorded by"], rows: w.ingredientWaste.map((m) => [time(m.createdAt), m.ingredient?.name, Math.abs(Number(m.quantity)), m.ingredient?.unit, m.reason, m.user.fullName]) },
      ];
    } else if (tab === "deliveries") {
      const rows = await ReportService.deliveries(f);
      tables = [{ header: ["Reference", "Delivery date", "Supplier", "Ingredients received", "Received by"], rows: rows.map((d) => [d.reference, day(d.deliveryDate), d.supplier.name, d.batches.map((b) => `${b.ingredient.name} ${Number(b.quantityReceived)} ${b.ingredient.unit}`).join("; "), d.receivedBy.fullName]) }];
    } else {
      throw new RuleError("Unknown report.");
    }
    const report = REPORTS[tab];
    const lines: Cell[][] = [[`Sunrise Bakery: ${report.label} report`], [report.dates ? `${f.from} to ${f.to}` : `Position on ${isoDate(today())}`]];
    for (const t of tables) {
      lines.push([]);
      if (t.title) lines.push([t.title]);
      lines.push(t.header, ...t.rows);
    }
    return { filename: `${tab}-report-${isoDate(today())}.csv`, text: lines.map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n" };
  }

  /** Figures and short lists for the manager dashboard. */
  static async dashboard() {
    const day = isoDate(today());
    const week = { from: isoDate(addDays(today(), -6)), to: day };
    const lastWeekDay = isoDate(addDays(today(), -7));
    const [daily, sameDayLastWeek, best, alerts, batchesToday, collections, toConfirm, wasteBatches] = await Promise.all([
      ReportService.sales(week, "day"),
      ReportService.sales({ from: lastWeekDay, to: lastWeekDay }, "day"),
      ReportService.bestSellers(week),
      InventoryService.alerts(),
      prisma.productionBatch.findMany({ where: { productionDate: today(), status: { not: "CANCELLED" } }, include: { product: true, staff: true }, orderBy: { id: "asc" } }),
      prisma.customerOrder.findMany({
        where: { collectionAt: dayRange(day, day), status: { not: "CANCELLED" } },
        include: { customer: true, items: true },
        orderBy: { collectionAt: "asc" },
      }),
      prisma.customerOrder.count({ where: { status: "RECEIVED" } }),
      prisma.productionBatch.findMany({ where: { status: "COMPLETED", productionDate: { gte: parseDate(week.from), lte: parseDate(week.to) } }, select: { plannedQty: true, wasteQty: true } }),
    ]);
    // Planned batches for today that could not start now because an ingredient is short.
    const shortIds: number[] = [];
    for (const b of batchesToday.filter((b) => b.status === "PLANNED")) {
      if ((await ProductionService.estimate(prisma, b.recipeId, b.plannedQty)).some((r) => r.shortfall > 0)) shortIds.push(b.id);
    }
    // One entry per day of the last 7, including days with no sales.
    const byDay = new Map(daily.map((d) => [d.period, d]));
    const last7 = Array.from({ length: 7 }, (_, i) => {
      const date = isoDate(addDays(today(), i - 6));
      return { date, total: byDay.get(date)?.total ?? 0, units: byDay.get(date)?.units ?? 0 };
    });
    const top = best.slice(0, 5);
    const photos = await prisma.product.findMany({ where: { code: { in: top.map((p) => p.code) } }, select: { id: true, code: true, imageUpdatedAt: true } });
    return {
      salesToday: last7[6].total,
      unitsToday: last7[6].units,
      salesSameDayLastWeek: sameDayLastWeek[0]?.total ?? 0,
      last7,
      bestSellers: top.map((p) => ({ ...p, product: photos.find((x) => x.code === p.code) })),
      alerts,
      batchesToday,
      shortIds,
      collections,
      toConfirm,
      wasteWeek: { waste: wasteBatches.reduce((n, b) => n + b.wasteQty, 0), planned: wasteBatches.reduce((n, b) => n + b.plannedQty, 0) },
    };
  }
}
