import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

/** Writes an audit-log entry inside the caller's transaction so the log and the change succeed or fail together. */
export async function audit(
  tx: Tx,
  userId: number,
  action: string,
  entity: string,
  entityId: string | number | null,
  details?: Record<string, unknown> | string,
) {
  await tx.auditLog.create({
    data: {
      userId,
      action,
      entity,
      entityId: entityId === null ? null : String(entityId),
      details: typeof details === "string" ? details : details ? JSON.stringify(details) : null,
    },
  });
}
