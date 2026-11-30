"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createSession, destroySession } from "@/lib/session";
import { run, RuleError, type ActionResult } from "@/lib/action";
import { getSettings } from "@/lib/settings";
import { homeFor } from "@/lib/permissions";
import type { Role } from "@prisma/client";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Enter your username."),
  password: z.string().min(1, "Enter your password."),
});

export async function login(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  let role: Role | undefined;
  const result = await run(async () => {
    const { username, password } = loginSchema.parse(Object.fromEntries(fd));
    const user = await prisma.user.findUnique({ where: { username } });
    // Same message for unknown user and wrong password so usernames cannot be discovered.
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new RuleError("Incorrect username or password.");
    if (!user.isActive) throw new RuleError("This account has been deactivated. Please contact the administrator.");
    if (user.role === "CUSTOMER" && !(await getSettings()).customerAccessEnabled) {
      throw new RuleError("Online customer access is turned off. Please contact the bakery to place an order.");
    }
    await createSession({ userId: user.id, role: user.role, name: user.fullName });
    role = user.role;
    return { ok: true, message: "Signed in." };
  });
  if (result.ok && role) redirect(homeFor(role));
  return result;
}

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your full name."),
    phone: z.string().trim().regex(/^[+0-9 ()-]{7,20}$/, "Enter a valid phone number."),
    email: z.email("Enter a valid email address."),
    username: z.string().trim().min(3, "Username must be at least 3 characters.").max(50).regex(/^[a-zA-Z0-9_.]+$/, "Username can only contain letters, numbers, dots and underscores."),
    password: z.string().min(8, "Password must be at least 8 characters."),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "Passwords do not match." });

/** Self-registration for customers only. Staff accounts are created by the administrator. */
export async function registerCustomer(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const result = await run(async () => {
    if (!(await getSettings()).customerAccessEnabled) throw new RuleError("Online customer accounts are not available at the moment.");
    const d = registerSchema.parse(Object.fromEntries(fd));
    const passwordHash = await bcrypt.hash(d.password, 10);
    const user = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({ data: { username: d.username, fullName: d.fullName, email: d.email, passwordHash, role: "CUSTOMER" } });
      await tx.customer.create({ data: { fullName: d.fullName, phone: d.phone, email: d.email, userId: u.id } });
      return u;
    });
    await createSession({ userId: user.id, role: user.role, name: user.fullName });
    return { ok: true, message: "Account created." };
  });
  if (result.ok) redirect(homeFor("CUSTOMER"));
  return result;
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
