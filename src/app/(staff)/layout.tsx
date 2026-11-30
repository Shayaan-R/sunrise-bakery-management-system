import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { can, ROLE_LABELS, type Permission } from "@/lib/permissions";
import { lowStockIngredients, expiringBatches } from "@/lib/alerts";
import { prisma } from "@/lib/db";
import { NavLinks, type NavItem } from "@/components/nav";
import { logout } from "@/app/actions/auth";

const NAV: (NavItem & { perm: Permission })[] = [
  { href: "/dashboard", label: "Dashboard", icon: "▦", perm: "dashboard.view" },
  { href: "/products", label: "Products", icon: "🥐", perm: "products.view" },
  { href: "/ingredients", label: "Ingredients", icon: "🧂", perm: "ingredients.view" },
  { href: "/deliveries", label: "Deliveries", icon: "🚚", perm: "deliveries.receive" },
  { href: "/suppliers", label: "Suppliers", icon: "🏭", perm: "suppliers.view" },
  { href: "/recipes", label: "Recipes", icon: "📋", perm: "recipes.view" },
  { href: "/production", label: "Production", icon: "🔥", perm: "production.view" },
  { href: "/orders", label: "Orders", icon: "🧾", perm: "orders.view" },
  { href: "/sales", label: "Counter Sales", icon: "💵", perm: "sales.record" },
  { href: "/reports", label: "Reports", icon: "📈", perm: "reports.view" },
  { href: "/users", label: "Users", icon: "👥", perm: "users.manage" },
  { href: "/audit", label: "Audit Log", icon: "🛡", perm: "audit.view" },
];

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "CUSTOMER") redirect("/shop");

  const showStock = can(user.role, "ingredients.view");
  const [low, expiring, pendingOrders] = await Promise.all([
    showStock ? lowStockIngredients() : Promise.resolve([]),
    showStock ? expiringBatches() : Promise.resolve([]),
    can(user.role, "orders.view") ? prisma.customerOrder.count({ where: { status: { in: ["RECEIVED", "CONFIRMED"] } } }) : Promise.resolve(0),
  ]);

  const items = NAV.filter((n) => can(user.role, n.perm)).map((n) => ({
    href: n.href,
    label: n.label,
    icon: n.icon,
    badge: n.href === "/ingredients" ? low.length + expiring.length : n.href === "/orders" ? pendingOrders : undefined,
  }));

  return (
    <div className="flex min-h-screen">
      <aside className="w-60 shrink-0 bg-brand-900 print:hidden">
        <div className="sticky top-0 flex h-screen flex-col px-3 py-5">
        <div className="mb-6 flex items-center gap-2 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-lg text-white">☀</div>
          <div>
            <div className="text-sm font-bold text-white">Sunrise Bakery</div>
            <div className="text-xs text-brand-200">Management System</div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          <NavLinks items={items} />
        </div>
        <div className="mt-4 border-t border-white/10 px-2 pt-4">
          <div className="text-sm font-medium text-white">{user.fullName}</div>
          <div className="text-xs text-brand-200">{ROLE_LABELS[user.role]}</div>
          <form action={logout}>
            <button className="mt-3 w-full rounded-lg border border-white/20 px-3 py-1.5 text-xs text-stone-200 hover:bg-white/10">Sign out</button>
          </form>
        </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-6 lg:p-8">{children}</main>
    </div>
  );
}
