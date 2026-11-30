import type { Prisma } from "@prisma/client";

/** Generates human-readable unique references such as ORD-20261129-0007. */
export async function nextReference(
  tx: Prisma.TransactionClient,
  prefix: "ORD" | "SAL" | "DEL" | "PB",
  when: Date = new Date(),
) {
  // DATE values (UTC midnight) use their UTC calendar day; timestamps use the local day.
  const dateOnly = when.getUTCHours() === 0 && when.getUTCMinutes() === 0 && when.getUTCSeconds() === 0 && when.getUTCMilliseconds() === 0;
  const [y, m, d] = dateOnly ? [when.getUTCFullYear(), when.getUTCMonth() + 1, when.getUTCDate()] : [when.getFullYear(), when.getMonth() + 1, when.getDate()];
  const day = `${y}${String(m).padStart(2, "0")}${String(d).padStart(2, "0")}`;
  const stem = `${prefix}-${day}-`;
  // Use the highest existing number for the day (not a count), so gaps never cause duplicates.
  const where = { startsWith: stem };
  const last =
    prefix === "ORD"
      ? (await tx.customerOrder.findFirst({ where: { reference: where }, orderBy: { reference: "desc" }, select: { reference: true } }))?.reference
      : prefix === "SAL"
        ? (await tx.sale.findFirst({ where: { reference: where }, orderBy: { reference: "desc" }, select: { reference: true } }))?.reference
        : prefix === "DEL"
          ? (await tx.ingredientDelivery.findFirst({ where: { reference: where }, orderBy: { reference: "desc" }, select: { reference: true } }))?.reference
          : (await tx.productionBatch.findFirst({ where: { batchCode: where }, orderBy: { batchCode: "desc" }, select: { batchCode: true } }))?.batchCode;
  const next = last ? Number(last.slice(stem.length)) + 1 : 1;
  return `${stem}${String(next).padStart(4, "0")}`;
}
