// Module owner: Ahmed Razan Ali Naseer (25046914). Practice project, written with AI assistance.
// Automated tests of the case-study business rules. They call the service classes directly and then
// check the database, so each rule is proven on the server, not just in the user interface.
// TC-01 to TC-06 are the six scenarios named in the report template.

import { afterAll, beforeAll, describe, expect, test } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { can, type Actor } from "@/lib/auth";
import { addDays, isoDate, parseDate, today } from "@/lib/utils";
import { AdminService } from "@/services/AdminService";
import { ProductService } from "@/services/ProductService";
import { InventoryService } from "@/services/InventoryService";
import { ProductionService } from "@/services/ProductionService";
import { OrderService } from "@/services/OrderService";
import { SalesService } from "@/services/SalesService";
import { ReportService } from "@/services/ReportService";

let admin: Actor, manager: Actor, baker: Actor, sales: Actor, inventory: Actor, customer: Actor;
let categoryId: number, supplierId: number;
const day = (offset: number) => isoDate(addDays(today(), offset));
const future = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 16);
let n = 0;

async function ingredient(reorderLevel = 0) {
  const code = `T-ING-${++n}`;
  await InventoryService.saveIngredient(manager, { code, name: `Test ingredient ${n}`, unit: "kg", reorderLevel, supplierId });
  return (await prisma.ingredient.findUniqueOrThrow({ where: { code } })).id;
}
const deliver = (ingredientId: number, quantity: number, expiryDate = day(60), deliveryDate = day(0)) =>
  InventoryService.receiveDelivery(inventory, { supplierId, deliveryDate, lines: [{ ingredientId, batchNumber: `TB-${++n}`, quantity, expiryDate }] });
async function product(sellingPrice = 10, stock = 0) {
  const code = `T-PR-${++n}`;
  await ProductService.saveProduct(manager, { code, name: `Test product ${n}`, categoryId, description: "Created by the automated tests", sellingPrice });
  const id = (await prisma.product.findUniqueOrThrow({ where: { code } })).id;
  if (stock) await prisma.$transaction((tx) => ProductService.changeStock(tx, manager, { productId: id, delta: stock, type: "PRODUCTION_OUTPUT", reference: "TEST" }));
  return id;
}
const stockOf = async (id: number) => (await prisma.product.findUniqueOrThrow({ where: { id } })).stockQty;
const qtyOf = async (id: number) => Number((await prisma.ingredient.findUniqueOrThrow({ where: { id } })).currentQty);
const order = (actor: Actor, productId: number, quantity: number, extra: object = {}) =>
  OrderService.createOrder(actor, { customerName: "Test Customer", customerPhone: "7000001", collectionAt: future(2), lines: [{ productId, quantity }], ...extra });

beforeAll(async () => {
  const user = async (username: string): Promise<Actor> => {
    const u = await prisma.user.findUniqueOrThrow({ where: { username } });
    return { id: u.id, role: u.role, name: u.fullName };
  };
  [admin, manager, baker, sales, inventory, customer] = await Promise.all(["admin", "manager", "baker", "sales", "inventory", "customer"].map(user));
  categoryId = (await prisma.productCategory.findFirstOrThrow()).id;
  supplierId = (await prisma.supplier.findFirstOrThrow()).id;
});
afterAll(() => prisma.$disconnect());

describe("Scenarios required by the report template", () => {
  test("TC-01 Insufficient ingredient stock during production: system warns and prevents finalisation", async () => {
    const ing = await ingredient();
    const prod = await product();
    await ProductionService.saveRecipe(manager, { productId: prod, name: "Test recipe", standardYield: 10, lines: [{ ingredientId: ing, quantity: 5 }] });
    await deliver(ing, 2);
    const plan = await ProductionService.planBatch(manager, { productId: prod, plannedQty: 10, productionDate: day(0), staffId: baker.id });
    expect(plan.warning).toMatch(/Insufficient stock: Test ingredient \d+ needs 5 kg, only 2 kg available/);
    const batch = await prisma.productionBatch.findUniqueOrThrow({ where: { reference: plan.reference } });
    await expect(ProductionService.startBatch(baker, batch.id)).rejects.toThrow(/Cannot start this batch/);

    await deliver(ing, 3); // now exactly 5 kg, enough to start
    await ProductionService.startBatch(baker, batch.id);
    await expect(ProductionService.completeBatch(baker, { batchId: batch.id, actualQty: 10, wasteQty: 0, usage: [{ ingredientId: ing, quantity: 6 }] }))
      .rejects.toThrow(/Cannot finalise this batch: Test ingredient \d+ needs 6 kg, only 5 kg available/);
    expect((await prisma.productionBatch.findUniqueOrThrow({ where: { id: batch.id } })).status).toBe("IN_PROGRESS");
    expect(await qtyOf(ing)).toBe(5);
    expect(await stockOf(prod)).toBe(0);
  });

  test("TC-02 Ingredient reaches reorder level: low-stock warning is displayed", async () => {
    const ing = await ingredient(10);
    await deliver(ing, 12);
    const isLow = async () => (await InventoryService.alerts()).lowStock.some((i) => i.id === ing);
    expect(await isLow()).toBe(false);
    await InventoryService.adjustStock(inventory, { ingredientId: ing, direction: "DECREASE", quantity: 2, reason: "Test: bring stock to reorder level" });
    expect(await qtyOf(ing)).toBe(10);
    expect(await isLow()).toBe(true); // reaches the reorder level
    await InventoryService.adjustStock(inventory, { ingredientId: ing, direction: "DECREASE", quantity: 1, reason: "Test: below reorder level" });
    expect(await isLow()).toBe(true); // falls below it
  });

  test("TC-03 Ready for Collection before preparation is confirmed: status change is prevented", async () => {
    const prod = await product(20, 5);
    const o = await order(sales, prod, 2);
    await OrderService.changeStatus(sales, o.id, "CONFIRMED");
    await OrderService.changeStatus(sales, o.id, "IN_PREPARATION");
    await expect(OrderService.changeStatus(sales, o.id, "READY_FOR_COLLECTION")).rejects.toThrow(/Cannot mark Ready for Collection: 1 item\(s\) not confirmed as prepared/);
    expect((await prisma.customerOrder.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("IN_PREPARATION");

    const item = await prisma.orderItem.findFirstOrThrow({ where: { orderId: o.id } });
    await OrderService.setPrepared(baker, item.id, true);
    await OrderService.changeStatus(sales, o.id, "READY_FOR_COLLECTION");
    expect((await prisma.customerOrder.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("READY_FOR_COLLECTION");
    expect(await stockOf(prod)).toBe(3); // the prepared products are set aside
  });

  test("TC-04 Unauthorised user attempts a stock adjustment: access is denied", async () => {
    const ing = await ingredient();
    await deliver(ing, 8);
    const audits = await prisma.auditLog.count({ where: { action: "STOCK_ADJUSTED" } });
    for (const actor of [sales, baker, customer]) {
      await expect(InventoryService.adjustStock(actor, { ingredientId: ing, direction: "DECREASE", quantity: 1, reason: "Should be refused" })).rejects.toThrow(/Access denied/);
    }
    expect(await qtyOf(ing)).toBe(8);
    expect(await prisma.auditLog.count({ where: { action: "STOCK_ADJUSTED" } })).toBe(audits);
  });

  test("TC-05 Record counter sale: sale is saved and stock is updated", async () => {
    const prod = await product(12.5, 10);
    const sale = await SalesService.recordSale(sales, { paymentMethod: "CARD", lines: [{ productId: prod, quantity: 4 }] });
    expect(Number(sale.total)).toBe(50); // 4 x current price 12.50
    expect(sale.staffId).toBe(sales.id);
    expect(sale.paymentMethod).toBe("CARD");
    expect(Date.now() - sale.saleDate.getTime()).toBeLessThan(60000);
    expect(await stockOf(prod)).toBe(6);
    const move = await prisma.stockMovement.findFirstOrThrow({ where: { productId: prod, type: "SALE" } });
    expect([Number(move.quantity), Number(move.balanceAfter), move.reference]).toEqual([-4, 6, sale.reference]);
  });

  test("TC-06 Expired and near-expiry ingredient batches: warning is displayed and expired stock is not used", async () => {
    const ing = await ingredient();
    await deliver(ing, 5, day(-1), day(-10)); // expired yesterday
    await deliver(ing, 3, day(2)); // expires in 2 days: near expiry (warning period is 3 days)
    await deliver(ing, 4, day(30)); // in date
    const alerts = await InventoryService.alerts();
    expect(alerts.expired.filter((b) => b.ingredientId === ing).map((b) => Number(b.quantityRemaining))).toEqual([5]);
    expect(alerts.nearExpiry.filter((b) => b.ingredientId === ing).map((b) => Number(b.quantityRemaining))).toEqual([3]);
    expect(InventoryService.expiryState(addDays(today(), -1), 3)).toBe("EXPIRED");
    expect(InventoryService.expiryState(addDays(today(), 3), 3)).toBe("NEAR");
    expect(InventoryService.expiryState(addDays(today(), 4), 3)).toBe("OK");
    expect(await InventoryService.usable(prisma, ing)).toBe(7); // the expired 5 kg does not count
    await prisma.$transaction((tx) => InventoryService.consume(tx, baker, { ingredientId: ing, quantity: 6, type: "PRODUCTION_USE", reference: "TEST" }));
    const left = (await prisma.ingredientBatch.findMany({ where: { ingredientId: ing }, orderBy: { expiryDate: "asc" } })).map((b) => Number(b.quantityRemaining));
    expect(left).toEqual([5, 0, 1]); // earliest expiry used first, expired batch untouched
  });
});

describe("Product catalogue", () => {
  test("TC-07 Negative or zero selling price is rejected", async () => {
    for (const sellingPrice of [-5, 0]) {
      await expect(ProductService.saveProduct(manager, { code: "T-NEG", name: "Bad price", categoryId, description: "x", sellingPrice })).rejects.toThrow(/Selling price must be greater than zero/);
    }
    expect(await prisma.product.count({ where: { code: "T-NEG" } })).toBe(0);
  });

  test("TC-08 Duplicate product code is rejected", async () => {
    await expect(ProductService.saveProduct(manager, { code: "BR-001", name: "Copy", categoryId, description: "x", sellingPrice: 5 })).rejects.toThrow(/BR-001 is already used/);
    await expect(prisma.product.create({ data: { code: "BR-001", name: "Copy", categoryId, description: "x", sellingPrice: 5 } })).rejects.toThrow(); // unique constraint in the database
  });

  test("TC-09 Price change is restricted to authorised users and recorded in the audit log", async () => {
    const id = await product(10);
    const p = await prisma.product.findUniqueOrThrow({ where: { id } });
    const input = { id, code: p.code, name: p.name, categoryId, description: p.description };
    await expect(ProductService.saveProduct(sales, { ...input, sellingPrice: 1 })).rejects.toThrow(/Access denied/);
    await ProductService.saveProduct(manager, { ...input, sellingPrice: 12 });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "PRICE_CHANGED", entityId: id } });
    expect(log.userId).toBe(manager.id);
    expect(log.details).toContain("MVR 10.00 to MVR 12.00");
    expect(log.createdAt).toBeInstanceOf(Date);
  });

  test("TC-10 A deactivated product cannot be sold, ordered or planned", async () => {
    const id = await product(10, 5);
    await ProductService.setActive(manager, id, false);
    await expect(SalesService.recordSale(sales, { paymentMethod: "CASH", lines: [{ productId: id, quantity: 1 }] })).rejects.toThrow(/not available for sale/);
    await expect(order(sales, id, 1)).rejects.toThrow(/no longer available/);
    await expect(ProductionService.planBatch(manager, { productId: id, plannedQty: 5, productionDate: day(0), staffId: baker.id })).rejects.toThrow(/active product/);
    expect(ProductService.availability({ isActive: false, stockQty: 5 })).toBe("Inactive");
  });
});

describe("Ingredients, suppliers and stock", () => {
  test("TC-11 Receiving a delivery creates a batch, increases stock and records a movement", async () => {
    const ing = await ingredient();
    const reference = await deliver(ing, 25.5, day(90));
    expect(await qtyOf(ing)).toBe(25.5);
    const batch = await prisma.ingredientBatch.findFirstOrThrow({ where: { ingredientId: ing }, include: { delivery: true } });
    expect([Number(batch.quantityReceived), Number(batch.quantityRemaining), isoDate(batch.expiryDate!), batch.delivery!.reference]).toEqual([25.5, 25.5, day(90), reference]);
    const move = await prisma.stockMovement.findFirstOrThrow({ where: { ingredientId: ing } });
    expect([move.type, Number(move.quantity), Number(move.balanceAfter), move.userId]).toEqual(["DELIVERY", 25.5, 25.5, inventory.id]);
  });

  test("TC-12 Invalid deliveries are rejected: zero quantity, impossible dates, duplicate batch number", async () => {
    const ing = await ingredient();
    const line = { ingredientId: ing, batchNumber: "TB-DUP", quantity: 5, expiryDate: day(30) };
    const send = (deliveryDate: string, l: object) => InventoryService.receiveDelivery(inventory, { supplierId, deliveryDate, lines: [l] });
    await expect(send(day(0), { ...line, quantity: 0 })).rejects.toThrow(/greater than zero/);
    await expect(send(day(0), { ...line, quantity: -3 })).rejects.toThrow(/greater than zero/);
    await expect(send(day(1), line)).rejects.toThrow(/cannot be in the future/);
    await expect(send(day(0), { ...line, expiryDate: day(-2) })).rejects.toThrow(/expiry date must be after the delivery date/);
    await expect(InventoryService.receiveDelivery(inventory, { supplierId, deliveryDate: day(0), lines: [] })).rejects.toThrow(/at least one ingredient/);
    await send(day(0), line);
    await expect(send(day(0), line)).rejects.toThrow(/already exists/);
    expect(await qtyOf(ing)).toBe(5);
  });

  test("TC-13 An authorised stock adjustment is recorded with user, time and reason, and cannot remove more than is in stock", async () => {
    const ing = await ingredient();
    await deliver(ing, 10);
    await InventoryService.adjustStock(inventory, { ingredientId: ing, direction: "WASTE", quantity: 2.5, reason: "Bag split in storage" });
    expect(await qtyOf(ing)).toBe(7.5);
    const move = await prisma.stockMovement.findFirstOrThrow({ where: { ingredientId: ing, type: "WASTE" } });
    expect([Number(move.quantity), Number(move.balanceAfter), move.reason, move.userId]).toEqual([-2.5, 7.5, "Bag split in storage", inventory.id]);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "STOCK_ADJUSTED", entityId: ing } });
    expect(log.userId).toBe(inventory.id);
    expect(log.details).toContain("Bag split in storage");
    await expect(InventoryService.adjustStock(inventory, { ingredientId: ing, direction: "DECREASE", quantity: 99, reason: "Too much to remove" })).rejects.toThrow(/Not enough/);
    await expect(InventoryService.adjustStock(inventory, { ingredientId: ing, direction: "DECREASE", quantity: 1, reason: "" })).rejects.toThrow(/reason/);
    expect(await qtyOf(ing)).toBe(7.5);
  });
});

describe("Production", () => {
  let ingA: number, ingB: number, prod: number, batchId: number;

  test("TC-14 A recipe estimates the ingredients for a planned batch", async () => {
    ingA = await ingredient();
    ingB = await ingredient();
    prod = await product();
    await deliver(ingA, 20);
    await deliver(ingB, 1);
    await ProductionService.saveRecipe(manager, { productId: prod, name: "Two-ingredient recipe", standardYield: 20, lines: [{ ingredientId: ingA, quantity: 10 }, { ingredientId: ingB, quantity: 0.4 }] });
    const recipe = await prisma.recipe.findFirstOrThrow({ where: { productId: prod, isActive: true } });
    const estimate = await ProductionService.estimate(prisma, recipe.id, 30); // 1.5 times the standard yield
    expect(estimate.map((r) => [r.required, r.available, r.shortfall])).toEqual([[15, 20, 0], [0.6, 1, 0]]);
    const short = await ProductionService.estimate(prisma, recipe.id, 60);
    expect(short.map((r) => r.shortfall)).toEqual([10, 0.2]);
  });

  test("TC-15 A failed finalisation leaves no partial update", async () => {
    const plan = await ProductionService.planBatch(manager, { productId: prod, plannedQty: 30, productionDate: day(0), staffId: baker.id });
    batchId = (await prisma.productionBatch.findUniqueOrThrow({ where: { reference: plan.reference } })).id;
    await ProductionService.startBatch(baker, batchId);
    // The first ingredient is available but the second is not, so nothing at all may be saved.
    await expect(ProductionService.completeBatch(baker, { batchId, actualQty: 30, wasteQty: 0, usage: [{ ingredientId: ingA, quantity: 15 }, { ingredientId: ingB, quantity: 1.5 }] })).rejects.toThrow(/Cannot finalise/);
    expect([await qtyOf(ingA), await qtyOf(ingB), await stockOf(prod)]).toEqual([20, 1, 0]);
    expect(await prisma.productionIngredientUsage.count({ where: { batchId } })).toBe(0);
    expect(await prisma.stockMovement.count({ where: { reference: plan.reference } })).toBe(0);
  });

  test("TC-16 Finalising a batch records output, waste and usage, and updates ingredient and product stock", async () => {
    await expect(ProductionService.completeBatch(baker, { batchId, actualQty: -1, wasteQty: 0, usage: [{ ingredientId: ingA, quantity: 15 }, { ingredientId: ingB, quantity: 0.6 }] })).rejects.toThrow(/cannot be negative/);
    await ProductionService.completeBatch(baker, { batchId, actualQty: 27, wasteQty: 3, usage: [{ ingredientId: ingA, quantity: 15.5 }, { ingredientId: ingB, quantity: 0.6 }] });
    const batch = await prisma.productionBatch.findUniqueOrThrow({ where: { id: batchId }, include: { usage: true } });
    expect([batch.status, batch.plannedQty, batch.actualQty, batch.wasteQty, batch.staffId]).toEqual(["COMPLETED", 30, 27, 3, baker.id]);
    expect(batch.usage.map((u) => Number(u.quantity)).sort()).toEqual([0.6, 15.5]);
    expect([await qtyOf(ingA), await qtyOf(ingB), await stockOf(prod)]).toEqual([4.5, 0.4, 27]);
    const report = await ReportService.wastage({ from: day(0), to: day(0) });
    expect(report.products.find((p) => p.name.startsWith("Test product") && p.waste === 3)).toMatchObject({ planned: 30, actual: 27, waste: 3 });
    await expect(ProductionService.completeBatch(baker, { batchId, actualQty: 1, wasteQty: 0, usage: [] })).rejects.toThrow(/Start the batch/); // cannot be finalised twice
  });

  test("TC-17 Production staff cannot plan batches or change recipes; impossible plan values are rejected", async () => {
    await expect(ProductionService.planBatch(baker, { productId: prod, plannedQty: 5, productionDate: day(0), staffId: baker.id })).rejects.toThrow(/Access denied/);
    await expect(ProductionService.saveRecipe(baker, { productId: prod, name: "x", standardYield: 1, lines: [] })).rejects.toThrow(/Access denied/);
    await expect(ProductionService.planBatch(manager, { productId: prod, plannedQty: 0, productionDate: day(0), staffId: baker.id })).rejects.toThrow(/at least 1/);
    await expect(ProductionService.planBatch(manager, { productId: prod, plannedQty: 5, productionDate: day(-1), staffId: baker.id })).rejects.toThrow(/cannot be in the past/);
  });
});

describe("Customer orders", () => {
  test("TC-18 An order gets a unique reference and a total calculated from current prices", async () => {
    const a = await product(15.5, 20);
    const b = await product(40, 20);
    const input = { customerName: "Test Customer", customerPhone: "7000002", collectionAt: future(3), lines: [{ productId: a, quantity: 4 }, { productId: b, quantity: 1 }], totalCost: 1 };
    const first = await OrderService.createOrder(sales, input);
    const second = await OrderService.createOrder(sales, input);
    expect(first.reference).toMatch(/^ORD-\d{8}-\d{4}$/);
    expect(second.reference).not.toBe(first.reference);
    expect(Number(first.totalCost)).toBe(102); // 4 x 15.50 + 1 x 40.00; the total sent by the browser is ignored
    expect(first.status).toBe("RECEIVED");
    expect(first.collectionAt.getTime()).toBeGreaterThan(Date.now());
  });

  test("TC-19 Incomplete or impossible orders are rejected", async () => {
    const p = await product(10, 5);
    const base = { customerName: "Test Customer", customerPhone: "7000003", collectionAt: future(2), lines: [{ productId: p, quantity: 1 }] };
    const before = await prisma.customerOrder.count();
    await expect(OrderService.createOrder(sales, { ...base, lines: [] })).rejects.toThrow(/at least one item/);
    await expect(OrderService.createOrder(sales, { ...base, lines: [{ productId: p, quantity: 0 }] })).rejects.toThrow(/at least 1/);
    await expect(OrderService.createOrder(sales, { ...base, collectionAt: future(-1) })).rejects.toThrow(/must be in the future/);
    await expect(OrderService.createOrder(sales, { ...base, collectionAt: "" })).rejects.toThrow(/collection date and time/);
    await expect(OrderService.createOrder(sales, { ...base, customerName: "" })).rejects.toThrow(/customer's name/);
    await expect(OrderService.createOrder(sales, { ...base, isSpecial: "on", cakeSize: "1 kg" })).rejects.toThrow(/size, flavour and design notes/);
    expect(await prisma.customerOrder.count()).toBe(before);
    const special = await OrderService.createOrder(sales, { ...base, isSpecial: "on", cakeSize: "1 kg", flavour: "Vanilla", designNotes: "Blue icing", instructions: "No nuts", collectionDetails: "Collected by a relative" });
    expect(special).toMatchObject({ isSpecial: true, cakeSize: "1 kg", flavour: "Vanilla", designNotes: "Blue icing", instructions: "No nuts", collectionDetails: "Collected by a relative" });
  });

  test("TC-20 Order status can only follow the allowed sequence", async () => {
    const p = await product(10, 5);
    const o = await order(sales, p, 1);
    await expect(OrderService.changeStatus(sales, o.id, "COLLECTED")).rejects.toThrow(/cannot be changed to Collected/);
    await expect(OrderService.changeStatus(sales, o.id, "READY_FOR_COLLECTION")).rejects.toThrow(/cannot be changed/);
    await expect(OrderService.changeStatus(inventory, o.id, "CONFIRMED")).rejects.toThrow(/Access denied/);
    for (const status of ["CONFIRMED", "IN_PREPARATION"] as const) await OrderService.changeStatus(sales, o.id, status);
    const item = await prisma.orderItem.findFirstOrThrow({ where: { orderId: o.id } });
    await OrderService.setPrepared(sales, item.id, true);
    await OrderService.changeStatus(sales, o.id, "READY_FOR_COLLECTION");
    await OrderService.changeStatus(sales, o.id, "COLLECTED");
    const done = await prisma.customerOrder.findUniqueOrThrow({ where: { id: o.id } });
    expect(done.status).toBe("COLLECTED");
    expect(done.collectedAt).toBeInstanceOf(Date);
    await expect(OrderService.changeStatus(sales, o.id, "CONFIRMED")).rejects.toThrow(/cannot be changed/); // Collected is final
    expect(await prisma.auditLog.count({ where: { entity: "CustomerOrder", entityId: o.id } })).toBe(5); // created + 4 changes kept as history
  });

  test("TC-21 Only the manager or administrator can cancel an order; the cancellation is audited and stock is returned", async () => {
    const p = await product(10, 5);
    const o = await order(sales, p, 2);
    await expect(OrderService.cancel(sales, o.id, "Customer changed their mind")).rejects.toThrow(/Access denied/);
    await expect(OrderService.cancel(manager, o.id, "")).rejects.toThrow(/reason/);
    for (const status of ["CONFIRMED", "IN_PREPARATION"] as const) await OrderService.changeStatus(sales, o.id, status);
    const item = await prisma.orderItem.findFirstOrThrow({ where: { orderId: o.id } });
    await OrderService.setPrepared(sales, item.id, true);
    await OrderService.changeStatus(sales, o.id, "READY_FOR_COLLECTION");
    expect(await stockOf(p)).toBe(3);
    await OrderService.cancel(manager, o.id, "Customer changed their mind");
    const cancelled = await prisma.customerOrder.findUniqueOrThrow({ where: { id: o.id } });
    expect([cancelled.status, cancelled.cancelReason]).toEqual(["CANCELLED", "Customer changed their mind"]);
    expect(await stockOf(p)).toBe(5); // the products set aside go back into stock
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "ORDER_CANCELLED", entityId: o.id } });
    expect(log.userId).toBe(manager.id);
    expect(log.details).toContain("Customer changed their mind");
    await expect(OrderService.cancel(manager, o.id, "Cancel it again")).rejects.toThrow(/cannot be cancelled/);
  });
});

describe("Counter sales", () => {
  test("TC-22 A sale for more than the stock available is refused and nothing is saved", async () => {
    const a = await product(10, 5);
    const b = await product(10, 1);
    const before = await prisma.sale.count();
    await expect(SalesService.recordSale(sales, { paymentMethod: "CASH", lines: [{ productId: a, quantity: 2 }, { productId: b, quantity: 3 }] })).rejects.toThrow(/Not enough Test product \d+ in stock: 3 needed, 1 available/);
    expect(await prisma.sale.count()).toBe(before);
    expect([await stockOf(a), await stockOf(b)]).toEqual([5, 1]); // the first line was rolled back with the second
    await expect(SalesService.recordSale(sales, { paymentMethod: "CASH", lines: [] })).rejects.toThrow(/at least one product/);
    await expect(SalesService.recordSale(sales, { paymentMethod: "CHEQUE", lines: [{ productId: a, quantity: 1 }] })).rejects.toThrow(/payment method/);
    await expect(SalesService.recordSale(inventory, { paymentMethod: "CASH", lines: [{ productId: a, quantity: 1 }] })).rejects.toThrow(/Access denied/);
  });
});

describe("Security and access control", () => {
  test("TC-23 Passwords are stored as bcrypt hashes and sign-in checks them", async () => {
    await AdminService.saveUser(admin, { username: "t.staff", fullName: "Test Staff", role: "SALES", password: "Secret#2026", isActive: "true" });
    const user = await prisma.user.findUniqueOrThrow({ where: { username: "t.staff" } });
    expect(user.passwordHash).toMatch(/^\$2[aby]\$10\$/);
    expect(user.passwordHash).not.toContain("Secret#2026");
    expect(await bcrypt.compare("Secret#2026", user.passwordHash)).toBe(true);
    expect((await AdminService.login({ username: "t.staff", password: "Secret#2026" })).role).toBe("SALES");
    await expect(AdminService.login({ username: "t.staff", password: "wrong-password" })).rejects.toThrow(/Incorrect username or password/);
    await expect(AdminService.login({ username: "nobody", password: "Secret#2026" })).rejects.toThrow(/Incorrect username or password/);
    await expect(AdminService.saveUser(admin, { username: "t.short", fullName: "Short Password", role: "SALES", password: "abc", isActive: "true" })).rejects.toThrow(/at least 8 characters/);
    await AdminService.saveUser(admin, { id: user.id, username: "t.staff", fullName: "Test Staff", role: "SALES", password: "", isActive: "false" });
    await expect(AdminService.login({ username: "t.staff", password: "Secret#2026" })).rejects.toThrow(/deactivated/);
  });

  test("TC-24 Each role has only the permissions the case study gives it", () => {
    const allowed = (permission: Parameters<typeof can>[1]) => (["ADMIN", "MANAGER", "PRODUCTION", "SALES", "INVENTORY", "CUSTOMER"] as const).filter((r) => can(r, permission));
    expect(allowed("admin.manage")).toEqual(["ADMIN"]);
    expect(allowed("reports.view")).toEqual(["ADMIN", "MANAGER"]);
    expect(allowed("products.changePrice")).toEqual(["ADMIN", "MANAGER"]);
    expect(allowed("stock.adjust")).toEqual(["ADMIN", "MANAGER", "INVENTORY"]);
    expect(allowed("deliveries.receive")).toEqual(["ADMIN", "MANAGER", "INVENTORY"]);
    expect(allowed("production.plan")).toEqual(["ADMIN", "MANAGER"]);
    expect(allowed("production.record")).toEqual(["ADMIN", "MANAGER", "PRODUCTION"]);
    expect(allowed("orders.cancel")).toEqual(["ADMIN", "MANAGER"]);
    expect(allowed("sales.record")).toEqual(["ADMIN", "MANAGER", "SALES"]);
    expect(allowed("shop.use")).toEqual(["CUSTOMER"]);
  });

  test("TC-25 Only the administrator manages user accounts and settings", async () => {
    await expect(AdminService.saveUser(manager, { username: "t.other", fullName: "Other", role: "ADMIN", password: "Secret#2026", isActive: "true" })).rejects.toThrow(/Access denied/);
    await expect(AdminService.saveSettings(manager, { customerAccess: "true", nearExpiryDays: 5 })).rejects.toThrow(/Access denied/);
    await expect(AdminService.saveUser(admin, { username: "admin", fullName: "Duplicate", role: "SALES", password: "Secret#2026", isActive: "true" })).rejects.toThrow(/already taken/);
    await expect(AdminService.saveSettings(admin, { customerAccess: "true", nearExpiryDays: 0 })).rejects.toThrow(/at least 1 day/);
  });

  test("TC-26 Customer access can be switched off and on by the administrator", async () => {
    const p = await product(10, 5);
    const lines = [{ productId: p, quantity: 1 }];
    const own = await OrderService.createOrder(customer, { collectionAt: future(2), lines });
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: own.customerId } })).userId).toBe(customer.id); // the order belongs to the signed-in customer
    await expect(OrderService.changeStatus(customer, own.id, "CONFIRMED")).rejects.toThrow(/Access denied/);

    await AdminService.saveSettings(admin, { customerAccess: "false", nearExpiryDays: 3 });
    await expect(AdminService.login({ username: "customer", password: "Bakery@123" })).rejects.toThrow(/switched off/);
    await expect(OrderService.createOrder(customer, { collectionAt: future(2), lines })).rejects.toThrow(/currently unavailable/);
    await expect(AdminService.registerCustomer({ fullName: "New Customer", phone: "7111222", username: "new.customer", password: "Secret#2026" })).rejects.toThrow(/switched off/);

    await AdminService.saveSettings(admin, { customerAccess: "true", nearExpiryDays: 3 });
    const registered = await AdminService.registerCustomer({ fullName: "New Customer", phone: "7111222", username: "new.customer", password: "Secret#2026" });
    expect(registered.role).toBe("CUSTOMER");
    expect(await prisma.auditLog.count({ where: { action: "SETTINGS_CHANGED", userId: admin.id } })).toBeGreaterThanOrEqual(2);
  });
});

describe("Reports and data integrity", () => {
  test("TC-27 Sales reports add up counter sales and collected orders, with category filtering", async () => {
    const range = { from: day(0), to: day(0) };
    const before = (await ReportService.sales(range, "day"))[0]?.total ?? 0;
    const p = await product(30, 10);
    await SalesService.recordSale(sales, { paymentMethod: "CASH", lines: [{ productId: p, quantity: 2 }] });
    const after = (await ReportService.sales(range, "day"))[0];
    expect(Math.round((after.total - before) * 100) / 100).toBe(60);
    const best = await ReportService.bestSellers(range);
    expect(best.find((b) => b.units === 2 && b.revenue === 60)).toBeTruthy();
    const otherCategory = (await prisma.productCategory.findMany())[1].id;
    expect((await ReportService.bestSellers({ ...range, categoryId: otherCategory })).some((b) => b.name.startsWith("Test product"))).toBe(false);
    expect((await ReportService.pendingOrders(range)).every((o) => !["COLLECTED", "CANCELLED"].includes(o.status))).toBe(true);
    expect((await ReportService.stockLevels({ ...range, status: "LOW" })).every((i) => i.low)).toBe(true);
  });

  test("TC-28 Every stock balance agrees with its batches and its movement history", async () => {
    for (const ing of await prisma.ingredient.findMany({ include: { batches: true } })) {
      const inBatches = ing.batches.reduce((s, b) => s + Number(b.quantityRemaining), 0);
      const moved = await prisma.stockMovement.aggregate({ where: { ingredientId: ing.id }, _sum: { quantity: true } });
      const last = await prisma.stockMovement.findFirst({ where: { ingredientId: ing.id }, orderBy: { id: "desc" } });
      expect(Math.abs(inBatches - Number(ing.currentQty)), ing.name).toBeLessThan(0.001);
      expect(Math.abs(Number(moved._sum.quantity ?? 0) - Number(ing.currentQty)), ing.name).toBeLessThan(0.001);
      if (last) expect(Number(last.balanceAfter), ing.name).toBe(Number(ing.currentQty));
      expect(Number(ing.currentQty)).toBeGreaterThanOrEqual(0);
    }
    for (const p of await prisma.product.findMany()) {
      const moved = await prisma.stockMovement.aggregate({ where: { productId: p.id }, _sum: { quantity: true } });
      expect(Number(moved._sum.quantity ?? 0), p.name).toBe(p.stockQty);
      expect(p.stockQty).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("Rules added with the touch-friendly screens", () => {
  const jpeg = (bytes: number) => new File([new Uint8Array(bytes).fill(255)], "photo.jpg", { type: "image/jpeg" });
  const fields = async (id: number) => {
    const p = await prisma.product.findUniqueOrThrow({ where: { id } });
    return { id, code: p.code, name: p.name, categoryId: p.categoryId, description: p.description, sellingPrice: Number(p.sellingPrice) };
  };

  test("TC-29 A product photo must be a JPEG, PNG or WebP of 2 MB or less; it can be replaced and removed", async () => {
    const id = await product();
    await expect(ProductService.saveProduct(manager, { ...(await fields(id)), image: new File(["hello"], "notes.txt", { type: "text/plain" }) })).rejects.toThrow("JPEG, PNG or WebP");
    await expect(ProductService.saveProduct(manager, { ...(await fields(id)), image: jpeg(2 * 1024 * 1024 + 1) })).rejects.toThrow("2 MB");
    expect(await prisma.productImage.count({ where: { productId: id } })).toBe(0);

    await ProductService.saveProduct(manager, { ...(await fields(id)), image: jpeg(1000) });
    const saved = await prisma.product.findUniqueOrThrow({ where: { id }, include: { image: true } });
    expect(saved.image?.mimeType).toBe("image/jpeg");
    expect(saved.image?.data.length).toBe(1000);
    expect(saved.imageUpdatedAt).not.toBeNull();

    // Saving without a new file keeps the photo; removeImage takes it away.
    await ProductService.saveProduct(manager, { ...(await fields(id)), image: new File([], "") });
    expect(await prisma.productImage.count({ where: { productId: id } })).toBe(1);
    await ProductService.saveProduct(manager, { ...(await fields(id)), removeImage: "on" });
    expect(await prisma.productImage.count({ where: { productId: id } })).toBe(0);
    expect((await prisma.product.findUniqueOrThrow({ where: { id } })).imageUpdatedAt).toBeNull();
  });

  test("TC-30 The photo address returns the stored image, or Not Found when the product has none", async () => {
    const { GET } = await import("@/app/product-image/[id]/route");
    const id = await product();
    const get = () => GET(new Request("http://localhost/product-image/" + id), { params: Promise.resolve({ id: String(id) }) });
    expect((await get()).status).toBe(404);
    await ProductService.saveProduct(manager, { ...(await fields(id)), image: jpeg(500) });
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect((await res.arrayBuffer()).byteLength).toBe(500);
  });

  test("TC-31 Mark all items prepared works only while the order is In Preparation, and then allows Ready for Collection", async () => {
    const a = await product(10, 5);
    const b = await product(12, 5);
    const created = await OrderService.createOrder(sales, { customerName: "Test Customer", customerPhone: "7000001", collectionAt: future(2), lines: [{ productId: a, quantity: 1 }, { productId: b, quantity: 2 }] });
    await expect(OrderService.prepareAll(sales, created.id)).rejects.toThrow("In Preparation");
    await OrderService.changeStatus(sales, created.id, "CONFIRMED");
    await OrderService.changeStatus(sales, created.id, "IN_PREPARATION");
    await expect(OrderService.prepareAll(inventory, created.id)).rejects.toThrow();
    expect(await OrderService.prepareAll(sales, created.id)).toBe(2);
    expect(await prisma.orderItem.count({ where: { orderId: created.id, prepared: false } })).toBe(0);
    await OrderService.changeStatus(sales, created.id, "READY_FOR_COLLECTION");
    expect([await stockOf(a), await stockOf(b)]).toEqual([4, 3]);
  });

  test("TC-32 Writing off unsold products takes them out of stock as waste, with a reason, and is audited and reported", async () => {
    const id = await product(10, 8);
    const writeOff = { productId: id, quantity: 3, reason: "Unsold at closing" };
    await expect(ProductService.writeOff(sales, writeOff)).rejects.toThrow("Access denied");
    await expect(ProductService.writeOff(manager, { ...writeOff, reason: "" })).rejects.toThrow();
    await expect(ProductService.writeOff(manager, { ...writeOff, quantity: 9 })).rejects.toThrow("9 needed, 8 available");
    expect(await stockOf(id)).toBe(8);

    const reference = await ProductService.writeOff(manager, writeOff);
    expect(reference).toMatch(/^WO-\d{8}-\d{4}$/);
    expect(await stockOf(id)).toBe(5);
    const movement = await prisma.stockMovement.findFirstOrThrow({ where: { reference } });
    expect([movement.type, Number(movement.quantity), Number(movement.balanceAfter), movement.reason]).toEqual(["WASTE", -3, 5, "Unsold at closing"]);
    expect(await prisma.auditLog.count({ where: { action: "STOCK_WRITTEN_OFF", entityId: id } })).toBe(1);
    const report = await ReportService.wastage({ from: day(0), to: day(0) });
    expect(report.productWriteOffs.some((m) => m.reference === reference)).toBe(true);
  });

  test("TC-33 The production plan shows open customer orders due on its date against stock and batches still to be made", async () => {
    const id = await product(10, 4);
    const date = day(3);
    const due = (quantity: number) => OrderService.createOrder(sales, { customerName: "Test Customer", customerPhone: "7000001", collectionAt: `${date}T10:00`, lines: [{ productId: id, quantity }] });
    await due(6);
    const cancelled = await due(50);
    await OrderService.cancel(manager, cancelled.id, "Customer changed their mind");
    const row = async () => (await ProductionService.demandForDate(parseDate(date))).find((d) => d.productId === id);

    expect(await row()).toMatchObject({ ordered: 6, orders: 1, inStock: 4, toMake: 0, shortfall: 2 });
    await ProductionService.saveRecipe(manager, { productId: id, name: "Test recipe", standardYield: 10, lines: [{ ingredientId: await ingredient(), quantity: 1 }] });
    await ProductionService.planBatch(manager, { productId: id, plannedQty: 5, productionDate: date, staffId: baker.id });
    expect(await row()).toMatchObject({ ordered: 6, toMake: 5, shortfall: 0 });
  });
  test("TC-34 Staff and customers change their own password; the current password is checked first", async () => {
    const asActor = (u: { id: number; role: Actor["role"]; fullName: string }): Actor => ({ id: u.id, role: u.role, name: u.fullName });
    await AdminService.saveUser(admin, { username: "t.pass", fullName: "Password Tester", role: "SALES", password: "Secret#2026", isActive: "true" });
    const staff = asActor(await prisma.user.findUniqueOrThrow({ where: { username: "t.pass" } }));
    await expect(AdminService.changePassword(staff, { currentPassword: "wrong-password", newPassword: "NewSecret#1", confirmPassword: "NewSecret#1" })).rejects.toThrow(/current password is not correct/);
    await expect(AdminService.changePassword(staff, { currentPassword: "Secret#2026", newPassword: "NewSecret#1", confirmPassword: "Different#1" })).rejects.toThrow(/do not match/);
    await expect(AdminService.changePassword(staff, { currentPassword: "Secret#2026", newPassword: "short", confirmPassword: "short" })).rejects.toThrow(/at least 8/);
    await expect(AdminService.changePassword(staff, { currentPassword: "Secret#2026", newPassword: "Secret#2026", confirmPassword: "Secret#2026" })).rejects.toThrow(/different from the current/);

    await AdminService.changePassword(staff, { currentPassword: "Secret#2026", newPassword: "NewSecret#1", confirmPassword: "NewSecret#1" });
    await expect(AdminService.login({ username: "t.pass", password: "Secret#2026" })).rejects.toThrow(/Incorrect username or password/);
    expect((await AdminService.login({ username: "t.pass", password: "NewSecret#1" })).id).toBe(staff.id);
    expect(await prisma.auditLog.count({ where: { action: "PASSWORD_CHANGED", entityId: staff.id } })).toBe(1);

    const shopper = await AdminService.registerCustomer({ fullName: "Password Customer", phone: "7333444", username: "t.shopper", password: "Secret#2026" });
    await AdminService.changePassword(shopper, { currentPassword: "Secret#2026", newPassword: "Shopper#2026", confirmPassword: "Shopper#2026" });
    expect((await AdminService.login({ username: "t.shopper", password: "Shopper#2026" })).role).toBe("CUSTOMER");
  });

  test("TC-35 The administrator edits customer accounts, including walk-in customers without an online account", async () => {
    const shopper = await AdminService.registerCustomer({ fullName: "Edit Customer", phone: "7555666", username: "t.edit", password: "Secret#2026" });
    const record = await prisma.customer.findUniqueOrThrow({ where: { userId: shopper.id } });
    const edit = { id: record.id, name: "Edited Customer", phone: "7555667", email: "edited@example.com", username: "t.edited", isActive: "true", password: "" };
    await expect(AdminService.saveCustomer(manager, edit)).rejects.toThrow("Access denied");
    await prisma.customer.upsert({ where: { phone: "7999000" }, create: { name: "Walk-in Tester", phone: "7999000" }, update: {} });
    await expect(AdminService.saveCustomer(admin, { ...edit, phone: "7999000" })).rejects.toThrow(/already has that phone number/);
    await expect(AdminService.saveCustomer(admin, { ...edit, username: "admin" })).rejects.toThrow(/already taken/);

    await AdminService.saveCustomer(admin, { ...edit, isActive: "false", password: "Reset#2026" });
    const after = await prisma.customer.findUniqueOrThrow({ where: { id: record.id }, include: { user: true } });
    expect([after.name, after.phone, after.email, after.user?.username, after.user?.fullName, after.user?.isActive]).toEqual(["Edited Customer", "7555667", "edited@example.com", "t.edited", "Edited Customer", false]);
    await expect(AdminService.login({ username: "t.edited", password: "Reset#2026" })).rejects.toThrow(/deactivated/);
    await AdminService.saveCustomer(admin, { ...edit, isActive: "true" });
    expect((await AdminService.login({ username: "t.edited", password: "Reset#2026" })).id).toBe(shopper.id);
    expect(await prisma.auditLog.count({ where: { action: "CUSTOMER_UPDATED", entityId: record.id } })).toBe(2);

    const walkIn = await prisma.customer.findUniqueOrThrow({ where: { phone: "7999000" } });
    await AdminService.saveCustomer(admin, { id: walkIn.id, name: "Walk-in Renamed", phone: "7999000", email: "" });
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: walkIn.id } })).name).toBe("Walk-in Renamed");
  });
});

describe("Simultaneous use and sign-in protection", () => {
  test("TC-36 Two tills selling the last item at the same moment: exactly one sale succeeds and stock never goes below zero", async () => {
    const prod = await product(15, 1);
    const sell = () => SalesService.recordSale(sales, { paymentMethod: "CASH", lines: [{ productId: prod, quantity: 1 }] });
    const results = await Promise.allSettled([sell(), sell()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const refused = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(String(refused.reason.message)).toMatch(/Not enough Test product \d+ in stock: 1 needed, 0 available/);
    expect(await stockOf(prod)).toBe(0);
    expect(await prisma.stockMovement.count({ where: { productId: prod, type: "SALE" } })).toBe(1);

    // The same for ingredients: two adjustments that together need more than is there.
    const ing = await ingredient();
    await deliver(ing, 5);
    const take = (reason: string) => InventoryService.adjustStock(inventory, { ingredientId: ing, direction: "DECREASE", quantity: 4, reason });
    const used = await Promise.allSettled([take("Counted short, first"), take("Counted short, second")]);
    expect(used.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await qtyOf(ing)).toBe(1);
    const left = await prisma.ingredientBatch.aggregate({ where: { ingredientId: ing }, _sum: { quantityRemaining: true } });
    expect(Number(left._sum.quantityRemaining)).toBe(1);
  });

  test("TC-37 Sales recorded at the same moment all get different references, and the database itself refuses negative stock", async () => {
    const prod = await product(5, 20);
    const sold = await Promise.all(Array.from({ length: 5 }, () => SalesService.recordSale(sales, { paymentMethod: "CARD", lines: [{ productId: prod, quantity: 2 }] })));
    expect(new Set(sold.map((s) => s.reference)).size).toBe(5);
    expect(await stockOf(prod)).toBe(10);
    // Even a direct update that bypasses the services is refused by the CHECK constraint.
    await expect(prisma.product.update({ where: { id: prod }, data: { stockQty: -1 } })).rejects.toThrow();
    expect(await stockOf(prod)).toBe(10);
  });

  test("TC-38 Five wrong passwords lock the account for 15 minutes; the tries are audited and the lock ends by itself", async () => {
    await AdminService.saveUser(admin, { username: "t.lock", fullName: "Lock Tester", role: "SALES", isActive: "true", password: "Right#2026" });
    const staff = await prisma.user.findUniqueOrThrow({ where: { username: "t.lock" } });
    for (let i = 0; i < 5; i++) await expect(AdminService.login({ username: "t.lock", password: "Wrong#2026" })).rejects.toThrow("Incorrect username or password.");
    await expect(AdminService.login({ username: "t.lock", password: "Right#2026" })).rejects.toThrow(/locked until/);
    expect(await prisma.auditLog.count({ where: { action: "SIGN_IN_FAILED", entityId: staff.id } })).toBe(5);

    // Fifteen minutes later the lock has ended.
    await prisma.auditLog.updateMany({ where: { action: "SIGN_IN_FAILED", entityId: staff.id }, data: { createdAt: new Date(Date.now() - 16 * 60_000) } });
    expect((await AdminService.login({ username: "t.lock", password: "Right#2026" })).id).toBe(staff.id);

    // A successful sign-in starts the count again, so four more wrong tries do not lock it.
    await expect(AdminService.login({ username: "t.lock", password: "Wrong#2026" })).rejects.toThrow("Incorrect");
    expect((await AdminService.login({ username: "t.lock", password: "Right#2026" })).id).toBe(staff.id);
    for (let i = 0; i < 4; i++) await expect(AdminService.login({ username: "t.lock", password: "Wrong#2026" })).rejects.toThrow("Incorrect");
    expect((await AdminService.login({ username: "t.lock", password: "Right#2026" })).id).toBe(staff.id);
    expect(await prisma.auditLog.count({ where: { action: "SIGNED_IN", entityId: staff.id } })).toBe(2);
  });
  test("TC-39 Reports download as CSV with the same figures as the screen, and typed text cannot run as a spreadsheet formula", async () => {
    const id = await product(12.5, 10);
    await SalesService.recordSale(sales, { paymentMethod: "CASH", lines: [{ productId: id, quantity: 2 }] });
    const filter = ReportService.filter("daily", {});
    const csv = await ReportService.csv("daily", filter);
    expect(csv.filename).toBe(`daily-report-${day(0)}.csv`);
    const lines = csv.text.trim().split("\r\n");
    expect(lines[0]).toBe("Sunrise Bakery: Daily Sales report");
    expect(lines[3]).toBe("Date,Units sold,Counter sales,Collected orders,Total sales");
    const screen = await ReportService.sales(filter, "day");
    const todayRow = lines.find((l) => l.startsWith(screen[0].period))!.split(",");
    expect(todayRow.map(Number).slice(1)).toEqual([screen[0].units, screen[0].counter, screen[0].orders, screen[0].total].map((n) => Math.round(n * 100) / 100));
    expect(lines.length - 4).toBe(screen.length);

    await ProductService.writeOff(manager, { productId: id, quantity: 1, reason: '=HYPERLINK("x"), dropped, "squashed"' });
    const wastage = (await ReportService.csv("wastage", ReportService.filter("wastage", {}))).text;
    expect(wastage).toContain('"\'=HYPERLINK(""x""), dropped, ""squashed"""');
    expect(wastage).toContain("Finished products written off");
    for (const tab of ["monthly", "best", "pending", "stock", "expiry", "production", "deliveries"]) {
      expect((await ReportService.csv(tab, ReportService.filter(tab, {}))).text.split("\r\n")[0]).toMatch(/^Sunrise Bakery: .+ report$/);
    }
  });
});
