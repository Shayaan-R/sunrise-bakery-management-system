"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChartColumn, ChevronsUpDown, ClipboardList, CookingPot, Croissant, Factory, LayoutDashboard, LogOut,
  ReceiptText, ScrollText, Settings, Store, Sun, Truck, Users, Wheat, type LucideIcon,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarRail, useSidebar,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { logout } from "@/app/actions/auth";

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, products: Croissant, ingredients: Wheat, deliveries: Truck, suppliers: Factory,
  recipes: ClipboardList, production: CookingPot, orders: ReceiptText, sales: Store, reports: ChartColumn,
  users: Users, settings: Settings, audit: ScrollText,
};

export type NavGroup = { label?: string; items: { href: string; label: string; icon: string; badge?: number }[] };

export function isActivePath(path: string, href: string) {
  return path === href || path.startsWith(href + "/");
}

export function AppSidebar({ groups, user }: { groups: NavGroup[]; user: { name: string; role: string } }) {
  const path = usePathname();
  const { isMobile } = useSidebar();
  const initials = user.name.split(" ").map((p) => p[0]).slice(0, 2).join("");

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Sun className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">Sunrise Bakery</span>
                  <span className="truncate text-xs text-muted-foreground">Management system</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {groups.map((g, gi) => (
          <SidebarGroup key={gi}>
            {g.label && <SidebarGroupLabel>{g.label}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                {g.items.map((i) => {
                  const Icon = ICONS[i.icon];
                  return (
                    <SidebarMenuItem key={i.href}>
                      <SidebarMenuButton asChild isActive={isActivePath(path, i.href)} tooltip={i.label}>
                        <Link href={i.href}>
                          <Icon />
                          <span>{i.label}</span>
                        </Link>
                      </SidebarMenuButton>
                      {!!i.badge && (
                        <SidebarMenuBadge className="bg-red-100 text-red-700" aria-label={`${i.badge} stock warnings`}>{i.badge}</SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
                  <Avatar className="size-8 rounded-lg">
                    <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{user.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{user.role}</span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="min-w-56 rounded-lg" side={isMobile ? "bottom" : "right"} align="end" sideOffset={4}>
                <DropdownMenuLabel className="font-normal">
                  <div className="grid text-sm leading-tight">
                    <span className="font-medium">{user.name}</span>
                    <span className="text-xs text-muted-foreground">{user.role}</span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => logout()}>
                  <LogOut />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
