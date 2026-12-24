// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ROLE_LABELS, dayRange, fmtDate, fmtDateTime } from "@/lib/utils";
import { AdminService } from "@/services/AdminService";
import { saveCustomer, saveSettings, saveUser } from "@/app/actions";
import { Choice, ActionForm, FormField, FormSheet, DatePicker } from "@/components/forms";
import { EmptyRow, FilterBar, FilterField, PAGE_SIZE, PageHeader, Pager, Section, SortHead, StatusBadge, TabLinks } from "@/components/layout";
import { readSort, sortRows, type SortDir } from "@/lib/sort";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const TABS = [{ value: "users", label: "Staff Accounts" }, { value: "customers", label: "Customer Accounts" }, { value: "settings", label: "System Settings" }, { value: "audit", label: "Audit Log" }];
const STAFF_ROLES = ["ADMIN", "MANAGER", "PRODUCTION", "SALES", "INVENTORY"] as const;
const AUDIT_ACTIONS: Record<string, string> = {
  PRICE_CHANGED: "Price change", STOCK_ADJUSTED: "Stock adjustment", STOCK_WRITTEN_OFF: "Product write-off", ORDER_CANCELLED: "Order cancellation", ORDER_STATUS: "Order status",
  USER_CREATED: "User created", USER_UPDATED: "User updated", CUSTOMER_UPDATED: "Customer updated", PASSWORD_CHANGED: "Password changed", SETTINGS_CHANGED: "Settings change",
  SIGN_IN_FAILED: "Wrong password", SIGNED_IN: "Signed in after wrong passwords",
};
type Params = Record<string, string | undefined>;

export default async function AdminPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireUser("admin.manage");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.value === sp.tab) ? sp.tab! : "users";
  return (
    <>
      <PageHeader title="Administration" description="Staff and customer accounts, system settings and the audit log." />
      <TabLinks base="/admin" current={tab} tabs={TABS} />
      {tab === "users" && <Users sp={sp} />}
      {tab === "customers" && <Customers sp={sp} />}
      {tab === "settings" && <Settings />}
      {tab === "audit" && <Audit sp={sp} />}
    </>
  );
}

async function Users({ sp }: { sp: Params }) {
  const t = { base: "/admin", params: sp, sort: readSort(sp, ["username", "name", "role", "status", "created"], { key: "role", dir: "asc" }) };
  const users = sortRows(await prisma.user.findMany({ where: { role: { not: "CUSTOMER" } }, orderBy: [{ role: "asc" }, { username: "asc" }] }), t.sort, {
    username: (u) => u.username, name: (u) => u.fullName, role: (u) => ROLE_LABELS[u.role] ?? u.role, status: (u) => u.isActive, created: (u) => u.createdAt,
  });
  const fields = (u?: (typeof users)[number]) => (
    <>
      {u && <input type="hidden" name="id" value={u.id} />}
      <FormField name="fullName" label="Full name"><Input id="fullName" name="fullName" defaultValue={u?.fullName} /></FormField>
      <FormField name="username" label="Username"><Input id="username" name="username" defaultValue={u?.username} autoComplete="off" /></FormField>
      <FormField name="role" label="Role">
        <Choice id="role" name="role" defaultValue={u?.role ?? ""} className="w-full" placeholder="Choose a role" options={STAFF_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} />
      </FormField>
      <FormField name="password" label={u ? "New password (leave blank to keep the current one)" : "Password"} hint="At least 8 characters. Stored as a hash, never as plain text.">
        <Input id="password" name="password" type="password" autoComplete="new-password" />
      </FormField>
      <FormField name="isActive" label="Account status">
        <Choice id="isActive" name="isActive" defaultValue={u && !u.isActive ? "false" : "true"} className="w-full" options={[{ value: "true", label: "Active" }, { value: "false", label: "Deactivated (cannot sign in)" }]} />
      </FormField>
    </>
  );
  return (
    <Section title="Staff accounts" description="Customers manage their own online accounts; correct their details on Customer Accounts." action={<FormSheet trigger="Add user" title="Add staff account" action={saveUser} submitLabel="Create account">{fields()}</FormSheet>}>
      <Table>
        <TableHeader><TableRow><SortHead table={t} column="username" label="Username" /><SortHead table={t} column="name" label="Full name" /><SortHead table={t} column="role" label="Role" /><SortHead table={t} column="status" label="Status" first="desc" /><SortHead table={t} column="created" label="Created" first="desc" /><TableHead /></TableRow></TableHeader>
        <TableBody>
          {users.map((u) => (
            <TableRow key={u.id}>
              <TableCell className="font-medium">{u.username}</TableCell>
              <TableCell>{u.fullName}</TableCell>
              <TableCell>{ROLE_LABELS[u.role]}</TableCell>
              <TableCell><StatusBadge status={u.isActive ? "ACTIVE" : "Inactive"} /></TableCell>
              <TableCell>{fmtDate(u.createdAt)}</TableCell>
              <TableCell className="text-right">
                {<FormSheet trigger="Edit" title={`Edit ${u.username}`} action={saveUser} submitLabel="Save changes" variant="outline" size="sm">{fields(u)}</FormSheet>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}

const CUSTOMER_SORT: Record<string, (d: SortDir) => object> = {
  name: (d) => ({ name: d }),
  phone: (d) => ({ phone: d }),
  email: (d) => ({ email: d }),
  username: (d) => ({ user: { username: d } }),
  orders: (d) => ({ orders: { _count: d } }),
};

/** Every customer, including walk-in customers without an online account. The administrator can correct their details. */
async function Customers({ sp }: { sp: Params }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const t = { base: "/admin", params: sp, sort: readSort(sp, Object.keys(CUSTOMER_SORT), { key: "name", dir: "asc" }) };
  const where = {
    ...(sp.q ? { OR: [{ name: { contains: sp.q } }, { phone: { contains: sp.q } }, { email: { contains: sp.q } }, { user: { username: { contains: sp.q } } }] } : {}),
    ...(sp.account === "online" ? { userId: { not: null } } : sp.account === "walkin" ? { userId: null } : {}),
  };
  const [customers, total] = await Promise.all([
    prisma.customer.findMany({ where, include: { user: true, _count: { select: { orders: true } } }, orderBy: [CUSTOMER_SORT[t.sort.key](t.sort.dir), { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.customer.count({ where }),
  ]);
  return (
    <Section title="Customer accounts" description="Customers who registered online or ordered at the counter. Correct their details, deactivate an online account or reset its password.">
      <div className="flex flex-col gap-4">
        <FilterBar clearHref="/admin?tab=customers" hidden={{ tab: "customers" }}>
          <FilterField label="Search name, phone, email or username"><Input name="q" defaultValue={sp.q} className="w-64" /></FilterField>
          <FilterField label="Account">
            <Choice name="account" defaultValue={sp.account ?? ""} className="w-44" emptyLabel="All customers" options={[{ value: "online", label: "Online account" }, { value: "walkin", label: "Walk-in, no account" }]} />
          </FilterField>
        </FilterBar>
        <Table>
          <TableHeader>
            <TableRow>
              <SortHead table={t} column="name" label="Name" /><SortHead table={t} column="phone" label="Phone" /><SortHead table={t} column="email" label="Email" />
              <SortHead table={t} column="username" label="Online account" /><TableHead>Status</TableHead><SortHead table={t} column="orders" label="Orders" align="right" first="desc" /><TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.length === 0 && <EmptyRow columns={7} text="No customers match these filters." />}
            {customers.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell>{c.phone}</TableCell>
                <TableCell>{c.email ?? "-"}</TableCell>
                <TableCell>{c.user ? c.user.username : <span className="text-muted-foreground">Walk-in, no account</span>}</TableCell>
                <TableCell>{c.user ? <StatusBadge status={c.user.isActive ? "ACTIVE" : "Inactive"} /> : "-"}</TableCell>
                <TableCell className="text-right">{c._count.orders}</TableCell>
                <TableCell className="text-right">
                  <FormSheet trigger="Edit" title={`Edit ${c.name}`} description={c.user ? "Changes to the name also show on the customer's account." : "This customer has no online account. They can register with the same phone number to see these orders."} action={saveCustomer} submitLabel="Save changes" variant="outline" size="sm">
                    <input type="hidden" name="id" value={c.id} />
                    <FormField name="name" label="Name"><Input id="name" name="name" defaultValue={c.name} /></FormField>
                    <FormField name="phone" label="Phone" hint="Used to find the customer at the counter. Must be unique."><Input id="phone" name="phone" type="tel" defaultValue={c.phone} /></FormField>
                    <FormField name="email" label="Email (optional)"><Input id="email" name="email" type="email" defaultValue={c.email ?? ""} /></FormField>
                    {c.user && (
                      <>
                        <FormField name="username" label="Username"><Input id="username" name="username" defaultValue={c.user.username} autoComplete="off" /></FormField>
                        <FormField name="isActive" label="Account status">
                          <Choice id="isActive" name="isActive" defaultValue={c.user.isActive ? "true" : "false"} className="w-full" options={[{ value: "true", label: "Active" }, { value: "false", label: "Deactivated (cannot sign in)" }]} />
                        </FormField>
                        <FormField name="password" label="New password (leave blank to keep the current one)" hint="At least 8 characters. Tell the customer the new password; they can change it after signing in.">
                          <Input id="password" name="password" type="password" autoComplete="new-password" />
                        </FormField>
                      </>
                    )}
                  </FormSheet>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pager base="/admin" params={sp} page={page} total={total} />
      </div>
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
            <Choice id="customerAccess" name="customerAccess" defaultValue={String(settings.customerAccess)} className="w-full" options={[{ value: "true", label: "On" }, { value: "false", label: "Off" }]} />
          </FormField>
          <FormField name="nearExpiryDays" label="Near-expiry warning period (days)" hint="Ingredient batches that expire within this many days are flagged as near expiry.">
            <Input id="nearExpiryDays" name="nearExpiryDays" type="number" min="1" max="60" step="1" defaultValue={settings.nearExpiryDays} />
          </FormField>
        </ActionForm>
      </div>
    </Section>
  );
}

const AUDIT_SORT: Record<string, (d: SortDir) => object> = {
  date: (d) => ({ createdAt: d }),
  user: (d) => ({ user: { fullName: d } }),
  action: (d) => ({ action: d }),
};

async function Audit({ sp }: { sp: Params }) {
  const t = { base: "/admin", params: sp, sort: readSort(sp, Object.keys(AUDIT_SORT), { key: "date", dir: "desc" }) };
  const page = Math.max(1, Number(sp.page) || 1);
  const where = {
    ...(sp.action && AUDIT_ACTIONS[sp.action] ? { action: sp.action } : {}),
    ...(sp.from && sp.to ? { createdAt: dayRange(sp.from, sp.to) } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({ where, include: { user: true }, orderBy: [AUDIT_SORT[t.sort.key](t.sort.dir), { id: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.auditLog.count({ where }),
  ]);
  return (
    <Section title="Audit log" description="Price changes, stock adjustments, order cancellations and other important actions, with the responsible user and the time. Entries cannot be edited or deleted.">
      <div className="flex flex-col gap-4">
        <FilterBar clearHref="/admin?tab=audit" hidden={{ tab: "audit" }}>
          <FilterField label="Action">
            <Choice name="action" defaultValue={sp.action ?? ""} className="w-44" emptyLabel="All actions" options={Object.entries(AUDIT_ACTIONS).map(([value, label]) => ({ value, label }))} />
          </FilterField>
          <FilterField label="From"><DatePicker name="from" defaultValue={sp.from} clearable placeholder="Any date" className="w-40" /></FilterField>
          <FilterField label="To"><DatePicker name="to" defaultValue={sp.to} clearable placeholder="Any date" className="w-40" /></FilterField>
        </FilterBar>
        <Table>
          <TableHeader><TableRow><SortHead table={t} column="date" label="Date and time" first="desc" /><SortHead table={t} column="user" label="User" /><SortHead table={t} column="action" label="Action" /><TableHead>Details</TableHead></TableRow></TableHeader>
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
