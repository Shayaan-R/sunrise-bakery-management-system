import { PrismaClient, Prisma } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

/** A transaction client. Every stock and order change runs inside one. */
export type Tx = Prisma.TransactionClient;

/** Next reference for the day, for example ORD-20261201-0003. Call inside a transaction. */
export async function nextReference(tx: Tx, prefix: "ORD" | "SALE" | "DEL" | "PB" | "ADJ" | "WO") {
  const n = new Date();
  const day = `${n.getFullYear()}${String(n.getMonth() + 1).padStart(2, "0")}${String(n.getDate()).padStart(2, "0")}`;
  const start = `${prefix}-${day}-`;
  const where = { reference: { startsWith: start } };
  const order = { reference: "desc" } as const;
  const last =
    prefix === "ORD" ? await tx.customerOrder.findFirst({ where, orderBy: order })
    : prefix === "SALE" ? await tx.sale.findFirst({ where, orderBy: order })
    : prefix === "DEL" ? await tx.ingredientDelivery.findFirst({ where, orderBy: order })
    : prefix === "PB" ? await tx.productionBatch.findFirst({ where, orderBy: order })
    : await tx.stockMovement.findFirst({ where, orderBy: order });
  const next = last ? Number(last.reference.slice(start.length)) + 1 : 1;
  return `${start}${String(next).padStart(4, "0")}`;
}
