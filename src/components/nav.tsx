"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; icon: string; badge?: number };

export function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="space-y-0.5">
      {items.map((i) => {
        const active = path === i.href || path.startsWith(i.href + "/");
        return (
          <Link
            key={i.href}
            href={i.href}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${active ? "bg-brand-600 text-white" : "text-stone-300 hover:bg-white/10 hover:text-white"}`}
          >
            <span className="w-5 text-center" aria-hidden>{i.icon}</span>
            <span className="flex-1">{i.label}</span>
            {!!i.badge && <span className={`rounded-full px-1.5 text-xs ${active ? "bg-white/25" : "bg-red-500 text-white"}`}>{i.badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
