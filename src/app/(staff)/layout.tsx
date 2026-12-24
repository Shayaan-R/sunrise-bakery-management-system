// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { HOME, requireUser, can, type Permission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ROLE_LABELS, today } from "@/lib/utils";
import { InventoryService } from "@/services/InventoryService";
import { ProductionService } from "@/services/ProductionService";
import { AppSidebar, CurrentPage, type NavGroup, type NavIcon } from "@/components/app-sidebar";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

type Entry = { href: string; label: string; icon: NavIcon; permission: Permission; tabs?: [string, string][] };

/** Menu groups. Tabs are listed as sub-items so each part of a page is one click away. */
const NAV: { label: string; items: Entry[] }[] = [
  {
    label: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: "dashboard", permission: "dashboard.view" },
      {
        href: "/reports", label: "Reports", icon: "reports", permission: "reports.view",
        tabs: [["daily", "Daily Sales"], ["monthly", "Monthly Sales"], ["best", "Best Sellers"], ["pending", "Pending Orders"], ["stock", "Stock Levels"], ["expiry", "Near Expiry"], ["production", "Production"], ["wastage", "Wastage"], ["deliveries", "Supplier Deliveries"]],
      },
    ],
  },
  {
    label: "Sales",
    items: [
      { href: "/sales", label: "Counter Sales", icon: "till", permission: "sales.record" },
      { href: "/sales/history", label: "Sales History", icon: "receipt", permission: "sales.record" },
      { href: "/orders", label: "Customer Orders", icon: "orders", permission: "orders.view" },
    ],
  },
  {
    label: "Bakery",
    items: [
      { href: "/production", label: "Production", icon: "production", permission: "production.view", tabs: [["plan", "Daily Plan"], ["batches", "All Batches"], ["recipes", "Recipes"]] },
      { href: "/products", label: "Product Catalogue", icon: "products", permission: "products.view", tabs: [["products", "Products"], ["categories", "Categories"]] },
      {
        href: "/inventory", label: "Ingredients and Suppliers", icon: "inventory", permission: "inventory.view",
        tabs: [["ingredients", "Ingredients"], ["suppliers", "Suppliers"], ["deliveries", "Deliveries"], ["batches", "Batches and Expiry"], ["movements", "Stock Movements"]],
      },
    ],
  },
  {
    label: "System",
    items: [{ href: "/admin", label: "Administration", icon: "admin", permission: "admin.manage", tabs: [["users", "Staff Accounts"], ["customers", "Customer Accounts"], ["settings", "System Settings"], ["audit", "Audit Log"]] }],
  },
];

/** Shell for all staff screens: the sidebar shows only what the role is allowed to open. */
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.role === "CUSTOMER") redirect("/shop");
  const badges = await menuBadges(user.role);
  const groups: NavGroup[] = roleOrder(user.role, NAV.map((g) => ({
    label: g.label,
    items: g.items.filter((n) => can(user.role, n.permission)).map(({ href, label, icon, tabs }) => ({ href, label, icon, tabs, badge: badges[href] })),
  })).filter((g) => g.items.length > 0));
  // The sidebar remembers whether it was collapsed (cookie written by the shadcn sidebar).
  const open = (await cookies()).get("sidebar_state")?.value !== "false";
  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen={open}>
        <AppSidebar groups={groups} user={{ name: user.name, role: ROLE_LABELS[user.role] }} />
        <SidebarInset className="min-w-0">
          <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4 md:px-6">
            <SidebarTrigger className="-ml-1.5" aria-label="Show or hide the menu (Ctrl+B)" title="Show or hide the menu (Ctrl+B)" />
            <Separator orientation="vertical" className="h-5 data-vertical:self-center" />
            <CurrentPage groups={groups} />
          </header>
          <main className="mx-auto flex w-full max-w-screen-2xl min-w-0 flex-col gap-6 p-4 md:p-6">{children}</main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}

/** The role's main screen goes first: its group moves to the top and the page to the top of that group. */
function roleOrder(role: Role, groups: NavGroup[]): NavGroup[] {
  const home = HOME[role];
  const first = (items: NavGroup["items"]) => [...items].sort((a, b) => Number(b.href === home) - Number(a.href === home));
  return [...groups]
    .sort((a, b) => Number(b.items.some((i) => i.href === home)) - Number(a.items.some((i) => i.href === home)))
    .map((g) => ({ ...g, items: first(g.items) }));
}

/** Counts of things that need someone's attention, shown next to the menu entries the role can open. */
async function menuBadges(role: Role) {
  const badges: Record<string, { count: number; text: string }> = {};
  if (can(role, "orders.view")) {
    const count = await prisma.customerOrder.count({ where: { status: "RECEIVED" } });
    if (count) badges["/orders"] = { count, text: `${count} new order${count === 1 ? "" : "s"} to confirm` };
  }
  if (can(role, "production.view")) {
    const planned = await prisma.productionBatch.findMany({ where: { productionDate: today(), status: "PLANNED" }, select: { recipeId: true, plannedQty: true } });
    let count = 0;
    for (const b of planned) if ((await ProductionService.estimate(prisma, b.recipeId, b.plannedQty)).some((r) => r.shortfall > 0)) count++;
    if (count) badges["/production"] = { count, text: `${count} batch${count === 1 ? "" : "es"} today short of ingredients` };
  }
  if (can(role, "inventory.view")) {
    const { lowStock, expired } = await InventoryService.alerts();
    const count = lowStock.length + expired.length;
    if (count) badges["/inventory"] = { count, text: `${expired.length} expired batch(es), ${lowStock.length} low stock` };
  }
  return badges;
}
