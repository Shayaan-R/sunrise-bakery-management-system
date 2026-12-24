// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import type { Role } from "@prisma/client";
import { prisma } from "./db";
import { RuleError } from "./utils";

/** The signed-in user, as passed to every service method. */
export type Actor = { id: number; role: Role; name: string };

/**
 * Role-based access control: which roles may do what.
 * Pages use it to decide what to show; services use it to refuse the action on the server.
 */
export const PERMISSIONS = {
  "dashboard.view": ["ADMIN", "MANAGER"],
  "reports.view": ["ADMIN", "MANAGER"],
  "products.view": ["ADMIN", "MANAGER", "PRODUCTION", "SALES", "INVENTORY"],
  "products.manage": ["ADMIN", "MANAGER"],
  "products.changePrice": ["ADMIN", "MANAGER"],
  "products.writeOff": ["ADMIN", "MANAGER"],
  "inventory.view": ["ADMIN", "MANAGER", "INVENTORY"],
  "suppliers.manage": ["ADMIN", "MANAGER"],
  "ingredients.manage": ["ADMIN", "MANAGER", "INVENTORY"],
  "deliveries.receive": ["ADMIN", "MANAGER", "INVENTORY"],
  "stock.adjust": ["ADMIN", "MANAGER", "INVENTORY"],
  "production.view": ["ADMIN", "MANAGER", "PRODUCTION"],
  "recipes.manage": ["ADMIN", "MANAGER"],
  "production.plan": ["ADMIN", "MANAGER"],
  "production.record": ["ADMIN", "MANAGER", "PRODUCTION"],
  "orders.view": ["ADMIN", "MANAGER", "SALES", "PRODUCTION"],
  "orders.manage": ["ADMIN", "MANAGER", "SALES"],
  "orders.prepare": ["ADMIN", "MANAGER", "SALES", "PRODUCTION"],
  "orders.cancel": ["ADMIN", "MANAGER"],
  "sales.record": ["ADMIN", "MANAGER", "SALES"],
  "admin.manage": ["ADMIN"],
  "account.changePassword": ["ADMIN", "MANAGER", "PRODUCTION", "SALES", "INVENTORY", "CUSTOMER"],
  "shop.use": ["CUSTOMER"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission) {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

/** Used by the services: throws if the user's role does not have the permission. */
export function assertCan(actor: Actor, permission: Permission) {
  if (!can(actor.role, permission)) throw new RuleError("Access denied: your role is not allowed to do this.");
}

/** The first page each role sees after signing in. */
export const HOME: Record<Role, string> = {
  ADMIN: "/dashboard",
  MANAGER: "/dashboard",
  PRODUCTION: "/production",
  SALES: "/sales",
  INVENTORY: "/inventory",
  CUSTOMER: "/shop",
};

// Session: a signed, httpOnly cookie that holds the user id. Passwords are hashed in AdminService.
const COOKIE = "sbms_session";
const key = () => new TextEncoder().encode(process.env.SESSION_SECRET);

export async function startSession(userId: number) {
  const token = await new SignJWT({ uid: userId }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("8h").sign(key());
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 8 * 3600 });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

/** The signed-in user, read from the cookie and checked against the database, or null. */
export async function currentUser(): Promise<Actor | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    const user = await prisma.user.findUnique({ where: { id: Number(payload.uid) } });
    if (!user || !user.isActive) return null;
    return { id: user.id, role: user.role, name: user.fullName };
  } catch {
    return null;
  }
}

/** For pages: sends visitors to the login page, and users without the permission to the access-denied page. */
export async function requireUser(permission?: Permission): Promise<Actor> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (permission && !can(user.role, permission)) redirect("/denied");
  return user;
}
