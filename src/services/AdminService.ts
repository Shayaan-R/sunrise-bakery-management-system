// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma, transaction, type Tx } from "@/lib/db";
import { assertCan, type Actor } from "@/lib/auth";
import { RuleError } from "@/lib/utils";

const optionalId = z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().optional());
const password = z.string().min(8, "Password must be at least 8 characters.").max(72);
/** Sign-in lock-out: this many wrong passwords within this many minutes lock the account for the same time. */
const LOCK_TRIES = 5;
const LOCK_MINUTES = 15;

const userSchema = z.object({
  id: optionalId,
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,50}$/, "Username must be 3 to 50 letters, numbers, dots or dashes."),
  fullName: z.string().trim().min(2, "Enter the full name.").max(100),
  role: z.enum(["ADMIN", "MANAGER", "PRODUCTION", "SALES", "INVENTORY"], { error: "Choose a role." }),
  password: z.preprocess((v) => (v === "" ? undefined : v), password.optional()),
  isActive: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(100),
  phone: z.string().trim().regex(/^[0-9+ ]{7,20}$/, "Enter a valid phone number."),
  email: z.preprocess((v) => (v === "" ? undefined : v), z.email("Enter a valid email address.").optional()),
  username: userSchema.shape.username,
  password,
});

const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: password,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { path: ["confirmPassword"], message: "The two new passwords do not match." })
  .refine((d) => d.newPassword !== d.currentPassword, { path: ["newPassword"], message: "Choose a password different from the current one." });

const customerSchema = z.object({
  id: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, "Enter the customer's name.").max(100),
  phone: registerSchema.shape.phone,
  email: registerSchema.shape.email,
  // Only used when the customer has an online account.
  username: z.preprocess((v) => (v === "" ? undefined : v), userSchema.shape.username.optional()),
  password: z.preprocess((v) => (v === "" ? undefined : v), password.optional()),
  isActive: z.preprocess((v) => v === undefined ? undefined : v === "on" || v === "true" || v === true, z.boolean().optional()),
});

const settingsSchema = z.object({
  customerAccess: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  nearExpiryDays: z.coerce.number({ error: "Enter a number of days." }).int("Enter a whole number of days.").min(1, "The warning period must be at least 1 day.").max(60, "The warning period can be at most 60 days."),
});

/** User accounts, sign-in, system settings and the audit log. */
export class AdminService {
  /** Writes one audit entry. Called inside the same transaction as the change it records. */
  static async audit(tx: Tx, actor: Actor, action: string, entity: string, entityId: number, details: string) {
    await tx.auditLog.create({ data: { userId: actor.id, action, entity, entityId, details: details.slice(0, 500) } });
  }

  static async settings() {
    const rows = await prisma.systemSetting.findMany();
    const get = (key: string, fallback: string) => rows.find((r) => r.key === key)?.value ?? fallback;
    return { customerAccess: get("customer_access", "true") === "true", nearExpiryDays: Number(get("near_expiry_days", "3")) };
  }

  static async saveSettings(actor: Actor, input: unknown) {
    assertCan(actor, "admin.manage");
    const d = settingsSchema.parse(input);
    await transaction(async (tx) => {
      const values = { customer_access: String(d.customerAccess), near_expiry_days: String(d.nearExpiryDays) };
      for (const [key, value] of Object.entries(values)) {
        await tx.systemSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
      }
      await AdminService.audit(tx, actor, "SETTINGS_CHANGED", "SystemSetting", 0, `Customer access ${d.customerAccess ? "on" : "off"}; near-expiry warning ${d.nearExpiryDays} days`);
    });
  }

  /** Checks the username and password. The same message is used for both, so it does not reveal which one was wrong. */
  static async login(input: unknown): Promise<Actor> {
    const d = z.object({ username: z.string().trim().toLowerCase(), password: z.string() }).parse(input);
    const user = await prisma.user.findUnique({ where: { username: d.username } });
    if (!user) throw new RuleError("Incorrect username or password.");

    // Lock-out: after LOCK_TRIES wrong passwords within LOCK_MINUTES the account is refused, even with the right
    // password, until LOCK_MINUTES after the last wrong try. Failed tries are audit entries, so the administrator
    // can see them; a successful sign-in or an administrator editing the account starts the count again.
    const self: Actor = { id: user.id, role: user.role, name: user.fullName };
    const since = new Date(Date.now() - LOCK_MINUTES * 60_000);
    const reset = await prisma.auditLog.findFirst({ where: { entity: "User", entityId: user.id, action: { in: ["SIGNED_IN", "USER_UPDATED"] }, createdAt: { gte: since } }, orderBy: { id: "desc" } });
    const failures = await prisma.auditLog.findMany({
      where: { entity: "User", entityId: user.id, action: "SIGN_IN_FAILED", createdAt: { gte: since }, ...(reset ? { id: { gt: reset.id } } : {}) },
      orderBy: { id: "asc" },
    });
    if (failures.length >= LOCK_TRIES) {
      const until = new Date(failures[failures.length - 1].createdAt.getTime() + LOCK_MINUTES * 60_000);
      throw new RuleError(`Too many wrong passwords. This account is locked until ${until.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}; try again then, or ask the administrator.`);
    }
    if (!(await bcrypt.compare(d.password, user.passwordHash))) {
      const left = LOCK_TRIES - failures.length - 1;
      await AdminService.audit(prisma, self, "SIGN_IN_FAILED", "User", user.id, left > 0 ? `Wrong password for ${user.username}` : `Wrong password for ${user.username}; account locked for ${LOCK_MINUTES} minutes`);
      throw new RuleError("Incorrect username or password.");
    }
    if (failures.length > 0) await AdminService.audit(prisma, self, "SIGNED_IN", "User", user.id, `${user.username} signed in after ${failures.length} wrong password(s)`);
    if (!user.isActive) throw new RuleError("This account has been deactivated. Ask the administrator.");
    if (user.role === "CUSTOMER" && !(await AdminService.settings()).customerAccess) {
      throw new RuleError("Customer access is currently switched off.");
    }
    return { id: user.id, role: user.role, name: user.fullName };
  }

  static async registerCustomer(input: unknown): Promise<Actor> {
    if (!(await AdminService.settings()).customerAccess) throw new RuleError("Customer access is currently switched off.");
    const d = registerSchema.parse(input);
    const user = await transaction(async (tx) => {
      if (await tx.user.findUnique({ where: { username: d.username } })) throw new RuleError("That username is already taken.");
      const existing = await tx.customer.findUnique({ where: { phone: d.phone } });
      if (existing?.userId) throw new RuleError("An account already exists for that phone number.");
      const created = await tx.user.create({
        data: { username: d.username, fullName: d.fullName, role: "CUSTOMER", passwordHash: await bcrypt.hash(d.password, 10) },
      });
      // A walk-in customer who later registers keeps their earlier orders.
      if (existing) await tx.customer.update({ where: { id: existing.id }, data: { userId: created.id, name: d.fullName, email: d.email } });
      else await tx.customer.create({ data: { name: d.fullName, phone: d.phone, email: d.email, userId: created.id } });
      return created;
    });
    return { id: user.id, role: user.role, name: user.fullName };
  }

  /** Any signed-in user, customers included, changes their own password. The current password is checked first. */
  static async changePassword(actor: Actor, input: unknown) {
    assertCan(actor, "account.changePassword");
    const d = passwordChangeSchema.parse(input);
    await transaction(async (tx) => {
      const user = await tx.user.findUniqueOrThrow({ where: { id: actor.id } });
      if (!(await bcrypt.compare(d.currentPassword, user.passwordHash))) throw new RuleError("The current password is not correct.");
      await tx.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(d.newPassword, 10) } });
      await AdminService.audit(tx, actor, "PASSWORD_CHANGED", "User", user.id, `${user.username} changed their own password`);
    });
  }

  /**
   * The administrator corrects a customer's details. If the customer has an online account, its username and status
   * can be changed and the password reset (a blank password keeps the current one).
   */
  static async saveCustomer(actor: Actor, input: unknown) {
    assertCan(actor, "admin.manage");
    const d = customerSchema.parse(input);
    await transaction(async (tx) => {
      const before = await tx.customer.findUniqueOrThrow({ where: { id: d.id }, include: { user: true } });
      const phoneClash = await tx.customer.findUnique({ where: { phone: d.phone } });
      if (phoneClash && phoneClash.id !== d.id) throw new RuleError("Another customer already has that phone number.");
      await tx.customer.update({ where: { id: d.id }, data: { name: d.name, phone: d.phone, email: d.email ?? null } });
      const changes = [`name ${d.name}`, `phone ${d.phone}`];
      if (before.user) {
        if (!d.username) throw new RuleError("Enter the username for the online account.");
        const clash = await tx.user.findUnique({ where: { username: d.username } });
        if (clash && clash.id !== before.user.id) throw new RuleError("That username is already taken.");
        const isActive = d.isActive ?? before.user.isActive;
        await tx.user.update({
          where: { id: before.user.id },
          data: { username: d.username, fullName: d.name, isActive, ...(d.password ? { passwordHash: await bcrypt.hash(d.password, 10) } : {}) },
        });
        changes.push(`username ${d.username}`, isActive ? "active" : "inactive");
        if (d.password) changes.push("password reset");
      }
      await AdminService.audit(tx, actor, "CUSTOMER_UPDATED", "Customer", d.id, changes.join(", "));
    });
  }

  /** Creates or updates a staff account. A blank password on an existing account keeps the current one. */
  static async saveUser(actor: Actor, input: unknown) {
    assertCan(actor, "admin.manage");
    const d = userSchema.parse(input);
    await transaction(async (tx) => {
      const clash = await tx.user.findUnique({ where: { username: d.username } });
      if (clash && clash.id !== d.id) throw new RuleError("That username is already taken.");
      if (d.id) {
        if (d.id === actor.id && (!d.isActive || d.role !== "ADMIN")) throw new RuleError("You cannot deactivate your own account or remove your own administrator role.");
        const before = await tx.user.findUniqueOrThrow({ where: { id: d.id } });
        if (before.role === "CUSTOMER") throw new RuleError("Customer accounts are managed by the customer.");
        await tx.user.update({
          where: { id: d.id },
          data: { username: d.username, fullName: d.fullName, role: d.role, isActive: d.isActive, ...(d.password ? { passwordHash: await bcrypt.hash(d.password, 10) } : {}) },
        });
        await AdminService.audit(tx, actor, "USER_UPDATED", "User", d.id, `${d.username}: role ${before.role} to ${d.role}, ${d.isActive ? "active" : "inactive"}${d.password ? ", password reset" : ""}`);
      } else {
        if (!d.password) throw new RuleError("Enter a password for the new account.");
        const user = await tx.user.create({ data: { username: d.username, fullName: d.fullName, role: d.role, isActive: d.isActive, passwordHash: await bcrypt.hash(d.password, 10) } });
        await AdminService.audit(tx, actor, "USER_CREATED", "User", user.id, `${d.username} created with role ${d.role}`);
      }
    });
  }
}
