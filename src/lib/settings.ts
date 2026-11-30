import "server-only";
import { prisma } from "./db";

export const DEFAULT_SETTINGS = { customerAccessEnabled: true, nearExpiryDays: 7 };

/** Reads the single settings row, creating it with defaults the first time. */
export async function getSettings() {
  const row = await prisma.systemSetting.findUnique({ where: { id: 1 } });
  if (row) return row;
  return prisma.systemSetting.upsert({ where: { id: 1 }, update: {}, create: { id: 1, ...DEFAULT_SETTINGS } });
}
