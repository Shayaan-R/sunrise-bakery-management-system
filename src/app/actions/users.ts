"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { run, RuleError, type ActionResult } from "@/lib/action";

const ROLES = ["ADMIN", "MANAGER", "PRODUCTION", "SALES", "INVENTORY"] as const;
const password = z.string().min(8, "Password must be at least 8 characters.").regex(/[A-Za-z]/, "Password must contain a letter.").regex(/[0-9]/, "Password must contain a number.");

const userSchema = z.object({
  id: z.coerce.number().int().optional(),
  username: z.string().trim().min(3, "Username must be at least 3 characters.").max(50).regex(/^[a-zA-Z0-9_.]+$/, "Username can only contain letters, numbers, dots and underscores."),
  fullName: z.string().trim().min(2, "Enter the full name.").max(100),
  email: z.string().trim().optional().refine((v) => !v || z.email().safeParse(v).success, "Enter a valid email address.").transform((v) => v || null),
  role: z.enum(ROLES, { error: "Choose a role." }),
  password: z.string().optional(),
  isActive: z.string().optional(),
});

export async function saveUser(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const admin = await authorize("users.manage");
    const raw = Object.fromEntries(fd);
    const d = userSchema.parse({ ...raw, id: raw.id || undefined });
    if (!d.id && !d.password) throw new RuleError("Set an initial password for the new account.");
    const passwordHash = d.password ? await bcrypt.hash(password.parse(d.password), 10) : undefined;
    const isActive = d.id ? d.isActive === "on" : true;
    if (d.id === admin.id && (!isActive || d.role !== "ADMIN")) throw new RuleError("You cannot deactivate your own account or remove your own administrator role.");
    await prisma.$transaction(async (tx) => {
      if (d.id) {
        const before = await tx.user.findUnique({ where: { id: d.id } });
        if (!before || before.role === "CUSTOMER") throw new RuleError("Staff account not found.");
        await tx.user.update({ where: { id: d.id }, data: { username: d.username, fullName: d.fullName, email: d.email, role: d.role, isActive, ...(passwordHash ? { passwordHash } : {}) } });
        await audit(tx, admin.id, "USER_UPDATED", "User", d.id, { username: d.username, role: d.role, active: isActive, passwordReset: !!passwordHash, previousRole: before.role });
      } else {
        const u = await tx.user.create({ data: { username: d.username, fullName: d.fullName, email: d.email, role: d.role, passwordHash: passwordHash! } });
        await audit(tx, admin.id, "USER_CREATED", "User", u.id, { username: u.username, role: u.role });
      }
    });
    revalidatePath("/users");
    return { ok: true, message: d.id ? "Account updated." : "Staff account created." };
  });
}
