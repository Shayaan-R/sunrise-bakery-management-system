import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ROLE_LABELS, dayRange, fmtDate, fmtDateTime } from "@/lib/utils";
import { AdminService } from "@/services/AdminService";
import { saveSettings, saveUser } from "@/app/actions";
import { ActionForm, FormField, FormSheet } from "@/components/forms";
import { EmptyRow, FilterBar, FilterField, PAGE_SIZE, PageHeader, Pager, Section, StatusBadge, TabLinks } from "@/components/layout";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const TABS = [{ value: "users", label: "User Accounts" }, { value: "settings", label: "System Settings" }, { value: "audit", label: "Audit Log" }];
const STAFF_ROLES = ["ADMIN", "MANAGER", "PRODUCTION", "SALES", "INVENTORY"] as const;
const AUDIT_ACTIONS: Record<string, string> = {
  PRICE_CHANGED: "Price change", STOCK_ADJUSTED: "Stock adjustment", ORDER_CANCELLED: "Order cancellation", ORDER_STATUS: "Order status",
  USER_CREATED: "User created", USER_UPDATED: "User updated", SETTINGS_CHANGED: "Settings change",
};
type Params = Record<string, string | undefined>;

export default async function AdminPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireUser("admin.manage");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.value === sp.tab) ? sp.tab! : "users";
  return (
    <>
      <PageHeader title="Administration" description="User accounts and roles, system settings and the audit log." />
      <TabLinks base="/admin" current={tab} tabs={TABS} />
      {tab === "users" && <Users />}
      {tab === "settings" && <Settings />}
      {tab === "audit" && <Audit sp={sp} />}
    </>
  );
}

async function Users() {
  const users = await prisma.user.findMany({ orderBy: [{ role: "asc" }, { username: "asc" }] });
  const fields = (u?: (typeof users)[number]) => (
    <>
      {u && <input type="hidden" name="id" value={u.id} />}
      <FormField name="fullName" label="Full name"><Input id="fullName" name="fullName" defaultValue={u?.fullName} /></FormField>
      <FormField name="username" label="Username"><Input id="username" name="username" defaultValue={u?.username} autoComplete="off" /></FormField>
      <FormField name="role" label="Role">
        <NativeSelect id="role" name="role" defaultValue={u?.role ?? ""} className="w-full">
          <NativeSelectOption value="">Choose a role</NativeSelectOption>
          {STAFF_ROLES.map((r) => <NativeSelectOption key={r} value={r}>{ROLE_LABELS[r]}</NativeSelectOption>)}
        </NativeSelect>
      </FormField>
      <FormField name="password" label={u ? "New password (leave blank to keep the current one)" : "Password"} hint="At least 8 characters. Stored as a hash, never as plain text.">
        <Input id="password" name="password" type="password" autoComplete="new-password" />
      </FormField>
      <FormField name="isActive" label="Account status">
        <NativeSelect id="isActive" name="isActive" defaultValue={u && !u.isActive ? "false" : "true"} className="w-full">
          <NativeSelectOption value="true">Active</NativeSelectOption>
          <NativeSelectOption value="false">Deactivated (cannot sign in)</NativeSelectOption>
        </NativeSelect>
      </FormField>
    </>
  );
  return (
    <Section title="User accounts" action={<FormSheet trigger="Add user" title="Add staff account" action={saveUser} submitLabel="Create account">{fields()}</FormSheet>}>
      <Table>
        <TableHeader><TableRow><TableHead>Username</TableHead><TableHead>Full name</TableHead><TableHead>Role</TableHead><TableHead>Status</TableHead><TableHead>Created</TableHead><TableHead /></TableRow></TableHeader>
        <TableBody>
          {users.map((u) => (
            <TableRow key={u.id}>
              <TableCell className="font-medium">{u.username}</TableCell>
              <TableCell>{u.fullName}</TableCell>
              <TableCell>{ROLE_LABELS[u.role]}</TableCell>
              <TableCell><StatusBadge status={u.isActive ? "ACTIVE" : "Inactive"} /></TableCell>
              <TableCell>{fmtDate(u.createdAt)}</TableCell>
              <TableCell className="text-right">
                {u.role !== "CUSTOMER" && <FormSheet trigger="Edit" title={`Edit ${u.username}`} action={saveUser} submitLabel="Save changes" variant="outline" size="sm">{fields(u)}</FormSheet>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}

async function Settings() {
  const settings = await AdminService.settings();
  return (
    <Section title="System settings">
      <div className="max-w-md">
        <ActionForm action={saveSettings} submitLabel="Save settings">
          <FormField name="customerAccess" label="Customer access" hint="When on, customers can register, browse products, place orders and check their order status.">
            <NativeSelect id="customerAccess" name="customerAccess" defaultValue={String(settings.customerAccess)} className="w-full">
              <NativeSelectOption value="true">On</NativeSelectOption>
              <NativeSelectOption value="false">Off</NativeSelectOption>
            </NativeSelect>
          </FormField>
          <FormField name="nearExpiryDays" label="Near-expiry warning period (days)" hint="Ingredient batches that expire within this many days are flagged as near expiry.">
            <Input id="nearExpiryDays" name="nearExpiryDays" type="number" min="1" max="60" step="1" defaultValue={settings.nearExpiryDays} />
          </FormField>
        </ActionForm>
      </div>
    </Section>
  );
}

async function Audit({ sp }: { sp: Params }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const where = {
    ...(sp.action && AUDIT_ACTIONS[sp.action] ? { action: sp.action } : {}),
    ...(sp.from && sp.to ? { createdAt: dayRange(sp.from, sp.to) } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({ where, include: { user: true }, orderBy: { id: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.auditLog.count({ where }),
  ]);
  return (
    <Section title="Audit log" description="Price changes, stock adjustments, order cancellations and other important actions, with the responsible user and the time. Entries cannot be edited or deleted.">
      <div className="flex flex-col gap-4">
        <FilterBar clearHref="/admin?tab=audit" hidden={{ tab: "audit" }}>
          <FilterField label="Action">
            <NativeSelect name="action" defaultValue={sp.action ?? ""}>
              <NativeSelectOption value="">All actions</NativeSelectOption>
              {Object.entries(AUDIT_ACTIONS).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
            </NativeSelect>
          </FilterField>
          <FilterField label="From"><Input type="date" name="from" defaultValue={sp.from} /></FilterField>
          <FilterField label="To"><Input type="date" name="to" defaultValue={sp.to} /></FilterField>
        </FilterBar>
        <Table>
          <TableHeader><TableRow><TableHead>Date and time</TableHead><TableHead>User</TableHead><TableHead>Action</TableHead><TableHead>Details</TableHead></TableRow></TableHeader>
          <TableBody>
            {rows.length === 0 && <EmptyRow columns={4} text="No audit entries match these filters." />}
            {rows.map((a) => (
              <TableRow key={a.id}>
                <TableCell>{fmtDateTime(a.createdAt)}</TableCell>
                <TableCell>{a.user.fullName}</TableCell>
                <TableCell>{AUDIT_ACTIONS[a.action] ?? a.action}</TableCell>
                <TableCell className="whitespace-normal">{a.details}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pager base="/admin" params={sp} page={page} total={total} />
      </div>
    </Section>
  );
}
