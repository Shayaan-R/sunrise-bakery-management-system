import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { ROLE_LABELS, PERMISSIONS } from "@/lib/permissions";
import { date } from "@/lib/format";
import { PageHeader, Section, Badge, Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/form";
import { saveUser } from "@/app/actions/users";

const STAFF_ROLES = ["ADMIN", "MANAGER", "PRODUCTION", "SALES", "INVENTORY"] as const;

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const me = await requirePermission("users.manage");
  const { edit } = await searchParams;
  const [users, customers] = await Promise.all([
    prisma.user.findMany({ where: { role: { not: "CUSTOMER" } }, orderBy: [{ role: "asc" }, { fullName: "asc" }] }),
    prisma.user.count({ where: { role: "CUSTOMER" } }),
  ]);
  const editing = edit ? users.find((u) => u.id === Number(edit)) : undefined;

  return (
    <>
      <PageHeader title="User accounts & roles" subtitle={`${users.length} staff accounts · ${customers} customer accounts`} />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Section title="Staff accounts">
          <table className="table">
            <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Created</th><th>Status</th><th /></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="font-medium">{u.fullName}{u.id === me.id && <span className="text-xs text-stone-500"> (you)</span>}<div className="text-xs text-stone-500">{u.email}</div></td>
                  <td className="font-mono text-xs">{u.username}</td>
                  <td>{ROLE_LABELS[u.role]}</td>
                  <td>{date(u.createdAt)}</td>
                  <td>{u.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>}</td>
                  <td><Link href={`/users?edit=${u.id}`} className="link text-xs">Edit</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
        <Section title={editing ? `Edit ${editing.fullName}` : "Create staff account"} actions={editing && <Link href="/users" className="link text-xs">Cancel</Link>}>
          <ActionForm key={editing?.id ?? "new"} action={saveUser} className="space-y-3 p-5" resetOnSuccess={!editing}>
            {editing && <input type="hidden" name="id" value={editing.id} />}
            <Field label="Full name"><input name="fullName" className="input" defaultValue={editing?.fullName} required /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Username"><input name="username" className="input" defaultValue={editing?.username} required /></Field>
              <Field label="Role">
                <select name="role" className="input" defaultValue={editing?.role ?? ""} required>
                  <option value="" disabled>Select…</option>
                  {STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Email"><input name="email" type="email" className="input" defaultValue={editing?.email ?? ""} /></Field>
            <Field label={editing ? "New password (leave blank to keep)" : "Initial password"} hint="At least 8 characters with a letter and a number. Stored as a bcrypt hash.">
              <input name="password" type="password" className="input" autoComplete="new-password" required={!editing} />
            </Field>
            {editing && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isActive" defaultChecked={editing.isActive} /> Account active</label>}
            <SubmitButton>{editing ? "Save account" : "Create account"}</SubmitButton>
          </ActionForm>
        </Section>
      </div>
      <Section title="Role permissions" className="mt-6">
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Permission</th>{STAFF_ROLES.map((r) => <th key={r} className="text-center">{ROLE_LABELS[r]}</th>)}</tr></thead>
            <tbody>
              {Object.entries(PERMISSIONS).filter(([k]) => k !== "shop.use").map(([k, roles]) => (
                <tr key={k}><td className="font-mono text-xs">{k}</td>{STAFF_ROLES.map((r) => <td key={r} className="text-center">{(roles as readonly string[]).includes(r) ? <span className="text-emerald-600">✓</span> : <span className="text-stone-300">—</span>}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
