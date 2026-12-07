import { redirect } from "next/navigation";
import { requireUser, can, type Permission } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/utils";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

const NAV: { href: string; label: string; permission: Permission }[] = [
  { href: "/dashboard", label: "Dashboard", permission: "dashboard.view" },
  { href: "/products", label: "Product Catalogue", permission: "products.view" },
  { href: "/inventory", label: "Ingredients and Suppliers", permission: "inventory.view" },
  { href: "/production", label: "Production", permission: "production.view" },
  { href: "/orders", label: "Customer Orders", permission: "orders.view" },
  { href: "/sales", label: "Counter Sales", permission: "sales.record" },
  { href: "/reports", label: "Reports", permission: "reports.view" },
  { href: "/admin", label: "Administration", permission: "admin.manage" },
];

/** Shell for all staff screens: the sidebar shows only what the role is allowed to open. */
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.role === "CUSTOMER") redirect("/shop");
  const items = NAV.filter((n) => can(user.role, n.permission)).map(({ href, label }) => ({ href, label }));
  return (
    <SidebarProvider>
      <AppSidebar items={items} user={{ name: user.name, role: ROLE_LABELS[user.role] }} />
      <SidebarInset>
        <header className="flex h-12 items-center border-b bg-background px-4 md:hidden">
          <SidebarTrigger />
        </header>
        <main className="flex flex-col gap-5 p-4 md:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
