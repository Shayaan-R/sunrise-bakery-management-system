/**
 * Sample data for demonstrating and testing SBMS.
 * Run with: npm run db:seed   (this clears existing data first)
 * Every staff account uses the password: Bakery@123
 */
import { PrismaClient, Prisma, type Role, type OrderStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { receiveIngredientBatch, consumeIngredient, changeProductStock } from "../src/lib/stock";

const prisma = new PrismaClient();
const D = (n: number) => new Prisma.Decimal(n);

function daysFromNow(n: number, hour = 9, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, minute, 0, 0);
  return d;
}
/** A DATE value (UTC midnight) for the local calendar day n days from now. */
function dateOnly(n: number) {
  const d = daysFromNow(n, 12);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}
function dayCode(d: Date) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}
// Deterministic pseudo-random numbers so the demo data is the same on every run.
let seed = 42;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}
function randInt(min: number, max: number) {
  return Math.floor(rand() * (max - min + 1)) + min;
}

const RECIPES: [string, string, number, [string, number][]][] = [
  ["BR-001", "White loaf (batch of 20)", 20, [["ING-001", 10], ["ING-008", 0.2], ["ING-009", 0.2], ["ING-004", 0.3], ["ING-005", 0.4], ["ING-007", 1]]],
  ["BR-002", "Wholemeal loaf (batch of 20)", 20, [["ING-002", 10], ["ING-008", 0.2], ["ING-009", 0.2], ["ING-004", 0.2]]],
  ["BR-003", "Dinner rolls (12 packs)", 12, [["ING-001", 5], ["ING-007", 1.5], ["ING-005", 0.5], ["ING-008", 0.1], ["ING-004", 0.3]]],
  ["BR-004", "Garlic baguette (batch of 15)", 15, [["ING-001", 4], ["ING-016", 0.75], ["ING-008", 0.08], ["ING-009", 0.1]]],
  ["CK-001", "Chocolate fudge tray (24 slices)", 24, [["ING-003", 1.5], ["ING-004", 1.5], ["ING-005", 1], ["ING-006", 12], ["ING-010", 0.6]]],
  ["CK-002", "Vanilla sponge (4 cakes)", 4, [["ING-003", 1.2], ["ING-004", 1.2], ["ING-005", 1.2], ["ING-006", 16], ["ING-017", 0.03]]],
  ["CK-003", "Carrot cake tray (24 slices)", 24, [["ING-003", 1.5], ["ING-004", 1.2], ["ING-006", 10], ["ING-013", 2], ["ING-012", 1]]],
  ["PS-001", "Croissants (batch of 30)", 30, [["ING-003", 3], ["ING-005", 1.8], ["ING-007", 1], ["ING-008", 0.1], ["ING-004", 0.3]]],
  ["PS-002", "Chicken puffs (batch of 40)", 40, [["ING-003", 2.5], ["ING-005", 1.5], ["ING-014", 3]]],
  ["PS-003", "Apple danish (batch of 24)", 24, [["ING-003", 2], ["ING-005", 1.2], ["ING-015", 2.5], ["ING-004", 0.5], ["ING-006", 6]]],
  ["BS-001", "Choc chip cookies (20 packs)", 20, [["ING-003", 2.5], ["ING-005", 1.5], ["ING-004", 1.2], ["ING-011", 1.5], ["ING-006", 8]]],
  ["BS-002", "Shortbread (20 packs)", 20, [["ING-003", 3], ["ING-005", 2], ["ING-004", 1]]],
];
const DAILY: [string, number][] = [["BR-001", 20], ["BR-003", 12], ["PS-001", 30], ["PS-002", 40], ["CK-001", 24], ["BS-001", 20]];
const OCCASIONAL: [string, number][] = [["BR-002", 20], ["BR-004", 15], ["CK-002", 4], ["CK-003", 24], ["PS-003", 24], ["BS-002", 20]];

async function clear() {
  const tables = [
    "audit_logs", "sale_items", "sales", "order_items", "customer_orders", "customers",
    "stock_movements", "production_ingredient_usage", "production_batches", "recipe_ingredients",
    "recipes", "ingredient_batches", "ingredient_deliveries", "ingredients", "suppliers",
    "products", "product_categories", "users",
  ];
  await prisma.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 0");
  for (const t of tables) await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${t}\``);
  await prisma.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 1");
}

async function main() {
  await clear();
  const hash = await bcrypt.hash("Bakery@123", 10);

  // ---------- Users ----------
  const staff: [string, string, Role][] = [
    ["admin", "Aishath Nadha", "ADMIN"],
    ["manager", "Ibrahim Rasheed", "MANAGER"],
    ["baker", "Mohamed Shiyam", "PRODUCTION"],
    ["baker2", "Hawwa Leena", "PRODUCTION"],
    ["sales", "Fathimath Zuha", "SALES"],
    ["inventory", "Ali Naseem", "INVENTORY"],
  ];
  const users: Record<string, number> = {};
  for (const [username, fullName, role] of staff) {
    const u = await prisma.user.create({ data: { username, fullName, role, passwordHash: hash, email: `${username}@sunrisebakery.test` } });
    users[username] = u.id;
  }
  const custUser = await prisma.user.create({
    data: { username: "customer", fullName: "Mariyam Shifa", role: "CUSTOMER", passwordHash: hash, email: "shifa@example.test" },
  });

  // ---------- Categories & products ----------
  const cats: Record<string, number> = {};
  for (const [name, description] of [
    ["Bread", "Loaves, rolls and buns baked daily"],
    ["Cakes", "Ready-made cakes and slices"],
    ["Pastries", "Croissants, puffs and danishes"],
    ["Biscuits", "Cookies and biscuits"],
    ["Custom Cakes", "Made-to-order celebration cakes"],
  ]) {
    cats[name] = (await prisma.productCategory.create({ data: { name, description } })).id;
  }

  const productData: [string, string, string, string, number, boolean?][] = [
    ["BR-001", "White Sandwich Loaf", "Bread", "Soft white loaf, 800 g, sliced", 28],
    ["BR-002", "Wholemeal Loaf", "Bread", "Wholemeal flour loaf, 800 g", 32],
    ["BR-003", "Dinner Rolls (6 pack)", "Bread", "Soft milk rolls, pack of six", 22],
    ["BR-004", "Garlic Baguette", "Bread", "Crusty baguette with garlic butter", 25],
    ["CK-001", "Chocolate Fudge Slice", "Cakes", "Rich chocolate cake slice with fudge icing", 35],
    ["CK-002", "Vanilla Sponge Cake", "Cakes", "Whole 7-inch vanilla sponge with buttercream", 180],
    ["CK-003", "Carrot Cake Slice", "Cakes", "Spiced carrot cake with cream cheese frosting", 38],
    ["PS-001", "Butter Croissant", "Pastries", "Classic all-butter croissant", 18],
    ["PS-002", "Chicken Puff", "Pastries", "Puff pastry filled with spiced chicken", 15],
    ["PS-003", "Apple Danish", "Pastries", "Danish pastry with apple and cinnamon", 22],
    ["BS-001", "Chocolate Chip Cookies (pack)", "Biscuits", "Pack of eight cookies", 30],
    ["BS-002", "Butter Shortbread (pack)", "Biscuits", "Pack of ten shortbread fingers", 34],
    ["CC-001", "Custom Celebration Cake", "Custom Cakes", "Price per kg; design agreed with customer", 450, false],
    ["CC-002", "Custom Cupcake Box (12)", "Custom Cakes", "Twelve decorated cupcakes to order", 260, false],
  ];
  const products: Record<string, { id: number; price: number }> = {};
  for (const [code, name, cat, description, price, track] of productData) {
    const p = await prisma.product.create({
      data: { code, name, categoryId: cats[cat], description, sellingPrice: D(price), trackStock: track ?? true },
    });
    products[code] = { id: p.id, price };
  }
  await prisma.product.create({
    data: { code: "PS-004", name: "Cheese Twist", categoryId: cats["Pastries"], description: "Discontinued item", sellingPrice: D(14), isActive: false },
  });

  // ---------- Suppliers ----------
  const supplierData: [string, string, string, string][] = [
    ["Island Flour Mills", "Ahmed Faiz", "+960 330 1122", "orders@islandflour.test"],
    ["Fresh Dairy Maldives", "Sana Ali", "+960 331 4455", "sales@freshdairy.test"],
    ["Ocean Wholesale Traders", "Hussain Nizar", "+960 332 7788", "info@oceanwholesale.test"],
    ["Sweet Supplies Pvt Ltd", "Nisha Rauf", "+960 333 9900", "hello@sweetsupplies.test"],
  ];
  const sup: Record<string, number> = {};
  for (const [name, contactPerson, phone, email] of supplierData) {
    sup[name] = (await prisma.supplier.create({ data: { name, contactPerson, phone, email, address: "Male', Maldives" } })).id;
  }

  // ---------- Ingredients ----------
  const ingData: [string, string, string, number, string][] = [
    ["ING-001", "Bread Flour", "kg", 40, "Island Flour Mills"],
    ["ING-002", "Wholemeal Flour", "kg", 15, "Island Flour Mills"],
    ["ING-003", "Plain Flour", "kg", 25, "Island Flour Mills"],
    ["ING-004", "Caster Sugar", "kg", 20, "Sweet Supplies Pvt Ltd"],
    ["ING-005", "Unsalted Butter", "kg", 15, "Fresh Dairy Maldives"],
    ["ING-006", "Eggs", "pcs", 120, "Ocean Wholesale Traders"],
    ["ING-007", "Fresh Milk", "L", 20, "Fresh Dairy Maldives"],
    ["ING-008", "Dry Yeast", "kg", 2, "Island Flour Mills"],
    ["ING-009", "Salt", "kg", 3, "Ocean Wholesale Traders"],
    ["ING-010", "Cocoa Powder", "kg", 4, "Sweet Supplies Pvt Ltd"],
    ["ING-011", "Chocolate Chips", "kg", 5, "Sweet Supplies Pvt Ltd"],
    ["ING-012", "Cream Cheese", "kg", 4, "Fresh Dairy Maldives"],
    ["ING-013", "Carrots", "kg", 5, "Ocean Wholesale Traders"],
    ["ING-014", "Chicken (cooked, diced)", "kg", 6, "Ocean Wholesale Traders"],
    ["ING-015", "Apples", "kg", 5, "Ocean Wholesale Traders"],
    ["ING-016", "Garlic Butter", "kg", 2, "Fresh Dairy Maldives"],
    ["ING-017", "Vanilla Extract", "L", 0.5, "Sweet Supplies Pvt Ltd"],
  ];
  const ing: Record<string, number> = {};
  for (const [code, name, unit, reorder, s] of ingData) {
    ing[code] = (await prisma.ingredient.create({ data: { code, name, unit, reorderLevel: D(reorder), supplierId: sup[s] } })).id;
  }

  // ---------- Opening stock ----------
  // Work out how much each ingredient the last 14 days of production will use, and receive that
  // as an older "opening stock" batch (expiring first, so it is used up first). Later deliveries
  // then determine today's stock levels, including deliberate low-stock and near-expiry cases.
  const usage: Record<string, number> = {};
  for (let day = -14; day <= -1; day++) {
    const plan = [...DAILY, ...OCCASIONAL.filter((_, i) => (day + i) % 3 === 0)];
    for (const [pcode, planned] of plan) {
      const r = RECIPES.find((x) => x[0] === pcode)!;
      for (const [c, q] of r[3]) usage[c] = (usage[c] ?? 0) + Math.round(q * (planned / r[2]) * 1000) / 1000;
    }
  }
  const bySupplier = new Map<string, [string, number, number | null][]>();
  for (const [code, , , , s] of ingData) {
    if (!usage[code]) continue;
    const list = bySupplier.get(s) ?? [];
    list.push([code, Math.round(usage[code] * 1000) / 1000, -5]);
    bySupplier.set(s, list);
  }

  // ---------- Deliveries (stock receipts with batches & expiry dates) ----------
  // [ingredient code, qty, expiry days from now (null = no expiry)]
  const deliveries: { supplier: string; daysAgo: number; lines: [string, number, number | null][] }[] = [
    ...[...bySupplier].map(([supplier, lines]) => ({ supplier, daysAgo: 45, lines })),
    { supplier: "Island Flour Mills", daysAgo: 40, lines: [["ING-001", 150, 120], ["ING-002", 50, 110], ["ING-003", 80, 130], ["ING-008", 1.5, 200], ["ING-009", 10, null]] },
    { supplier: "Sweet Supplies Pvt Ltd", daysAgo: 35, lines: [["ING-004", 60, 300], ["ING-010", 3, 250], ["ING-011", 14, 180], ["ING-017", 2, 400]] },
    { supplier: "Fresh Dairy Maldives", daysAgo: 20, lines: [["ING-005", 30, 25], ["ING-007", 25, -2], ["ING-012", 8, 4], ["ING-016", 2, 20]] },
    { supplier: "Ocean Wholesale Traders", daysAgo: 10, lines: [["ING-006", 360, 12], ["ING-013", 12, 5], ["ING-014", 10, 3], ["ING-015", 12, 9]] },
    { supplier: "Fresh Dairy Maldives", daysAgo: 3, lines: [["ING-007", 30, 6], ["ING-005", 20, 40]] },
    { supplier: "Island Flour Mills", daysAgo: 2, lines: [["ING-001", 60, 150]] },
  ];
  const delSeq: Record<string, number> = {};
  for (const d of deliveries) {
    const when = daysFromNow(-d.daysAgo, 8);
    const code = dayCode(when);
    delSeq[code] = (delSeq[code] ?? 0) + 1;
    const reference = `DEL-${code}-${String(delSeq[code]).padStart(4, "0")}`;
    await prisma.$transaction(async (tx) => {
      const delivery = await tx.ingredientDelivery.create({
        data: { reference, supplierId: sup[d.supplier], deliveryDate: dateOnly(-d.daysAgo), receivedById: users.inventory, notes: "Checked and stored" },
      });
      let i = 1;
      for (const [code2, q, exp] of d.lines) {
        await receiveIngredientBatch(tx, {
          ingredientId: ing[code2], deliveryId: delivery.id, batchNumber: `${code2.slice(4)}-${code}-${i++}`,
          quantity: q, expiryDate: exp === null ? null : dateOnly(exp), reference, userId: users.inventory,
        });
      }
    });
  }
  // Backdate delivery stock movements to their delivery dates for realistic history.
  await prisma.$executeRawUnsafe(
    "UPDATE stock_movements sm JOIN ingredient_deliveries d ON sm.reference = d.reference SET sm.created_at = d.delivery_date + INTERVAL 3 HOUR",
  );

  // ---------- Recipes ----------
  // [product, name, yield, [[ingredient, qty]]]
  const recipes: Record<string, number> = {};
  for (const [pcode, name, yieldQty, lines] of RECIPES) {
    const r = await prisma.recipe.create({
      data: {
        productId: products[pcode].id, name, standardYield: yieldQty,
        instructions: "Follow standard bakery method sheet.",
        ingredients: { create: lines.map(([c, q]) => ({ ingredientId: ing[c], quantity: D(q) })) },
      },
    });
    recipes[pcode] = r.id;
  }

  // ---------- Completed production over the last 14 days ----------
  const pbSeq: Record<string, number> = {};
  for (let day = -14; day <= -1; day++) {
    const when = daysFromNow(day, 6);
    const plan = [...DAILY, ...OCCASIONAL.filter((_, i) => (day + i) % 3 === 0)];
    for (const [pcode, planned] of plan) {
      const code = dayCode(when);
      pbSeq[code] = (pbSeq[code] ?? 0) + 1;
      const batchCode = `PB-${code}-${String(pbSeq[code]).padStart(4, "0")}`;
      const actual = Math.max(0, planned - randInt(0, Math.ceil(planned * 0.12)));
      const waste = randInt(0, Math.ceil(planned * 0.08));
      await prisma.$transaction(async (tx) => {
        const batch = await tx.productionBatch.create({
          data: {
            batchCode, productId: products[pcode].id, recipeId: recipes[pcode], plannedQty: planned, actualQty: actual, wasteQty: waste,
            productionDate: dateOnly(day), responsibleId: day % 2 === 0 ? users.baker : users.baker2, status: "COMPLETED", completedAt: when,
          },
        });
        const recipe = await tx.recipe.findUniqueOrThrow({ where: { id: recipes[pcode] }, include: { ingredients: true } });
        for (const ri of recipe.ingredients) {
          const need = Math.round(Number(ri.quantity) * (planned / recipe.standardYield) * 1000) / 1000;
          const allocations = await consumeIngredient(tx, {
            ingredientId: ri.ingredientId, quantity: need, movementType: "PRODUCTION_USE", reference: batchCode, userId: batch.responsibleId, allowExpired: true,
          });
          for (const a of allocations) {
            await tx.productionIngredientUsage.create({
              data: { productionBatchId: batch.id, ingredientId: ri.ingredientId, ingredientBatchId: a.batchId, quantityUsed: D(a.quantity) },
            });
          }
        }
        const good = actual - waste;
        if (good > 0) await changeProductStock(tx, { productId: products[pcode].id, delta: good, movementType: "PRODUCTION_OUTPUT", reference: batchCode, userId: batch.responsibleId });
      });
      await prisma.$executeRawUnsafe(`UPDATE stock_movements SET created_at = ? WHERE reference = ?`, when, batchCode);
    }
  }

  // ---------- Today's production plan ----------
  const today = daysFromNow(0, 6);
  for (const [pcode, planned, status] of [
    ["BR-001", 40, "PLANNED"], ["PS-001", 60, "PLANNED"], ["CK-003", 24, "IN_PROGRESS"], ["BR-004", 60, "PLANNED"],
  ] as [string, number, "PLANNED" | "IN_PROGRESS"][]) {
    const code = dayCode(today);
    pbSeq[code] = (pbSeq[code] ?? 0) + 1;
    await prisma.productionBatch.create({
      data: {
        batchCode: `PB-${code}-${String(pbSeq[code]).padStart(4, "0")}`, productId: products[pcode].id, recipeId: recipes[pcode],
        plannedQty: planned, productionDate: dateOnly(0), responsibleId: users.baker, status,
        notes: pcode === "BR-004" ? "Large order for weekend event" : undefined,
      },
    });
  }

  // ---------- Counter sales over the last 60 days ----------
  const sellable = ["BR-001", "BR-002", "BR-003", "BR-004", "CK-001", "CK-003", "PS-001", "PS-002", "PS-003", "BS-001", "BS-002", "CK-002"];
  const popularity = [9, 3, 6, 3, 7, 4, 10, 9, 4, 5, 3, 1];
  const weighted = sellable.flatMap((c, i) => Array(popularity[i]).fill(c) as string[]);
  const methods = ["CASH", "CASH", "CARD", "CARD", "BANK_TRANSFER"] as const;
  for (let day = -60; day <= 0; day++) {
    const count = day === 0 ? 12 : randInt(22, 30);
    for (let n = 0; n < count; n++) {
      const when = daysFromNow(day, randInt(7, 19), randInt(0, 59));
      if (when > new Date()) continue;
      const lines = new Map<string, number>();
      for (let k = 0; k < randInt(1, 3); k++) {
        const c = weighted[randInt(0, weighted.length - 1)];
        lines.set(c, (lines.get(c) ?? 0) + randInt(1, 3));
      }
      const code = dayCode(when);
      const ref = `SAL-${code}-${String(n + 1).padStart(4, "0")}`;
      const items = [...lines].map(([c, q]) => ({ productId: products[c].id, quantity: q, unitPrice: D(products[c].price) }));
      const total = items.reduce((s, i) => s + Number(i.unitPrice) * i.quantity, 0);
      await prisma.sale.create({
        data: { reference: ref, saleDate: when, staffId: users.sales, total: D(total), paymentMethod: methods[randInt(0, 4)], items: { create: items } },
      });
    }
  }
  // Recent counter sales (last 14 days) reduce product stock so availability is realistic.
  const recentSales = await prisma.saleItem.findMany({
    where: { sale: { saleDate: { gte: daysFromNow(-14, 0) } } },
    include: { sale: true },
    orderBy: { sale: { saleDate: "asc" } },
  });
  for (const si of recentSales) {
    await prisma.$transaction(async (tx) => {
      const p = await tx.product.findUniqueOrThrow({ where: { id: si.productId } });
      const take = Math.min(p.stockQty, si.quantity);
      if (take > 0) await changeProductStock(tx, { productId: si.productId, delta: -take, movementType: "SALE", reference: si.sale.reference, userId: users.sales });
    });
    await prisma.$executeRawUnsafe(`UPDATE stock_movements SET created_at = ? WHERE reference = ? AND product_id = ?`, si.sale.saleDate, si.sale.reference, si.productId);
  }
  // Waste of unsold stock at end of each day is recorded as product waste for the last few days.
  for (const [pcode, q, d] of [["PS-002", 4, -3], ["BR-001", 2, -2], ["CK-001", 3, -1]] as [string, number, number][]) {
    const p = await prisma.product.findUniqueOrThrow({ where: { id: products[pcode].id } });
    if (p.stockQty < q) continue;
    await prisma.$transaction((tx) =>
      changeProductStock(tx, { productId: products[pcode].id, delta: -q, movementType: "WASTE", reference: "END-OF-DAY", reason: "Unsold items past display life", userId: users.manager }),
    );
    await prisma.$executeRawUnsafe(`UPDATE stock_movements SET created_at = ? WHERE reference = 'END-OF-DAY' AND product_id = ?`, daysFromNow(d, 20), products[pcode].id);
  }

  // ---------- Customers & orders ----------
  const shifa = await prisma.customer.create({ data: { fullName: "Mariyam Shifa", phone: "+960 777 1234", email: "shifa@example.test", userId: custUser.id } });
  const custs = [shifa.id];
  for (const [fullName, phone] of [["Ahmed Imran", "+960 778 2345"], ["Aminath Rifa", "+960 779 3456"], ["Hassan Zahir", "+960 760 4567"], ["Sunset Café", "+960 300 5566"]]) {
    custs.push((await prisma.customer.create({ data: { fullName, phone } })).id);
  }
  type O = { c: number; days: number; hour: number; status: OrderStatus; items: [string, number][]; special?: Partial<Prisma.CustomerOrderCreateInput>; prep?: boolean; cancel?: string };
  const orders: O[] = [
    { c: 1, days: -6, hour: 10, status: "COLLECTED", items: [["BR-001", 10], ["PS-002", 20]], prep: true },
    { c: 4, days: -4, hour: 7, status: "COLLECTED", items: [["PS-001", 30], ["CK-001", 12]], prep: true },
    { c: 2, days: -2, hour: 15, status: "CANCELLED", items: [["CK-002", 1]], cancel: "Customer changed event date" },
    { c: 0, days: 0, hour: 17, status: "READY_FOR_COLLECTION", items: [["BR-003", 2], ["BS-001", 2]], prep: true },
    { c: 3, days: 1, hour: 11, status: "IN_PREPARATION", items: [["PS-002", 25]] },
    { c: 4, days: 1, hour: 7, status: "CONFIRMED", items: [["PS-001", 40], ["PS-003", 20]] },
    {
      c: 0, days: 3, hour: 16, status: "CONFIRMED", items: [["CC-001", 2]],
      special: { isSpecial: true, cakeSize: "2 kg, round, two tiers", flavour: "Chocolate with salted caramel", designNotes: "Pastel blue, gold lettering 'Happy 30th Zara', fresh flowers on top", specialInstructions: "No nuts. Candles to be included.", collectionDetails: "Collect from counter; customer will bring cake box" },
    },
    {
      c: 2, days: 5, hour: 10, status: "RECEIVED", items: [["CC-002", 2]],
      special: { isSpecial: true, cakeSize: "24 standard cupcakes", flavour: "Vanilla and red velvet", designNotes: "Pink and white swirl, unicorn toppers", specialInstructions: "Birthday party for 6-year-old", collectionDetails: "Collection 10:00, side entrance" },
    },
    { c: 1, days: 2, hour: 9, status: "RECEIVED", items: [["BR-002", 5], ["BS-002", 4]] },
  ];
  const ordSeq: Record<string, number> = {};
  for (const o of orders) {
    const orderDate = daysFromNow(Math.min(o.days, 0) - 2, 10);
    const code = dayCode(orderDate);
    ordSeq[code] = (ordSeq[code] ?? 0) + 1;
    const reference = `ORD-${code}-${String(ordSeq[code]).padStart(4, "0")}`;
    const items = o.items.map(([c, q]) => ({ productId: products[c].id, quantity: q, unitPrice: D(products[c].price) }));
    const total = items.reduce((s, i) => s + Number(i.unitPrice) * i.quantity, 0);
    const created = await prisma.customerOrder.create({
      data: {
        reference, customerId: custs[o.c], orderDate, collectionAt: daysFromNow(o.days, o.hour), totalCost: D(total), status: o.status,
        preparationConfirmed: !!o.prep, cancellationReason: o.cancel, createdById: o.c === 0 ? null : users.sales,
        ...(o.special as object), items: { create: items },
      },
    });
    // Order history for the audit trail: creation plus each status step reached.
    const actor = o.c === 0 ? custUser.id : users.sales;
    await prisma.auditLog.create({ data: { userId: actor, action: "ORDER_CREATED", entity: "CustomerOrder", entityId: String(created.id), details: JSON.stringify({ reference, total: total.toFixed(2) }), createdAt: orderDate } });
    const flow = ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION", "COLLECTED"];
    const reached = o.status === "CANCELLED" ? 1 : flow.indexOf(o.status);
    for (let i = 1; i <= reached; i++) {
      if (flow[i] === "READY_FOR_COLLECTION") await prisma.auditLog.create({ data: { userId: users.baker, action: "ORDER_PREPARED", entity: "CustomerOrder", entityId: String(created.id), details: JSON.stringify({ reference }), createdAt: new Date(orderDate.getTime() + i * 3600e3 - 600e3) } });
      await prisma.auditLog.create({ data: { userId: users.sales, action: "ORDER_STATUS", entity: "CustomerOrder", entityId: String(created.id), details: JSON.stringify({ reference, from: flow[i - 1], to: flow[i] }), createdAt: new Date(orderDate.getTime() + i * 3600e3) } });
    }
  }

  // ---------- A few stock adjustments & audit entries ----------
  await prisma.$transaction(async (tx) => {
    await consumeIngredient(tx, { ingredientId: ing["ING-006"], quantity: 12, movementType: "ADJUSTMENT", reference: "ADJ", reason: "Broken eggs found during stock count", userId: users.inventory, allowExpired: true });
    await tx.auditLog.create({ data: { userId: users.inventory, action: "STOCK_ADJUSTMENT", entity: "Ingredient", entityId: String(ing["ING-006"]), details: JSON.stringify({ change: -12, reason: "Broken eggs found during stock count" }) } });
    await tx.auditLog.create({ data: { userId: users.manager, action: "PRICE_CHANGE", entity: "Product", entityId: String(products["PS-001"].id), details: JSON.stringify({ code: "PS-001", from: "16.00", to: "18.00" }) } });
    const cancelled = await tx.customerOrder.findFirstOrThrow({ where: { status: "CANCELLED" } });
    await tx.auditLog.create({ data: { userId: users.manager, action: "ORDER_CANCELLED", entity: "CustomerOrder", entityId: String(cancelled.id), details: JSON.stringify({ reference: cancelled.reference, reason: cancelled.cancellationReason }) } });
  });

  console.log("Seed complete. Staff logins: admin, manager, baker, sales, inventory | customer login: customer | password: Bakery@123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
