import type { Role } from "@prisma/client";

/**
 * Central role-based access control matrix.
 * Every protected page and server action checks one of these permissions.
 */
export const PERMISSIONS = {
  "dashboard.view": ["ADMIN", "MANAGER", "PRODUCTION", "SALES", "INVENTORY"],
  "products.view": ["ADMIN", "MANAGER", "PRODUCTION", "SALES", "INVENTORY"],
  "products.manage": ["ADMIN", "MANAGER"],
  "products.changePrice": ["ADMIN", "MANAGER"],
  "ingredients.view": ["ADMIN", "MANAGER", "PRODUCTION", "INVENTORY"],
  "ingredients.manage": ["ADMIN", "MANAGER", "INVENTORY"],
  "stock.adjust": ["ADMIN", "MANAGER", "INVENTORY"],
  "suppliers.view": ["ADMIN", "MANAGER", "INVENTORY"],
  "suppliers.manage": ["ADMIN", "MANAGER", "INVENTORY"],
  "deliveries.receive": ["ADMIN", "MANAGER", "INVENTORY"],
  "recipes.view": ["ADMIN", "MANAGER", "PRODUCTION"],
  "recipes.manage": ["ADMIN", "MANAGER"],
  "production.view": ["ADMIN", "MANAGER", "PRODUCTION"],
  "production.plan": ["ADMIN", "MANAGER"],
  "production.record": ["ADMIN", "MANAGER", "PRODUCTION"],
  "orders.view": ["ADMIN", "MANAGER", "SALES", "PRODUCTION"],
  "orders.create": ["ADMIN", "MANAGER", "SALES"],
  "orders.updateStatus": ["ADMIN", "MANAGER", "SALES"],
  "orders.confirmPreparation": ["ADMIN", "MANAGER", "PRODUCTION", "SALES"],
  "orders.cancel": ["ADMIN", "MANAGER"],
  "sales.record": ["ADMIN", "MANAGER", "SALES"],
  "sales.view": ["ADMIN", "MANAGER", "SALES"],
  "reports.view": ["ADMIN", "MANAGER"],
  "users.manage": ["ADMIN"],
  "audit.view": ["ADMIN"],
  "shop.use": ["CUSTOMER"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrator",
  MANAGER: "Bakery Manager",
  PRODUCTION: "Production Staff",
  SALES: "Sales Staff",
  INVENTORY: "Inventory Staff",
  CUSTOMER: "Customer",
};
