import type { Prisma } from "@prisma/client";
import { ScrollText } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { dateTime, label } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Indicator, type Tone } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const tone = (a: string): Tone => (a === "ORDER_CANCELLED" ? "bad" : a === "PRICE_CHANGE" || a === "STOCK_ADJUSTMENT" ? "warn" : "neutral");

type Names = { products: Map<string, string>; ingredients: Map<string, { name: string; unit: string }> };

/** Turns a stored audit entry into a plain sentence. */
function describe(action: string, entityId: string | null, raw: string | null, names: Names) {
  let d: Record<string, string | number> = {};
  try { d = JSON.parse(raw ?? "{}"); } catch { return raw ?? ""; }
  switch (action) {
    case "PRICE_CHANGE":
      return `${names.products.get(entityId ?? "") ?? d.code}: from MVR ${d.from} to MVR ${d.to}`;
    case "STOCK_ADJUSTMENT": {
      const ing = names.ingredients.get(entityId ?? "");
      const change = Number(d.change);
      return `${ing?.name ?? "Ingredient"}: ${change > 0 ? "+" : ""}${change} ${ing?.unit ?? ""}. Reason: ${d.reason}`;
    }
    case "ORDER_CANCELLED":
      return `${d.reference} cancelled${d.from ? ` while ${label(String(d.from)).toLowerCase()}` : ""}. Reason: ${d.reason}`;
    case "ORDER_STATUS":
      return `${d.reference}: ${label(String(d.from))} to ${label(String(d.to)).toLowerCase()}`;
    case "ORDER_PREPARED":
      return `${d.reference}: preparation confirmed`;
    case "ORDER_CREATED":
      return `${d.reference} created, total MVR ${d.total}`;
    default:
      return Object.entries(d).map(([k, v]) => `${k}: ${v}`).join("; ");
  }
}

const RECORD: Record<string, string> = { Product: "Product", Ingredient: "Ingredient", CustomerOrder: "Customer order" };

/** Audit trail: price changes, stock adjustments, order cancellations and order status history, with user and time. */
export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; user?: string; from?: string; to?: string }> }) {
  await requirePermission("audit.view");
  const sp = await searchParams;
  const where: Prisma.AuditLogWhereInput = {
    ...(sp.action ? { action: sp.action } : {}),
    ...(sp.user ? { userId: Number(sp.user) } : {}),
    ...(sp.from || sp.to ? { createdAt: { ...(sp.from ? { gte: new Date(sp.from + "T00:00:00") } : {}), ...(sp.to ? { lte: new Date(sp.to + "T23:59:59") } : {}) } } : {}),
  };
  const [logs, actions, users, products, ingredients] = await Promise.all([
    prisma.auditLog.findMany({ where, include: { user: true }, orderBy: { createdAt: "desc" }, take: 300 }),
    prisma.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
    prisma.user.findMany({ orderBy: { fullName: "asc" } }),
    prisma.product.findMany({ select: { id: true, name: true } }),
    prisma.ingredient.findMany({ select: { id: true, name: true, unit: true } }),
  ]);
  const names: Names = {
    products: new Map(products.map((p) => [String(p.id), p.name])),
    ingredients: new Map(ingredients.map((i) => [String(i.id), { name: i.name, unit: i.unit }])),
  };
  return (
    <>
      <PageHeader title="Audit log" description="Price changes, stock adjustments and order cancellations, with who made them and when" />
      <form className="flex flex-wrap items-center gap-2">
        <NativeSelect name="action" defaultValue={sp.action ?? ""} aria-label="Action">
          <NativeSelectOption value="">All actions</NativeSelectOption>
          {actions.map((a) => <NativeSelectOption key={a.action} value={a.action}>{label(a.action)}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect name="user" defaultValue={sp.user ?? ""} aria-label="User">
          <NativeSelectOption value="">All users</NativeSelectOption>
          {users.map((u) => <NativeSelectOption key={u.id} value={u.id}>{u.fullName}</NativeSelectOption>)}
        </NativeSelect>
        <Input type="date" name="from" defaultValue={sp.from} className="w-40" aria-label="From" />
        <Input type="date" name="to" defaultValue={sp.to} className="w-40" aria-label="To" />
        <Button type="submit" variant="outline">Show</Button>
      </form>
      <Card className="gap-0 py-0">
        {logs.length === 0 ? <EmptyState icon={ScrollText} title="No audit entries match" /> : (
          <Table>
            <TableHeader><TableRow><TableHead className="pl-4">When</TableHead><TableHead>User</TableHead><TableHead>Action</TableHead><TableHead>Record</TableHead><TableHead className="pr-4">What happened</TableHead></TableRow></TableHeader>
            <TableBody>
              {logs.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="pl-4 whitespace-nowrap">{dateTime(l.createdAt)}</TableCell>
                  <TableCell>{l.user.fullName}</TableCell>
                  <TableCell><Indicator tone={tone(l.action)}>{label(l.action)}</Indicator></TableCell>
                  <TableCell className="text-muted-foreground">{RECORD[l.entity] ?? l.entity}</TableCell>
                  <TableCell className="max-w-lg whitespace-normal pr-4">{describe(l.action, l.entityId, l.details, names)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
