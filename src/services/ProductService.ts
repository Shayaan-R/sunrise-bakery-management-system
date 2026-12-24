// Module owner: Ismail Firushan Mohamed (25050143). Practice project, written with AI assistance.
import { z } from "zod";
import type { MovementType } from "@prisma/client";
import { nextReference, prisma, transaction, type Tx } from "@/lib/db";
import { assertCan, type Actor } from "@/lib/auth";
import { RuleError, money } from "@/lib/utils";
import { AdminService } from "./AdminService";

const optionalId = z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().optional());

/** Product photos: JPEG, PNG or WebP up to 2 MB. An empty file input means "keep the current photo". */
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const imageSchema = z.preprocess(
  (v) => (v instanceof File && v.size > 0 ? v : undefined),
  z.instanceof(File)
    .refine((f) => IMAGE_TYPES.includes(f.type), "The photo must be a JPEG, PNG or WebP image.")
    .refine((f) => f.size <= MAX_IMAGE_BYTES, "The photo must be 2 MB or smaller.")
    .optional(),
);

const productSchema = z.object({
  id: optionalId,
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/, "Product code must be 2 to 20 letters, numbers or dashes."),
  name: z.string().trim().min(2, "Enter the product name.").max(100),
  categoryId: z.coerce.number({ error: "Choose a category." }).int().positive("Choose a category."),
  description: z.string().trim().min(1, "Enter a description.").max(500),
  sellingPrice: z.coerce.number({ error: "Enter the selling price." }).positive("Selling price must be greater than zero.").max(99999, "Selling price is too large."),
  image: imageSchema,
  removeImage: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
});

const writeOffSchema = z.object({
  productId: z.coerce.number().int().positive(),
  quantity: z.coerce.number({ error: "Enter the quantity to write off." }).int("Quantity must be a whole number.").positive("Quantity must be at least 1.").max(100000),
  reason: z.string().trim().min(3, "Enter the reason, for example Unsold at closing.").max(255),
});

const categorySchema = z.object({ id: optionalId, name: z.string().trim().min(2, "Enter the category name.").max(50) });

/** Finished stock at or below this number is shown as "Low stock" in the catalogue. */
export const LOW_PRODUCT_STOCK = 5;

/** Product catalogue: products, categories, prices and finished-product stock. */
export class ProductService {
  /** Availability label shown in the catalogue, the counter and the customer shop. */
  static availability(p: { isActive: boolean; stockQty: number }) {
    if (!p.isActive) return "Inactive";
    if (p.stockQty <= 0) return "Out of stock";
    return p.stockQty <= LOW_PRODUCT_STOCK ? "Low stock" : "In stock";
  }

  static async saveCategory(actor: Actor, input: unknown) {
    assertCan(actor, "products.manage");
    const d = categorySchema.parse(input);
    const clash = await prisma.productCategory.findUnique({ where: { name: d.name } });
    if (clash && clash.id !== d.id) throw new RuleError("A category with that name already exists.");
    if (d.id) await prisma.productCategory.update({ where: { id: d.id }, data: { name: d.name } });
    else await prisma.productCategory.create({ data: { name: d.name } });
  }

  /**
   * Adds or updates a product, and its photo when one is uploaded or removed.
   * A price change needs its own permission and is written to the audit log.
   */
  static async saveProduct(actor: Actor, input: unknown) {
    assertCan(actor, "products.manage");
    const d = productSchema.parse(input);
    const image = d.image ? { mimeType: d.image.type, data: new Uint8Array(await d.image.arrayBuffer()) } : null;
    await transaction(async (tx) => {
      const clash = await tx.product.findUnique({ where: { code: d.code } });
      if (clash && clash.id !== d.id) throw new RuleError(`Product code ${d.code} is already used by ${clash.name}. Codes must be unique.`);
      const data = { code: d.code, name: d.name, categoryId: d.categoryId, description: d.description, sellingPrice: d.sellingPrice };
      let productId = d.id;
      if (!productId) {
        productId = (await tx.product.create({ data })).id;
      } else {
        const before = await tx.product.findUniqueOrThrow({ where: { id: productId } });
        await tx.product.update({ where: { id: productId }, data });
        if (Number(before.sellingPrice) !== d.sellingPrice) {
          assertCan(actor, "products.changePrice");
          await AdminService.audit(tx, actor, "PRICE_CHANGED", "Product", productId, `${before.code} ${before.name}: ${money(before.sellingPrice)} to ${money(d.sellingPrice)}`);
        }
      }
      if (image) {
        await tx.productImage.upsert({ where: { productId }, create: { productId, ...image }, update: image });
        await tx.product.update({ where: { id: productId }, data: { imageUpdatedAt: new Date() } });
      } else if (d.removeImage) {
        await tx.productImage.deleteMany({ where: { productId } });
        await tx.product.update({ where: { id: productId }, data: { imageUpdatedAt: null } });
      }
    });
  }

  /** Deactivated products stay in the records but cannot be sold, ordered or planned. */
  static async setActive(actor: Actor, productId: number, isActive: boolean) {
    assertCan(actor, "products.manage");
    await prisma.product.update({ where: { id: productId }, data: { isActive } });
  }

  /**
   * Writes off finished products that can no longer be sold (unsold at closing, damaged, dropped).
   * Recorded as a WASTE stock movement with the reason, and in the audit log. Returns the reference.
   */
  static async writeOff(actor: Actor, input: unknown) {
    assertCan(actor, "products.writeOff");
    const d = writeOffSchema.parse(input);
    return transaction(async (tx) => {
      const product = await tx.product.findUniqueOrThrow({ where: { id: d.productId } });
      const reference = await nextReference(tx, "WO");
      await ProductService.changeStock(tx, actor, { productId: product.id, delta: -d.quantity, type: "WASTE", reference, reason: d.reason });
      await AdminService.audit(tx, actor, "STOCK_WRITTEN_OFF", "Product", product.id, `${product.code} ${product.name}: -${d.quantity} written off. Reason: ${d.reason}`);
      return reference;
    });
  }

  /** The only place finished-product stock changes. Refuses to go below zero and records the movement. */
  static async changeStock(tx: Tx, actor: Actor, args: { productId: number; delta: number; type: MovementType; reference: string; reason?: string }) {
    // The check and the change are one UPDATE, so two tills selling the last item at the same moment cannot both
    // succeed: the database runs the second UPDATE after the first commits and then finds too little stock.
    const changed = await tx.product.updateMany({
      where: { id: args.productId, ...(args.delta < 0 ? { stockQty: { gte: -args.delta } } : {}) },
      data: { stockQty: { increment: args.delta } },
    });
    const updated = await tx.product.findUniqueOrThrow({ where: { id: args.productId } });
    if (changed.count === 0) {
      throw new RuleError(`Not enough ${updated.name} in stock: ${-args.delta} needed, ${updated.stockQty} available.`);
    }
    await tx.stockMovement.create({
      data: { productId: args.productId, type: args.type, quantity: args.delta, balanceAfter: updated.stockQty, reference: args.reference, reason: args.reason, userId: actor.id },
    });
  }
}
