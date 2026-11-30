"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { run, RuleError, type ActionResult } from "@/lib/action";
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
      if (!d.id) return (await tx.product.create({ data })).id;
      const before = await tx.product.findUnique({ where: { id: d.id } });
      if (!before) throw new RuleError("Product not found.");
      const priceChanged = !before.sellingPrice.equals(price);
      if (priceChanged && !can(user.role, "products.changePrice")) throw new RuleError("You are not authorised to change product prices.");
      await tx.product.update({ where: { id: d.id }, data });
      // Auditability: price changes are recorded with the user and time.
      if (priceChanged) {
        await audit(tx, user.id, "PRICE_CHANGE", "Product", d.id, { code: d.code, from: before.sellingPrice.toFixed(2), to: price.toFixed(2) });
      }
      return d.id;
    });
    revalidatePath("/products");
    return { ok: true, message: d.id ? "Product updated." : "Product added to the catalogue.", id };
  });
}

export async function setProductActive(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    await authorize("products.manage");
    const id = Number(fd.get("id"));
    const active = fd.get("active") === "1";
    await prisma.product.update({ where: { id }, data: { isActive: active } });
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

