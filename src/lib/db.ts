// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import { PrismaClient, Prisma } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

/** A transaction client. Every stock and order change runs inside one. */
export type Tx = Prisma.TransactionClient;

/**
 * Runs fn in one database transaction: all of it is saved or none of it. If two requests took the same new
 * reference number at the same moment (the unique key refuses the second) or MySQL reports a deadlock, nothing
 * was saved, so the whole transaction is run again after a short random pause, up to five times in all.
 */
export async function transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(fn);
    } catch (e) {
      const clash = e instanceof Prisma.PrismaClientKnownRequestError
        && (e.code === "P2034" || (e.code === "P2002" && String(e.meta?.target ?? "").includes("reference")));
      if (!clash || attempt === 5) throw e;
      await new Promise((resolve) => setTimeout(resolve, 20 + Math.random() * 60 * attempt));
    }
  }
}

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
