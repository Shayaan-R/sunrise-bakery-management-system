"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { run, type ActionResult } from "@/lib/action";

const schema = z.object({
  customerAccessEnabled: z.string().optional(),
  nearExpiryDays: z.coerce
    .number({ error: "Enter the near-expiry warning period in days." })
    .int("The near-expiry period must be a whole number of days.")
    .min(1, "The near-expiry period must be at least 1 day.")
    .max(60, "The near-expiry period cannot be more than 60 days."),
});

/** Administrator: system settings (case study – "Administrator: manage … system settings"). */
export async function saveSettings(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await authorize("settings.manage");
    const d = schema.parse(Object.fromEntries(fd));
    const data = { customerAccessEnabled: d.customerAccessEnabled === "on", nearExpiryDays: d.nearExpiryDays, updatedById: user.id };
    await prisma.systemSetting.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
    revalidatePath("/", "layout");
    return { ok: true, message: "Settings saved." };
  });
}
