import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { dateTime, label } from "@/lib/format";
import { PageHeader, Empty, Badge, type Tone } from "@/components/ui";
import type { Prisma } from "@prisma/client";

const tone = (a: string): Tone => (a.includes("CANCEL") || a.includes("DEACTIVATED") || a.includes("DISPOSED") ? "red" : a.includes("PRICE") || a.includes("ADJUSTMENT") || a.includes("WASTE") ? "amber" : a.includes("CREATED") ? "green" : "gray");

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; user?: string; from?: string; to?: string }> }) {
  await requirePermission("audit.view");
  const sp = await searchParams;
  const where: Prisma.AuditLogWhereInput = {
    ...(sp.action ? { action: sp.action } : {}),
    ...(sp.user ? { userId: Number(sp.user) } : {}),
    ...(sp.from || sp.to ? { createdAt: { ...(sp.from ? { gte: new Date(sp.from + "T00:00:00") } : {}), ...(sp.to ? { lte: new Date(sp.to + "T23:59:59") } : {}) } } : {}),
  };
  const [logs, actions, users] = await Promise.all([
    prisma.auditLog.findMany({ where, include: { user: true }, orderBy: { createdAt: "desc" }, take: 300 }),
    prisma.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
    prisma.user.findMany({ where: { role: { not: "CUSTOMER" } }, orderBy: { fullName: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title="Audit log" subtitle="Price changes, stock adjustments, cancellations and other important actions, with user and time" />
      <form className="card card-pad mb-4 grid gap-3 sm:grid-cols-[1fr_1fr_160px_160px_auto]">
        <select name="action" defaultValue={sp.action ?? ""} className="input"><option value="">All actions</option>{actions.map((a) => <option key={a.action} value={a.action}>{label(a.action)}</option>)}</select>
        <select name="user" defaultValue={sp.user ?? ""} className="input"><option value="">All users</option>{users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}</select>
        <input type="date" name="from" defaultValue={sp.from} className="input" aria-label="From" />
        <input type="date" name="to" defaultValue={sp.to} className="input" aria-label="To" />
        <button className="btn-secondary">Filter</button>
      </form>
      <div className="card overflow-x-auto">
        {logs.length === 0 ? <Empty>No audit entries.</Empty> : (
          <table className="table">
            <thead><tr><th>When</th><th>User</th><th>Action</th><th>Record</th><th>Details</th></tr></thead>
            <tbody>
              {logs.map((l) => {
                let details = l.details ?? "";
                try { details = Object.entries(JSON.parse(details)).map(([k, v]) => `${k}: ${v}`).join(" · "); } catch {}
                return (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap">{dateTime(l.createdAt)}</td>
                    <td>{l.user.fullName}</td>
                    <td><Badge tone={tone(l.action)}>{label(l.action)}</Badge></td>
                    <td className="text-xs">{l.entity} #{l.entityId}</td>
                    <td className="text-xs text-stone-600">{details}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
