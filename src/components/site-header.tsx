"use client";

import { usePathname } from "next/navigation";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { isActivePath, type NavGroup } from "@/components/app-sidebar";

/** Top bar: sidebar toggle and the name of the current section. */
export function SiteHeader({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  const current = groups.flatMap((g) => g.items).find((i) => isActivePath(path, i.href));
  return (
    <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur print:hidden">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
      <span className="text-sm font-medium">{current?.label ?? "Sunrise Bakery"}</span>
    </header>
  );
}
