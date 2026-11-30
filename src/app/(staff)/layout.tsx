import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { can, ROLE_LABELS, type Permission } from "@/lib/permissions";
import { lowStockIngredients, expiringBatches } from "@/lib/alerts";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar, type NavGroup } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";

type Item = { href: string; label: string; icon: string; perm: Permission };
const NAV: { label?: string; items: Item[] }[] = [
  { items: [{ href: "/dashboard", label: "Dashboard", icon: "dashboard", perm: "dashboard.view" }] },
  {
    label: "Catalogue and stock",
    items: [
      { href: "/products", label: "Products", icon: "products", perm: "products.view" },
      { href: "/ingredients", label: "Ingredients", icon: "ingredients", perm: "ingredients.view" },
      { href: "/deliveries", label: "Deliveries", icon: "deliveries", perm: "deliveries.receive" },
      { href: "/suppliers", label: "Suppliers", icon: "suppliers", perm: "suppliers.view" },
    ],
  },
  {
    label: "Production",
    items: [
      { href: "/production", label: "Production", icon: "production", perm: "production.view" },
      { href: "/recipes", label: "Recipes", icon: "recipes", perm: "recipes.view" },
    ],
  },
  {
    label: "Sales",
    items: [
      { href: "/sales", label: "Counter sales", icon: "sales", perm: "sales.record" },
      { href: "/orders", label: "Customer orders", icon: "orders", perm: "orders.view" },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/reports", label: "Reports", icon: "reports", perm: "reports.view" },
      { href: "/users", label: "Users", icon: "users", perm: "users.manage" },
      { href: "/settings", label: "System settings", icon: "settings", perm: "settings.manage" },
      { href: "/audit", label: "Audit log", icon: "audit", perm: "audit.view" },
    ],
  },
];

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "CUSTOMER") redirect("/shop");

  // Low-stock / expiry warnings for the users who look after stock (badge on "Ingredients").
  const warn = can(user.role, "ingredients.view") ? (await lowStockIngredients()).length + (await expiringBatches()).length : 0;
  const groups: NavGroup[] = NAV.map((g) => ({
    label: g.label,
    items: g.items
      .filter((i) => can(user.role, i.perm))
      .map((i) => ({ href: i.href, label: i.label, icon: i.icon, badge: i.href === "/ingredients" ? warn : undefined })),
  })).filter((g) => g.items.length > 0);

  const sidebarOpen = (await cookies()).get("sidebar_state")?.value !== "false";
  return (
    <SidebarProvider defaultOpen={sidebarOpen}>
      <AppSidebar groups={groups} user={{ name: user.fullName, role: ROLE_LABELS[user.role] }} />
      <SidebarInset>
        <SiteHeader groups={groups} />
        <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
