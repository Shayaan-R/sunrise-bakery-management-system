"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/shop", label: "Products" },
  { href: "/shop/order", label: "Place an order" },
  { href: "/shop/orders", label: "My orders" },
];

export function ShopNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 text-sm" aria-label="Shop">
      {LINKS.map((l) => {
        const active = path === l.href || (l.href !== "/shop" && path.startsWith(l.href + "/"));
        return (
          <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
            className={cn("rounded-md px-3 py-1.5 font-medium text-muted-foreground hover:bg-muted hover:text-foreground", active && "bg-muted text-foreground")}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
