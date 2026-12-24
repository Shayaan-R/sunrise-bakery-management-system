// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  ChartColumn, ChefHat, ChevronRight, ClipboardList, Croissant, LayoutDashboard, LogOut, Package, Receipt, Settings, ShoppingBasket,
} from "lucide-react";
import { changePassword, logout } from "@/app/actions";
import { ActionButton, PasswordSheet } from "@/components/forms";
import { cn } from "@/lib/utils";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuAction, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem,
  SidebarRail, useSidebar,
} from "@/components/ui/sidebar";

const ICONS = {
  dashboard: LayoutDashboard, reports: ChartColumn, till: ShoppingBasket, receipt: Receipt, orders: ClipboardList,
  production: ChefHat, products: Croissant, inventory: Package, admin: Settings,
};
export type NavIcon = keyof typeof ICONS;
export type NavItem = { href: string; label: string; icon: NavIcon; tabs?: [string, string][]; badge?: { count: number; text: string } };
export type NavGroup = { label: string; items: NavItem[] };

/** Staff navigation in groups. The layout passes only the pages the signed-in role may open.
 *  On a wide screen it collapses to icons (button in the top bar, Ctrl+B or the rail); on a phone it slides in.
 *  Choosing a page collapses it, so the page gets the full width. */
export function AppSidebar({ groups, user }: { groups: NavGroup[]; user: { name: string; role: string } }) {
  const path = usePathname();
  const tab = useSearchParams().get("tab");
  const { state, isMobile, setOpen, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed" && !isMobile;
  const close = () => { setOpen(false); setOpenMobile(false); };
  // The most specific link wins, so /sales/history does not also light up Counter Sales.
  const hrefs = groups.flatMap((g) => g.items.map((i) => i.href));
  const current = hrefs.filter((h) => path === h || path.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0];

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-1 py-1">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <Croissant className="size-4.5" aria-hidden />
          </div>
          <div className="grid leading-tight group-data-[collapsible=icon]:hidden">
            <span className="text-sm font-semibold text-sidebar-accent-foreground">Sunrise Bakery</span>
            <span className="text-xs text-sidebar-foreground/70">Management System</span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Main menu">
          {groups.map((g) => (
            <SidebarGroup key={g.label}>
              <SidebarGroupLabel>{g.label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {g.items.map((item) => (
                    <MenuEntry key={item.href} item={item} active={item.href === current} tab={tab} collapsed={collapsed} onNavigate={close} />
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <div className="flex items-center gap-2 px-1 group-data-[collapsible=icon]:flex-col">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground" title={`${user.name}, ${user.role}`}>
            {user.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
          </div>
          <div className="grid min-w-0 flex-1 leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate text-sm font-medium text-sidebar-accent-foreground">{user.name}</span>
            <span className="truncate text-xs text-sidebar-foreground/70">{user.role}</span>
          </div>
          <PasswordSheet action={changePassword} iconOnly triggerClassName="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" />
          <ActionButton action={logout} values={{}} label="Sign out" title="Sign out" variant="ghost" size="icon" icon={<LogOut />} iconOnly
            className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" />
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/** One page in the menu. A page with tabs can be expanded to show them; the current page starts expanded. */
function MenuEntry({ item, active, tab, collapsed, onNavigate }: { item: NavItem; active: boolean; tab: string | null; collapsed: boolean; onNavigate: () => void }) {
  const [open, setOpen] = useState(active);
  const Icon = ICONS[item.icon];
  const tabs = item.tabs ?? [];
  const shown = tabs.length > 0 && !collapsed && (open || active);
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={active} tooltip={item.badge ? `${item.label}: ${item.badge.text}` : item.label}
        className="relative before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-sidebar-primary before:opacity-0 data-active:before:opacity-100">
        <Link href={item.href} onClick={onNavigate}>
          <Icon aria-hidden />
          {item.badge && <span aria-hidden className="absolute top-1 right-1 hidden size-2 rounded-full bg-sidebar-primary group-data-[collapsible=icon]:block" />}
          <span>{item.label}{item.badge && <span className="sr-only">, {item.badge.text}</span>}</span>
        </Link>
      </SidebarMenuButton>
      {item.badge && (
        <SidebarMenuBadge aria-hidden title={item.badge.text} className={cn("bg-sidebar-primary font-semibold text-sidebar-primary-foreground", tabs.length > 0 && !active && "right-7")}>
          {item.badge.count}
        </SidebarMenuBadge>
      )}
      {tabs.length > 0 && !active && (
        <SidebarMenuAction onClick={() => setOpen((o) => !o)} aria-expanded={shown} aria-label={`${shown ? "Hide" : "Show"} ${item.label} sections`}>
          <ChevronRight className={shown ? "rotate-90 transition-transform" : "transition-transform"} />
        </SidebarMenuAction>
      )}
      {shown && (
        <SidebarMenuSub>
          {tabs.map(([value, label], i) => (
            <SidebarMenuSubItem key={value}>
              <SidebarMenuSubButton asChild isActive={active && (tab === value || (!tab && i === 0))}>
                <Link href={`${item.href}?tab=${value}`} onClick={onNavigate}>{label}</Link>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  );
}

/** The top bar's "where am I": menu group, page and open tab, taken from the same menu the sidebar shows. */
export function CurrentPage({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  const tab = useSearchParams().get("tab");
  const found = groups
    .flatMap((g) => g.items.map((item) => ({ group: g.label, item })))
    .filter(({ item }) => path === item.href || path.startsWith(`${item.href}/`))
    .sort((a, b) => b.item.href.length - a.item.href.length)[0];
  if (!found) return null;
  const tabLabel = found.item.tabs?.find(([value]) => value === tab)?.[1];
  const detail = path !== found.item.href ? "Details" : tabLabel;
  return (
    <nav aria-label="You are here" className="flex min-w-0 items-center gap-1.5 text-sm">
      <span className="text-muted-foreground">{found.group}</span>
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      {detail ? (
        <>
          <Link href={found.item.href} className="truncate text-muted-foreground hover:text-foreground">{found.item.label}</Link>
          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate font-medium" aria-current="page">{detail}</span>
        </>
      ) : (
        <span className="truncate font-medium" aria-current="page">{found.item.label}</span>
      )}
    </nav>
  );
}
