import Link from "next/link";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Tabs that switch views through the URL (so filters can be bookmarked and the server renders each view). */
export function LinkTabs({ items, active, className }: { items: { key: string; label: string; href: string }[]; active: string; className?: string }) {
  return (
    <Tabs value={active} activationMode="manual" className={className}>
      <TabsList className="h-auto flex-wrap">
        {items.map((i) => (
          <TabsTrigger key={i.key} value={i.key} asChild>
            <Link href={i.href}>{i.label}</Link>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
