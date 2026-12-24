// Module owner: Ismail Firushan Mohamed (25050143). Practice project, written with AI assistance.
import { z } from "zod";
import { nextReference, transaction } from "@/lib/db";
import { assertCan, type Actor } from "@/lib/auth";
import { RuleError } from "@/lib/utils";
import { ProductService } from "./ProductService";

const saleSchema = z.object({
  paymentMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER"], { error: "Choose a payment method." }),
  lines: z.array(z.object({
    productId: z.coerce.number({ error: "Choose a product on every line." }).int().positive("Choose a product on every line."),
    quantity: z.coerce.number({ error: "Enter a quantity on every line." }).int("Quantities must be whole numbers.").positive("Quantities must be at least 1.").max(1000, "Quantity is too large."),
  })).min(1, "Add at least one product to the sale."),
});

/** Counter sales. The payment method is only recorded for reports; no payment is processed. */
export class SalesService {
  /** Saves a sale and takes the products out of stock in one transaction. */
  static async recordSale(actor: Actor, input: unknown) {
    assertCan(actor, "sales.record");
    const d = saleSchema.parse(input);
    if (new Set(d.lines.map((l) => l.productId)).size !== d.lines.length) throw new RuleError("Each product can appear only once in a sale. Increase the quantity instead.");
    return transaction(async (tx) => {
      const products = await tx.product.findMany({ where: { id: { in: d.lines.map((l) => l.productId) } } });
      const items = d.lines.map((line) => {
        const product = products.find((p) => p.id === line.productId);
        if (!product?.isActive) throw new RuleError("One of the chosen products is not available for sale.");
        return { productId: product.id, quantity: line.quantity, unitPrice: product.sellingPrice };
      });
      const total = items.reduce((sum, i) => sum + Number(i.unitPrice) * i.quantity, 0);
      const reference = await nextReference(tx, "SALE");
      const sale = await tx.sale.create({ data: { reference, staffId: actor.id, total, paymentMethod: d.paymentMethod, items: { create: items } } });
      for (const item of items) await ProductService.changeStock(tx, actor, { productId: item.productId, delta: -item.quantity, type: "SALE", reference });
      return sale;
    });
  }
}
