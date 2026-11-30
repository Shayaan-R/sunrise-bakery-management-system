import type { Role } from "@prisma/client";

/**
 * Central role-based access control matrix (case study "System users").
 * Every protected page and server action checks one of these permissions.
 */
export const PERMISSIONS = {
  "dashboard.view": ["ADMIN", "MANAGER"],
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
  "settings.manage": ["ADMIN"],
  "audit.view": ["ADMIN"],
  "shop.use": ["CUSTOMER"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

/** The page each role lands on after signing in. Only managers and administrators have the dashboard. */
export function homeFor(role: Role): string {
  switch (role) {
    case "ADMIN":
    case "MANAGER":
      return "/dashboard";
    case "PRODUCTION":
      return "/production";
    case "SALES":
      return "/sales";
    case "INVENTORY":
      return "/ingredients";
    case "CUSTOMER":
      return "/shop";
  }
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrator",
  MANAGER: "Bakery manager",
  PRODUCTION: "Production staff",
  SALES: "Sales staff",
  INVENTORY: "Inventory staff",
  CUSTOMER: "Customer",
};
