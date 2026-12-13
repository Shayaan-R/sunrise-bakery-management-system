// Small building blocks used by every page: header, tabs, filters, status badges, pager and stat cards.
// They fix the look of the app in one place: page titles 24px, card titles 16px, body 14px, hints 12px,
// everything left-aligned, actions on the right of the title they belong to, and 24px between blocks.

import Link from "next/link";
import type { ReactNode } from "react";
import { Croissant } from "lucide-react";
import { cn, STATUS_LABELS } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TableCell, TableRow } from "@/components/ui/table";

export function PageHeader({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="flex max-w-2xl flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/** Tabs that are links, so the open tab is part of the address and works with the browser's back button. */
export function TabLinks({ base, current, tabs }: { base: string; current: string; tabs: { value: string; label: string }[] }) {
  return (
    <Tabs value={current} className="-mt-2">
      <TabsList variant="line" className="h-10 w-full justify-start gap-5 overflow-x-auto rounded-none border-b p-0">
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value} asChild className="flex-none px-0.5 after:bg-primary data-active:text-primary">
            <Link href={`${base}?tab=${t.value}`}>{t.label}</Link>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

// The filter row and product photo are browser components, kept with the forms.
export { Choice, FilterBar, ProductImage } from "@/components/forms";

/** A label above one filter control. Selects are 11rem wide, dates 10rem and search boxes 16rem in every filter row. */
export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">{label}{children}</label>;
}

// Status colours: problems red, warnings yolk, work in progress green tint, ready solid green, finished grey.
// The label always says the status; the colour only supports it.
const TONES: Record<string, string> = {
  problem: "bg-destructive/10 text-destructive",
  warning: "bg-warning/25 text-warning-foreground",
  progress: "bg-secondary text-secondary-foreground",
  ready: "bg-primary text-primary-foreground",
  done: "bg-muted text-muted-foreground",
  new: "border-border bg-card text-foreground",
};
const TONE_OF: Record<string, keyof typeof TONES> = {
  CANCELLED: "problem", EXPIRED: "problem", "Out of stock": "problem", Insufficient: "problem",
  NEAR: "warning", "Low stock": "warning", LOW: "warning",
  CONFIRMED: "progress", IN_PREPARATION: "progress", IN_PROGRESS: "progress", ACTIVE: "progress", "In stock": "progress", Sufficient: "progress",
  READY_FOR_COLLECTION: "ready", Prepared: "progress",
  COMPLETED: "done", COLLECTED: "done", Inactive: "done", OK: "done", NONE: "done",
};
const EXTRA_LABELS: Record<string, string> = { EXPIRED: "Expired", NEAR: "Near expiry", OK: "In date", NONE: "No expiry", LOW: "Low stock", ACTIVE: "Active" };

/** A status shown as text in a badge. Colour only supports the label; it never replaces it. */
export function StatusBadge({ status }: { status: string }) {
  const label = EXTRA_LABELS[status] ?? STATUS_LABELS[status] ?? status;
  return <Badge variant="outline" className={cn("h-6 px-2.5", TONES[TONE_OF[status] ?? "new"], TONE_OF[status] && "border-transparent")}>{label}</Badge>;
}

export const PAGE_SIZE = 20;

/** Previous and next links for long tables. Other filters in the address are kept. */
export function Pager({ base, params, page, total }: { base: string; params: Record<string, string | undefined>; page: number; total: number }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== "page") q.set(k, v);
    q.set("page", String(p));
    return `${base}?${q}`;
  };
  return (
    <div className="flex items-center justify-between border-t pt-4 text-sm text-muted-foreground">
      <span>{total} record{total === 1 ? "" : "s"}, page {page} of {pages}</span>
      <div className="flex gap-2">
        {page > 1 && <Button variant="outline" size="sm" asChild><Link href={href(page - 1)}>Previous</Link></Button>}
        {page < pages && <Button variant="outline" size="sm" asChild><Link href={href(page + 1)}>Next</Link></Button>}
      </div>
    </div>
  );
}

export function EmptyRow({ columns, text }: { columns: number; text: string }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={columns} className="py-10 text-center text-muted-foreground">{text}</TableCell>
    </TableRow>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card className="[--card-spacing:--spacing(5)]">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-figure font-semibold tracking-tight whitespace-nowrap tabular-nums">{value}</CardTitle>
      </CardHeader>
      {hint && <CardContent className="text-sm text-muted-foreground">{hint}</CardContent>}
    </Card>
  );
}

/** A titled card that holds a table or a short list. The title row is separated from the content by a rule. */
export function Section({ title, description, action, children }: { title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b">
        <div className="flex flex-col gap-1">
          <CardTitle className="font-semibold">{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** The bakery's mark: a yolk tile with a croissant, and the name. */
export function BrandMark({ onDark = false, className }: { onDark?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning text-foreground">
        <Croissant className="size-5" aria-hidden />
      </div>
      <div className="grid leading-tight">
        <span className={cn("text-sm font-semibold", onDark && "text-sidebar-accent-foreground")}>Sunrise Bakery</span>
        <span className={cn("text-xs", onDark ? "text-sidebar-foreground/70" : "text-muted-foreground")}>Management System</span>
      </div>
    </div>
  );
}

/** Sign-in and registration: the brand panel on the left (wide screens only), the form on the right. */
export function AuthShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <main className="grid min-h-svh bg-card lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="hidden flex-col justify-between bg-sidebar p-10 lg:flex">
        <BrandMark onDark />
        <div className="flex max-w-sm flex-col gap-3">
          <p className="text-2xl font-semibold tracking-tight text-sidebar-accent-foreground">Everything the bakery makes and sells, in one place.</p>
          <p className="text-sm text-sidebar-foreground/80">Products, ingredients, production, customer orders and counter sales.</p>
        </div>
        <p className="text-xs text-sidebar-foreground/60">For bakery staff and registered customers.</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="flex w-full max-w-sm flex-col gap-8">
          <BrandMark className="lg:hidden" />
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}
