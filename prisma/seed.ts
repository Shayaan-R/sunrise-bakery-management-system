// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
// Sample data for demonstration and testing.
// It simulates 45 days of bakery activity (deliveries, production, counter sales, orders) so that every
// stock balance agrees with its movement history, then checks that agreement before finishing.
// All accounts use the demo password below. Run with: npm run db:seed

import { PrismaClient, type MovementType, type OrderStatus, type PaymentMethod, type Role, type BatchStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";

const prisma = new PrismaClient();
const DEMO_PASSWORD = "Bakery@123";
const DAYS = 45;
const SALES_PER_DAY = 24;

// A fixed-seed random generator, so every seed run produces the same data.
let seed = 20261201;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const between = (min: number, max: number) => Math.floor(min + rand() * (max - min + 1));
const r3 = (n: number) => Math.round(n * 1000) / 1000;

const now = new Date();
let tick = 0;
let todayTick = 0;
let oversizedCream = 0; // id of the delivery whose cream is left to expire
let slot = 0; // production order within a day, so stock movements are created in time order
/** Date-only value for a day offset (0 = today). */
const day = (d: number) => new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + d));
/** Timestamp on a day offset. Today's events are placed in the last few minutes, in order. */
const at = (d: number, h: number, m = 0) => (d < 0 ? new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, h, m, tick++ % 60) : new Date(now.getTime() - (900 - todayTick++) * 1000));
const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
const counters = new Map<string, number>();
const ref = (prefix: string, when: Date) => {
  const key = `${prefix}-${ymd(when)}`;
  const n = (counters.get(key) ?? 0) + 1;
  counters.set(key, n);
  return `${key}-${String(n).padStart(4, "0")}`;
};

const USERS: [string, string, Role][] = [
  ["admin", "Ahmed Rasheed", "ADMIN"], ["manager", "Mariyam Shifa", "MANAGER"], ["baker", "Ibrahim Naseer", "PRODUCTION"],
  ["baker2", "Hawwa Zeena", "PRODUCTION"], ["sales", "Fathimath Nisha", "SALES"], ["inventory", "Hassan Zahir", "INVENTORY"], ["customer", "Aminath Leena", "CUSTOMER"],
];
const [ADMIN, MANAGER, BAKER, BAKER2, SALES, INVENTORY, CUSTOMER_USER] = [1, 2, 3, 4, 5, 6, 7];

const CATEGORIES = ["Bread", "Cakes", "Pastries", "Biscuits"];
const SUPPLIERS = [
  ["Maldives Flour Mills", "Ali Shareef", "3301120", "orders@flourmills.example", "Industrial Zone, Hulhumale"],
  ["Island Dairy Supplies", "Shazna Ibrahim", "3345567", "sales@islanddairy.example", "Boduthakurufaanu Magu, Male"],
  ["Atoll Wholesale Traders", "Mohamed Niyaz", "3328890", "info@atollwholesale.example", "Orchid Magu, Male"],
  ["Sweet Harvest Imports", "Zuleikha Adam", "3312245", "hello@sweetharvest.example", "Majeedhee Magu, Male"],
];

// code, name, unit, supplier (1-4), shelf life in days, perishable (delivered every 3 days instead of weekly)
const INGREDIENTS: [string, string, string, number, number, boolean][] = [
  ["ING-001", "Bread flour", "kg", 1, 180, false], ["ING-002", "Cake flour", "kg", 1, 180, false], ["ING-003", "Sugar", "kg", 3, 365, false],
  ["ING-004", "Butter", "kg", 2, 30, true], ["ING-005", "Eggs", "pcs", 2, 21, true], ["ING-006", "Milk", "L", 2, 6, true],
  ["ING-007", "Yeast", "kg", 3, 60, false], ["ING-008", "Salt", "kg", 3, 365, false], ["ING-009", "Cocoa powder", "kg", 4, 240, false],
  ["ING-010", "Dark chocolate", "kg", 4, 120, false], ["ING-011", "Whipping cream", "L", 2, 5, true], ["ING-012", "Vanilla extract", "ml", 4, 365, false],
  ["ING-013", "Baking powder", "kg", 3, 240, false], ["ING-014", "Desiccated coconut", "kg", 4, 150, false], ["ING-015", "Rolled oats", "kg", 3, 180, false],
];

// code, name, category (1-4), price, description, recipe yield, recipe {ingredient index: quantity}, batch size, made every N days, daily demand
type P = [string, string, number, number, string, number, Record<number, number>, number, number, number];
const PRODUCTS: P[] = [
  ["BR-001", "White Sandwich Loaf", 1, 25, "Soft white loaf, sliced. 600 g.", 20, { 1: 10, 7: 0.2, 8: 0.2, 3: 0.4, 4: 0.5, 6: 2 }, 40, 1, 38],
  ["BR-002", "Whole Wheat Loaf", 1, 30, "Wholemeal loaf with rolled oats. 600 g.", 20, { 1: 10, 7: 0.2, 8: 0.2, 15: 0.5, 6: 2 }, 20, 1, 19],
  ["BR-003", "Dinner Rolls (pack of 6)", 1, 20, "Soft butter rolls, six to a pack.", 24, { 1: 8, 7: 0.2, 8: 0.15, 3: 0.5, 4: 0.8, 6: 2, 5: 6 }, 24, 1, 22],
  ["BR-004", "Garlic Bread", 1, 28, "Baguette with garlic butter.", 20, { 1: 6, 7: 0.12, 8: 0.12, 4: 1.5 }, 20, 1, 18],
  ["CK-001", "Chocolate Fudge Cake (1 kg)", 2, 350, "Rich chocolate sponge with fudge icing.", 4, { 2: 1.2, 3: 1.2, 9: 0.4, 10: 0.8, 5: 16, 4: 0.8, 11: 1 }, 4, 2, 2],
  ["CK-002", "Vanilla Sponge Cake (1 kg)", 2, 300, "Light vanilla sponge with buttercream.", 4, { 2: 1.4, 3: 1, 5: 16, 4: 0.8, 6: 0.6, 12: 40, 13: 0.06 }, 4, 2, 2],
  ["CK-003", "Red Velvet Cake (1 kg)", 2, 380, "Red velvet sponge with cream frosting.", 4, { 2: 1.4, 3: 1.2, 9: 0.1, 5: 12, 4: 0.8, 11: 1.2, 12: 30 }, 4, 3, 1],
  ["CK-004", "Custom Celebration Cake", 2, 500, "Made to order. Size, flavour and design agreed with the customer.", 1, { 2: 0.5, 3: 0.4, 5: 6, 4: 0.4, 11: 0.5, 12: 15, 10: 0.2 }, 0, 0, 0],
  ["PS-001", "Butter Croissant", 3, 18, "Flaky all-butter croissant.", 30, { 1: 3, 4: 1.8, 7: 0.06, 3: 0.3, 6: 1, 8: 0.05 }, 30, 1, 28],
  ["PS-002", "Chocolate Danish", 3, 22, "Danish pastry with dark chocolate filling.", 24, { 1: 2.5, 4: 1.5, 10: 0.6, 3: 0.3, 5: 4, 7: 0.05 }, 24, 1, 22],
  ["PS-003", "Cinnamon Roll", 3, 20, "Soft roll with cinnamon sugar and glaze.", 24, { 1: 3, 4: 0.8, 3: 0.8, 6: 1, 7: 0.06, 5: 4 }, 24, 1, 21],
  ["PS-004", "Coconut Bun", 3, 16, "Sweet bun with coconut filling.", 24, { 1: 3, 14: 0.8, 3: 0.5, 4: 0.4, 7: 0.06, 6: 1 }, 24, 1, 20],
  ["BS-001", "Butter Cookies (pack of 6)", 4, 35, "Classic butter cookies.", 30, { 2: 3, 4: 2, 3: 1.2, 5: 6, 12: 20 }, 30, 3, 9],
  ["BS-002", "Chocolate Chip Cookies (pack of 6)", 4, 40, "Cookies with dark chocolate chips.", 30, { 2: 3, 4: 1.8, 3: 1.5, 10: 1.2, 5: 6, 13: 0.05 }, 30, 3, 10],
  ["BS-003", "Coconut Biscuits (pack of 6)", 4, 30, "Crisp biscuits with desiccated coconut.", 30, { 2: 2.5, 14: 1.2, 3: 1, 4: 1.2, 5: 4 }, 30, 3, 8],
  ["BS-004", "Oat Biscuits (pack of 6)", 4, 30, "Oat biscuits, lightly sweetened.", 30, { 15: 2, 2: 1.5, 4: 1.2, 3: 1, 5: 4, 13: 0.05 }, 30, 3, 8],
];

// In-memory state. Rows get explicit ids so related rows can refer to them, then everything is inserted at the end.
type Batch = { id: number; ingredientId: number; deliveryId: number | null; batchNumber: string; quantityReceived: number; quantityRemaining: number; expiryDate: Date | null; createdAt: Date };
const batches: Batch[] = [];
const deliveries: { id: number; reference: string; supplierId: number; deliveryDate: Date; receivedById: number; createdAt: Date }[] = [];
const movements: { ingredientId?: number; productId?: number; type: MovementType; quantity: number; balanceAfter: number; reference: string; reason?: string; userId: number; createdAt: Date }[] = [];
const prodBatches: { id: number; reference: string; productId: number; recipeId: number; plannedQty: number; actualQty: number | null; wasteQty: number; productionDate: Date; staffId: number; status: BatchStatus; completedAt: Date | null; createdAt: Date }[] = [];
const usages: { batchId: number; ingredientId: number; quantity: number }[] = [];
const sales: { id: number; reference: string; saleDate: Date; staffId: number; total: number; paymentMethod: PaymentMethod }[] = [];
const saleItems: { saleId: number; productId: number; quantity: number; unitPrice: number }[] = [];
const orders: { id: number; reference: string; customerId: number; orderDate: Date; collectionAt: Date; totalCost: number; status: OrderStatus; isSpecial: boolean; cakeSize?: string; flavour?: string; designNotes?: string; instructions?: string; collectionDetails?: string; cancelReason?: string; collectedAt?: Date; createdById: number }[] = [];
const orderItems: { orderId: number; productId: number; quantity: number; unitPrice: number; prepared: boolean }[] = [];
const audits: { userId: number; action: string; entity: string; entityId: number; details: string; createdAt: Date }[] = [];

const ingQty = new Map<number, number>(INGREDIENTS.map((_, i) => [i + 1, 0]));
const stock = new Map<number, number>(PRODUCTS.map((_, i) => [i + 1, 0]));
const price = (productId: number) => PRODUCTS[productId - 1][3];
const LABEL: Record<OrderStatus, string> = { RECEIVED: "Received", CONFIRMED: "Confirmed", IN_PREPARATION: "In Preparation", READY_FOR_COLLECTION: "Ready for Collection", COLLECTED: "Collected", CANCELLED: "Cancelled" };

// Average ingredient use per day, from the production schedule. Used to size deliveries and reorder levels.
const dailyUse = new Map<number, number>();
for (const p of PRODUCTS) {
  if (!p[8]) continue;
  for (const [ing, q] of Object.entries(p[6])) dailyUse.set(Number(ing), (dailyUse.get(Number(ing)) ?? 0) + (q * p[7]) / p[5] / p[8]);
}
const nice = (n: number) => (n >= 100 ? Math.ceil(n / 50) * 50 : n >= 10 ? Math.ceil(n / 5) * 5 : Math.ceil(n));
const reorder = (ingredientId: number) => nice((dailyUse.get(ingredientId) ?? 1) * 3);

const usable = (ingredientId: number, onDay: number, minDaysLeft = 0) =>
  r3(batches.filter((b) => b.ingredientId === ingredientId && b.quantityRemaining > 0 && (!b.expiryDate || b.expiryDate >= day(onDay + minDaysLeft))).reduce((s, b) => s + b.quantityRemaining, 0));

function moveIngredient(ingredientId: number, type: MovementType, quantity: number, reference: string, userId: number, createdAt: Date, reason?: string) {
  const balance = r3(ingQty.get(ingredientId)! + quantity);
  ingQty.set(ingredientId, balance);
  movements.push({ ingredientId, type, quantity, balanceAfter: balance, reference, reason, userId, createdAt });
}

function moveProduct(productId: number, type: MovementType, quantity: number, reference: string, userId: number, createdAt: Date) {
  const balance = stock.get(productId)! + quantity;
  stock.set(productId, balance);
  movements.push({ productId, type, quantity, balanceAfter: balance, reference, userId, createdAt });
}

/** Takes stock from batches, earliest expiry first. Production skips expired batches. */
function consume(ingredientId: number, quantity: number, onDay: number, includeExpired = false) {
  let left = quantity;
  const list = batches
    .filter((b) => b.ingredientId === ingredientId && b.quantityRemaining > 0 && (includeExpired || !b.expiryDate || b.expiryDate >= day(onDay)))
    .sort((a, b) => (a.expiryDate?.getTime() ?? Infinity) - (b.expiryDate?.getTime() ?? Infinity) || a.id - b.id);
  for (const b of list) {
    const take = Math.min(left, b.quantityRemaining);
    b.quantityRemaining = r3(b.quantityRemaining - take);
    left = r3(left - take);
    if (left <= 0) break;
  }
}

function deliver(d: number, supplierId: number, lines: { ingredientId: number; quantity: number }[]) {
  if (!lines.length) return;
  const createdAt = at(d, 6, 30);
  const reference = ref("DEL", createdAt);
  const id = deliveries.length + 1;
  deliveries.push({ id, reference, supplierId, deliveryDate: day(d), receivedById: INVENTORY, createdAt });
  for (const line of lines) {
    const shelfLife = INGREDIENTS[line.ingredientId - 1][4];
    batches.push({ id: batches.length + 1, ingredientId: line.ingredientId, deliveryId: id, batchNumber: `${INGREDIENTS[line.ingredientId - 1][0].slice(4)}-${ymd(createdAt).slice(2)}`, quantityReceived: line.quantity, quantityRemaining: line.quantity, expiryDate: day(d + shelfLife), createdAt });
    moveIngredient(line.ingredientId, "DELIVERY", line.quantity, reference, INVENTORY, createdAt);
  }
}

function produce(d: number, productId: number, plannedQty: number, status: BatchStatus, staffId: number) {
  const p = PRODUCTS[productId - 1];
  const need = Object.entries(p[6]).map(([ing, q]) => ({ ingredientId: Number(ing), quantity: r3((q * plannedQty) / p[5]) }));
  const createdAt = at(d < 0 ? d - 1 : -1, 15);
  if (status === "COMPLETED" && need.some((n) => usable(n.ingredientId, d) < n.quantity)) return;
  const id = prodBatches.length + 1;
  const reference = ref("PB", createdAt);
  const waste = status === "COMPLETED" && rand() < 0.3 ? between(1, Math.max(1, Math.round(plannedQty * 0.08))) : 0;
  const completedAt = status === "COMPLETED" ? at(d, 7, slot++ * 4) : null;
  prodBatches.push({ id, reference, productId, recipeId: productId, plannedQty, actualQty: status === "COMPLETED" ? plannedQty - waste : null, wasteQty: waste, productionDate: day(d), staffId, status, completedAt, createdAt });
  if (status !== "COMPLETED") return;
  for (const n of need) {
    consume(n.ingredientId, n.quantity, d);
    usages.push({ batchId: id, ingredientId: n.ingredientId, quantity: n.quantity });
    moveIngredient(n.ingredientId, "PRODUCTION_USE", -n.quantity, reference, staffId, completedAt!);
  }
  moveProduct(productId, "PRODUCTION_OUTPUT", plannedQty - waste, reference, staffId, completedAt!);
}

function sell(d: number, minuteOfDay: number, lines: [number, number][]) {
  const items = lines.map(([productId, want]) => [productId, Math.min(want, stock.get(productId)!)] as [number, number]).filter(([, q]) => q > 0);
  if (!items.length) return;
  const saleDate = at(d, Math.floor(minuteOfDay / 60), minuteOfDay % 60);
  const id = sales.length + 1;
  const reference = ref("SALE", saleDate);
  const method = (["CASH", "CASH", "CARD", "CARD", "BANK_TRANSFER"] as PaymentMethod[])[between(0, 4)];
  const staffId = rand() < 0.85 ? SALES : MANAGER;
  sales.push({ id, reference, saleDate, staffId, total: items.reduce((s, [p, q]) => s + price(p) * q, 0), paymentMethod: method });
  for (const [productId, quantity] of items) {
    saleItems.push({ saleId: id, productId, quantity, unitPrice: price(productId) });
    moveProduct(productId, "SALE", -quantity, reference, staffId, saleDate);
  }
}

/** Adds an order and walks it through its statuses, writing the same history the application writes. */
function order(o: { created: number; collect: number; hour: number; customerId: number; by: number; items: [number, number][]; to: OrderStatus; prepared?: number; special?: [string, string, string]; instructions?: string; collectionDetails?: string; cancelReason?: string }) {
  if (["READY_FOR_COLLECTION", "COLLECTED"].includes(o.to) && o.items.some(([p, q]) => stock.get(p)! < q)) return;
  const id = orders.length + 1;
  const orderDate = at(o.created, 11, between(0, 59));
  const reference = ref("ORD", orderDate);
  const path: OrderStatus[] = ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION", "COLLECTED"];
  const reached = o.to === "CANCELLED" ? 1 : path.indexOf(o.to);
  const collectionAt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + o.collect, o.hour, 0);
  const collectedAt = o.to === "COLLECTED" ? at(o.collect, o.hour, 5) : undefined;
  orders.push({
    id, reference, customerId: o.customerId, orderDate, collectionAt, totalCost: o.items.reduce((s, [p, q]) => s + price(p) * q, 0), status: o.to, isSpecial: !!o.special,
    cakeSize: o.special?.[0], flavour: o.special?.[1], designNotes: o.special?.[2], instructions: o.instructions, collectionDetails: o.collectionDetails, cancelReason: o.cancelReason, collectedAt, createdById: o.by,
  });
  o.items.forEach(([productId, quantity], i) => orderItems.push({ orderId: id, productId, quantity, unitPrice: price(productId), prepared: reached >= 3 || i < (o.prepared ?? 0) }));
  audits.push({ userId: o.by, action: "ORDER_STATUS", entity: "CustomerOrder", entityId: id, details: `${reference} created with status Received`, createdAt: orderDate });
  for (let step = 1; step <= reached; step++) {
    const when = step === 4 ? collectedAt! : step === 3 ? at(o.to === "COLLECTED" ? o.collect : 0, 8, 56) : at(Math.min(o.created + 1, -1), 9 + step);
    if (step === 3) for (const [productId, quantity] of o.items) moveProduct(productId, "ORDER", -quantity, reference, SALES, when);
    audits.push({ userId: SALES, action: "ORDER_STATUS", entity: "CustomerOrder", entityId: id, details: `${reference}: ${LABEL[path[step - 1]]} to ${LABEL[path[step]]}`, createdAt: when });
  }
  if (o.to === "CANCELLED") audits.push({ userId: MANAGER, action: "ORDER_CANCELLED", entity: "CustomerOrder", entityId: id, details: `${reference} cancelled (was Confirmed). Reason: ${o.cancelReason}`, createdAt: at(Math.min(o.created + 2, -1), 14) });
}

function simulate() {
  const customers = [1, 2, 3, 4, 5];
  for (let d = -DAYS; d <= 0; d++) {
    // Deliveries: perishables every 3 days, everything else weekly. The last deliveries of yeast and cake flour are
    // left out so those two end below their reorder level. One cream delivery on day -9 is oversized so part of it expires unused.
    const lines = new Map<number, { ingredientId: number; quantity: number }[]>();
    INGREDIENTS.forEach((ing, i) => {
      const id = i + 1;
      const due = ing[5] ? (d + DAYS) % 3 === 0 : (d + DAYS) % 7 === 0;
      if (!due || (d > -7 && (id === 7 || id === 2))) return;
      const cover = ing[5] ? 4 : 11;
      let quantity = nice((dailyUse.get(id) ?? 1) * cover - usable(id, d, 2));
      if (id === 11 && d === -9) {
        quantity += 6;
        oversizedCream = deliveries.length + lines.size + (lines.has(ing[3]) ? 0 : 1);
      }
      if (quantity > 0) lines.set(ing[3], [...(lines.get(ing[3]) ?? []), { ingredientId: id, quantity }]);
    });
    for (const [supplierId, l] of lines) deliver(d, supplierId, l);

    if (d === 0) break;
    // Production first, then orders made ready, then counter sales through the day.
    slot = 0;
    // Expired stock is written off as waste (one cream batch is left for the demonstration).
    for (const b of batches) {
      if (b.quantityRemaining > 0 && b.expiryDate && b.expiryDate < day(d) && !(b.ingredientId === 11 && b.deliveryId === oversizedCream)) writeOff(d, b);
    }
    // Each product is baked when its stock runs low, so production follows demand.
    PRODUCTS.forEach((p, i) => {
      if (p[8] && stock.get(i + 1)! < p[7] * 0.4) produce(d, i + 1, p[7], "COMPLETED", i % 2 ? BAKER2 : BAKER);
    });
    // A collected customer order every fourth day; every third of those is a special cake order.
    if ((d + DAYS) % 4 === 2 && d < -2) {
      const special = (d + DAYS) % 12 === 2;
      if (special) produce(d, 8, 1, "COMPLETED", BAKER);
      order({
        created: d - 2, collect: d, hour: 16, customerId: customers[(d + DAYS) % 5], by: SALES, to: "COLLECTED",
        items: special ? [[8, 1]] : [[between(1, 4), between(2, 5)], [between(9, 12), between(4, 8)]],
        special: special ? ["1.5 kg, two tiers", "Vanilla with strawberry filling", "White icing, name written in blue, sugar flowers on top"] : undefined,
      });
    }
    // Stock adjustments that appear in the audit log.
    if (d === -15) moveAdjust(d, 5, "WASTE", -12, "Tray of eggs dropped in the store room");
    if (d === -8) moveAdjust(d, 3, "ADJUSTMENT", -1.5, "Stock count: bag weighed less than recorded");
    const demand = new Map<number, number>(PRODUCTS.map((p, i) => [i + 1, Math.round(p[9] * (0.85 + rand() * 0.3))]));
    for (let n = 0; n < SALES_PER_DAY; n++) {
      const picks: [number, number][] = [];
      for (const productId of [...demand.keys()].sort(() => rand() - 0.5)) {
        const left = demand.get(productId)!;
        if (left <= 0 || picks.length === 4) continue;
        const want = Math.min(left, between(1, Math.max(1, Math.round(PRODUCTS[productId - 1][9] / 6))));
        picks.push([productId, want]);
        demand.set(productId, left - want);
      }
      sell(d, 8 * 60 + 30 + n * 23, picks);
    }
  }

  // Events recorded in the audit log during the period.
  audits.push({ userId: MANAGER, action: "PRICE_CHANGED", entity: "Product", entityId: 1, details: "BR-001 White Sandwich Loaf: MVR 23.00 to MVR 25.00", createdAt: at(-20, 10) });
  audits.push({ userId: ADMIN, action: "SETTINGS_CHANGED", entity: "SystemSetting", entityId: 0, details: "Customer access on; near-expiry warning 3 days", createdAt: at(-40, 9) });

  // Today's production plan: one batch finished, one in progress, two planned (one with ingredients short), and tomorrow's plan.
  produce(0, 1, 40, "COMPLETED", BAKER);
  produce(0, 9, 30, "COMPLETED", BAKER2);
  produce(0, 3, 24, "IN_PROGRESS", BAKER);
  produce(0, 10, 24, "PLANNED", BAKER2);
  produce(0, 5, 40, "PLANNED", BAKER);
  produce(1, 1, 40, "PLANNED", BAKER);
  produce(1, 2, 20, "PLANNED", BAKER2);
  sell(0, 0, [[1, 6], [9, 4]]);
  sell(0, 0, [[1, 3], [13, 2]]);

  // Open orders in every status.
  order({ created: -1, collect: 2, hour: 15, customerId: 6, by: CUSTOMER_USER, to: "RECEIVED", items: [[8, 1]], special: ["2 kg, square", "Chocolate", "Football pitch design, green icing, Happy 10th Birthday Yaish"], instructions: "No nuts please.", collectionDetails: "My brother Ali will collect it." });
  order({ created: -1, collect: 1, hour: 10, customerId: 2, by: SALES, to: "RECEIVED", items: [[3, 4], [11, 12]] });
  order({ created: -2, collect: 1, hour: 17, customerId: 3, by: SALES, to: "CONFIRMED", items: [[5, 1], [13, 3]] });
  order({ created: -2, collect: 0, hour: 18, customerId: 4, by: SALES, to: "IN_PREPARATION", prepared: 1, items: [[1, 5], [14, 4]] });
  order({ created: -3, collect: 1, hour: 12, customerId: 1, by: SALES, to: "IN_PREPARATION", items: [[8, 1]], special: ["1 kg, round", "Red velvet", "Gold number 30 on top, cream frosting"], collectionDetails: "Customer will call before collecting." });
  order({ created: -2, collect: 0, hour: 16, customerId: 5, by: SALES, to: "READY_FOR_COLLECTION", items: [[9, 6], [1, 4]] });
  order({ created: -6, collect: -3, hour: 15, customerId: 2, by: SALES, to: "CANCELLED", items: [[6, 1]], cancelReason: "Customer phoned to cancel, event postponed" });
}

/** Writes off what is left of an expired batch. */
function writeOff(d: number, b: Batch) {
  const createdAt = at(d, 6, 10);
  const ing = INGREDIENTS[b.ingredientId - 1];
  const quantity = b.quantityRemaining;
  b.quantityRemaining = 0;
  const reason = `Expired batch ${b.batchNumber} written off`;
  moveIngredient(b.ingredientId, "WASTE", -quantity, ref("ADJ", createdAt), INVENTORY, createdAt, reason);
  audits.push({ userId: INVENTORY, action: "STOCK_ADJUSTED", entity: "Ingredient", entityId: b.ingredientId, details: `${ing[1]}: -${quantity} ${ing[2]} (waste). Reason: ${reason}`, createdAt });
}

function moveAdjust(d: number, ingredientId: number, type: "WASTE" | "ADJUSTMENT", quantity: number, reason: string) {
  const createdAt = at(d, 8, 58);
  const reference = ref("ADJ", createdAt);
  consume(ingredientId, -quantity, d, true);
  moveIngredient(ingredientId, type, quantity, reference, INVENTORY, createdAt, reason);
  const ing = INGREDIENTS[ingredientId - 1];
  audits.push({ userId: INVENTORY, action: "STOCK_ADJUSTED", entity: "Ingredient", entityId: ingredientId, details: `${ing[1]}: ${quantity} ${ing[2]} (${type === "WASTE" ? "waste" : "adjustment"}). Reason: ${reason}`, createdAt });
}

async function main() {
  simulate();
  // Check that the simulation is consistent before writing anything.
  for (const [id, q] of ingQty) {
    const inBatches = r3(batches.filter((b) => b.ingredientId === id).reduce((s, b) => s + b.quantityRemaining, 0));
    if (Math.abs(inBatches - q) > 0.001 || q < 0) throw new Error(`Seed error: ${INGREDIENTS[id - 1][1]} balance ${q} does not match batches ${inBatches}`);
  }
  for (const [id, q] of stock) if (q < 0) throw new Error(`Seed error: negative stock for ${PRODUCTS[id - 1][1]}`);

  // Empty the tables, children first, and restart the id counters.
  const tables = ["product_images", "audit_logs", "sale_items", "sales", "order_items", "customer_orders", "customers", "stock_movements", "production_ingredient_usage", "production_batches", "recipe_ingredients", "recipes", "ingredient_batches", "ingredient_deliveries", "ingredients", "suppliers", "products", "product_categories", "system_settings", "users"];
  await prisma.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 0");
  for (const t of tables) await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${t}\``);
  await prisma.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 1");

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  await prisma.user.createMany({ data: USERS.map(([username, fullName, role], i) => ({ id: i + 1, username, fullName, role, passwordHash, createdAt: at(-DAYS - 5, 9) })) });
  await prisma.systemSetting.createMany({ data: [{ key: "customer_access", value: "true" }, { key: "near_expiry_days", value: "3" }] });
  await prisma.productCategory.createMany({ data: CATEGORIES.map((name, i) => ({ id: i + 1, name })) });
  await prisma.product.createMany({
    data: [
      ...PRODUCTS.map((p, i) => ({ id: i + 1, code: p[0], name: p[1], categoryId: p[2], sellingPrice: p[3], description: p[4], stockQty: stock.get(i + 1)!, createdAt: at(-DAYS - 5, 9) })),
      { id: PRODUCTS.length + 1, code: "PS-005", name: "Almond Tart", categoryId: 3, sellingPrice: 45, description: "Shortcrust tart with almond cream. No longer produced.", stockQty: 0, isActive: false, createdAt: at(-DAYS - 5, 9) },
    ],
  });
  // Product photos: prisma/seed-images/<product code>.jpg (or .png, .webp), where a file exists.
  const imageDir = path.join(process.cwd(), "prisma", "seed-images");
  const imageFiles = fs.existsSync(imageDir) ? fs.readdirSync(imageDir) : [];
  const products = await prisma.product.findMany({ select: { id: true, code: true } });
  for (const product of products) {
    const file = imageFiles.find((f) => path.parse(f).name.toUpperCase() === product.code);
    if (!file) continue;
    const mimeType = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" }[path.extname(file).toLowerCase()];
    if (!mimeType) continue;
    await prisma.productImage.create({ data: { productId: product.id, mimeType, data: new Uint8Array(fs.readFileSync(path.join(imageDir, file))) } });
    await prisma.product.update({ where: { id: product.id }, data: { imageUpdatedAt: at(-DAYS - 5, 9) } });
  }
  await prisma.supplier.createMany({ data: SUPPLIERS.map(([name, contactPerson, phone, email, address], i) => ({ id: i + 1, name, contactPerson, phone, email, address })) });
  await prisma.ingredient.createMany({ data: INGREDIENTS.map(([code, name, unit, supplierId], i) => ({ id: i + 1, code, name, unit, supplierId, currentQty: ingQty.get(i + 1)!, reorderLevel: reorder(i + 1) })) });
  await prisma.recipe.createMany({ data: PRODUCTS.map((p, i) => ({ id: i + 1, productId: i + 1, name: `${p[1]} standard recipe`, standardYield: p[5], createdAt: at(-DAYS - 5, 9) })) });
  await prisma.recipeIngredient.createMany({ data: PRODUCTS.flatMap((p, i) => Object.entries(p[6]).map(([ing, quantity]) => ({ recipeId: i + 1, ingredientId: Number(ing), quantity }))) });
  await prisma.ingredientDelivery.createMany({ data: deliveries });
  await prisma.ingredientBatch.createMany({ data: batches });
  await prisma.productionBatch.createMany({ data: prodBatches });
  await prisma.productionIngredientUsage.createMany({ data: usages });
  await prisma.customer.createMany({
    data: [
      { id: 1, name: "Moosa Hameed", phone: "7771201" }, { id: 2, name: "Shifna Ali", phone: "7773412" }, { id: 3, name: "Yoosuf Waheed", phone: "9905521" },
      { id: 4, name: "Khadheeja Latheef", phone: "7788430" }, { id: 5, name: "Nashwa Saeed", phone: "9912076" },
      { id: 6, name: "Aminath Leena", phone: "7654321", email: "leena@example.com", userId: CUSTOMER_USER },
    ],
  });
  await prisma.customerOrder.createMany({ data: orders });
  await prisma.orderItem.createMany({ data: orderItems });
  await prisma.sale.createMany({ data: sales });
  await prisma.saleItem.createMany({ data: saleItems });
  await prisma.stockMovement.createMany({ data: movements });
  await prisma.auditLog.createMany({ data: [...audits].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()) });

  console.log(`Seeded ${deliveries.length} deliveries, ${prodBatches.length} production batches, ${sales.length} sales, ${orders.length} orders, ${movements.length} stock movements.`);
  console.log(`Demo accounts: ${USERS.map((u) => u[0]).join(", ")} (password ${DEMO_PASSWORD})`);
}

main().finally(() => prisma.$disconnect());
