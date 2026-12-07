// Small building blocks used by every page: header, tabs, filters, status badges, pager and stat cards.

import Link from "next/link";
import type { ReactNode } from "react";
import { STATUS_LABELS } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TableCell, TableRow } from "@/components/ui/table";

export function PageHeader({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

/** Tabs that are links, so the open tab is part of the address and works with the browser's back button. */
export function TabLinks({ base, current, tabs }: { base: string; current: string; tabs: { value: string; label: string }[] }) {
  return (
    <Tabs value={current}>
      <TabsList>
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value} asChild>
            <Link href={`${base}?tab=${t.value}`}>{t.label}</Link>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

/** A search and filter row. It is a plain GET form, so filters stay in the address. */
export function FilterBar({ clearHref, hidden, children }: { clearHref: string; hidden?: Record<string, string>; children: ReactNode }) {
  return (
    <form className="flex flex-wrap items-end gap-2">
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <Button type="submit" variant="secondary">Apply</Button>
      <Button variant="ghost" asChild><Link href={clearHref}>Clear</Link></Button>
    </form>
  );
}

export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="flex flex-col gap-1 text-xs text-muted-foreground">{label}{children}</label>;
}

const DONE = ["COMPLETED", "COLLECTED", "Inactive", "OK", "NONE"];
const PROBLEM = ["CANCELLED", "EXPIRED", "Out of stock", "Insufficient"];
const WARNING = ["NEAR", "Low stock", "LOW"];
const EXTRA_LABELS: Record<string, string> = { EXPIRED: "Expired", NEAR: "Near expiry", OK: "In date", NONE: "No expiry", LOW: "Low stock", ACTIVE: "Active" };

/** A status shown as text in a badge. Colour only supports the label; it never replaces it. */
export function StatusBadge({ status }: { status: string }) {
  const label = EXTRA_LABELS[status] ?? STATUS_LABELS[status] ?? status;
  if (PROBLEM.includes(status)) return <Badge variant="destructive">{label}</Badge>;
  if (WARNING.includes(status)) return <Badge variant="outline" className="border-amber-300 text-amber-700">{label}</Badge>;
  return <Badge variant={DONE.includes(status) ? "secondary" : "outline"}>{label}</Badge>;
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
    <div className="flex items-center justify-between text-sm text-muted-foreground">
      <span>{total} record{total === 1 ? "" : "s"}. Page {page} of {pages}.</span>
      <div className="flex gap-2">
        {page > 1 && <Button variant="outline" size="sm" asChild><Link href={href(page - 1)}>Previous</Link></Button>}
        {page < pages && <Button variant="outline" size="sm" asChild><Link href={href(page + 1)}>Next</Link></Button>}
      </div>
    </div>
  );
}

export function EmptyRow({ columns, text }: { columns: number; text: string }) {
  return (
    <TableRow>
      <TableCell colSpan={columns} className="py-6 text-center text-muted-foreground">{text}</TableCell>
    </TableRow>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl">{value}</CardTitle>
      </CardHeader>
      {hint && <CardContent className="text-sm text-muted-foreground">{hint}</CardContent>}
    </Card>
  );
}

/** A titled card that holds a table or a short list. */
export function Section({ title, description, action, children }: { title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
