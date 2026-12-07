import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma, type Tx } from "@/lib/db";
import { assertCan, type Actor } from "@/lib/auth";
import { RuleError } from "@/lib/utils";

const optionalId = z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().optional());
const password = z.string().min(8, "Password must be at least 8 characters.").max(72);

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
    await prisma.$transaction(async (tx) => {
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
    const valid = user ? await bcrypt.compare(d.password, user.passwordHash) : false;
    if (!user || !valid) throw new RuleError("Incorrect username or password.");
    if (!user.isActive) throw new RuleError("This account has been deactivated. Ask the administrator.");
    if (user.role === "CUSTOMER" && !(await AdminService.settings()).customerAccess) {
      throw new RuleError("Customer access is currently switched off.");
    }
    return { id: user.id, role: user.role, name: user.fullName };
  }

  static async registerCustomer(input: unknown): Promise<Actor> {
    if (!(await AdminService.settings()).customerAccess) throw new RuleError("Customer access is currently switched off.");
    const d = registerSchema.parse(input);
    const user = await prisma.$transaction(async (tx) => {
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

  /** Creates or updates a staff account. A blank password on an existing account keeps the current one. */
  static async saveUser(actor: Actor, input: unknown) {
    assertCan(actor, "admin.manage");
    const d = userSchema.parse(input);
    await prisma.$transaction(async (tx) => {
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
