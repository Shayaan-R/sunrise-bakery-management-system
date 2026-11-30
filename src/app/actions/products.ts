"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { run, RuleError, type ActionResult } from "@/lib/action";
import { changeProductStock } from "@/lib/stock";
import { Prisma } from "@prisma/client";

const productSchema = z.object({
  id: z.coerce.number().int().optional(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z]{2,4}-\d{3,5}$/, "Product code must look like BR-001 (letters, dash, digits)."),
  name: z.string().trim().min(2, "Enter a product name.").max(100),
  categoryId: z.coerce.number({ error: "Choose a category." }).int().positive("Choose a category."),
  description: z.string().trim().max(1000).optional(),
  sellingPrice: z.coerce.number({ error: "Enter a valid selling price." }).positive("Selling price must be greater than zero.").max(100000, "Selling price is too large."),
  trackStock: z.string().optional(),
  isActive: z.string().optional(),
});

export async function saveProduct(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("products.manage");
    const raw = Object.fromEntries(fd);
    const d = productSchema.parse({ ...raw, id: raw.id || undefined });
    const price = new Prisma.Decimal(d.sellingPrice.toFixed(2));
    const data = {
      code: d.code,
      name: d.name,
      categoryId: d.categoryId,
      description: d.description || null,
      sellingPrice: price,
      trackStock: d.trackStock === "on",
      isActive: d.isActive === "on",
    };
    const id = await prisma.$transaction(async (tx) => {
      if (!d.id) {
        const p = await tx.product.create({ data });
        await audit(tx, user.id, "PRODUCT_CREATED", "Product", p.id, { code: p.code, price: price.toFixed(2) });
        return p.id;
      }
      const before = await tx.product.findUnique({ where: { id: d.id } });
      if (!before) throw new RuleError("Product not found.");
      const priceChanged = !before.sellingPrice.equals(price);
      if (priceChanged && !can(user.role, "products.changePrice")) throw new RuleError("You are not authorised to change product prices.");
      await tx.product.update({ where: { id: d.id }, data });
      if (priceChanged) {
        await audit(tx, user.id, "PRICE_CHANGE", "Product", d.id, { code: d.code, from: before.sellingPrice.toFixed(2), to: price.toFixed(2) });
      }
      if (before.isActive !== data.isActive) {
        await audit(tx, user.id, data.isActive ? "PRODUCT_ACTIVATED" : "PRODUCT_DEACTIVATED", "Product", d.id, { code: d.code });
      }
      return d.id;
    });
    revalidatePath("/products");
    return { ok: true, message: d.id ? "Product updated." : "Product added to the catalogue.", id };
  });
}

export async function setProductActive(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("products.manage");
    const id = Number(fd.get("id"));
    const active = fd.get("active") === "1";
    await prisma.$transaction(async (tx) => {
      const p = await tx.product.update({ where: { id }, data: { isActive: active } });
      await audit(tx, user.id, active ? "PRODUCT_ACTIVATED" : "PRODUCT_DEACTIVATED", "Product", id, { code: p.code });
    });
    revalidatePath("/products");
    revalidatePath(`/products/${id}`);
    return { ok: true, message: active ? "Product reactivated." : "Product deactivated. It will no longer appear for sale." };
  });
}

const categorySchema = z.object({
  name: z.string().trim().min(2, "Enter a category name.").max(60),
  description: z.string().trim().max(255).optional(),
});

export async function addCategory(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    await authorize("products.manage");
    const d = categorySchema.parse(Object.fromEntries(fd));
    await prisma.productCategory.create({ data: { name: d.name, description: d.description || null } });
    revalidatePath("/products");
    return { ok: true, message: `Category "${d.name}" added.` };
  });
}

const wasteSchema = z.object({
  id: z.coerce.number().int(),
  quantity: z.coerce.number({ error: "Enter a quantity." }).int("Quantity must be a whole number.").positive("Quantity must be greater than zero."),
  reason: z.string().trim().min(3, "Give a reason for the waste."),
});

/** Records unsold or damaged finished products as waste. */
export async function recordProductWaste(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("stock.adjust");
    const d = wasteSchema.parse(Object.fromEntries(fd));
    await prisma.$transaction(async (tx) => {
      const p = await changeProductStock(tx, { productId: d.id, delta: -d.quantity, movementType: "WASTE", reference: "WASTE", reason: d.reason, userId: user.id });
      await audit(tx, user.id, "PRODUCT_WASTE", "Product", d.id, { code: p.code, quantity: d.quantity, reason: d.reason });
    });
    revalidatePath(`/products/${d.id}`);
    return { ok: true, message: `${d.quantity} unit(s) recorded as waste.` };
  });
}
