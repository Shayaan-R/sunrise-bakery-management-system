import Link from "next/link";
import { Pencil } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/permissions";
import { date } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Indicator } from "@/components/status-badge";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
      <PageHeader title="User accounts and roles" description={`${users.length} staff accounts and ${customers} customer accounts`} />
      <div className="grid items-start gap-6 xl:grid-cols-[2fr_1fr]">
        <Card className="gap-0 py-0">
          <Table>
            <TableHeader><TableRow><TableHead className="pl-4">Name</TableHead><TableHead>Username</TableHead><TableHead>Role</TableHead><TableHead>Created</TableHead><TableHead>Account</TableHead><TableHead className="pr-4" /></TableRow></TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="pl-4 font-medium">{u.fullName}{u.id === me.id && <span className="font-normal text-muted-foreground"> (you)</span>}<div className="text-xs font-normal text-muted-foreground">{u.email}</div></TableCell>
                  <TableCell>{u.username}</TableCell>
                  <TableCell>{ROLE_LABELS[u.role]}</TableCell>
                  <TableCell>{date(u.createdAt)}</TableCell>
                  <TableCell>{u.isActive ? <Indicator tone="good">Active</Indicator> : <Indicator tone="bad">Deactivated</Indicator>}</TableCell>
                  <TableCell className="pr-4 text-right"><Button variant="ghost" size="icon-sm" asChild><Link href={`/users?edit=${u.id}`} aria-label={`Edit ${u.fullName}`}><Pencil /></Link></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{editing ? `Edit ${editing.fullName}` : "Create a staff account"}</CardTitle>
            {editing && <CardAction><Button variant="ghost" size="sm" asChild><Link href="/users">Cancel</Link></Button></CardAction>}
          </CardHeader>
          <CardContent>
            <ActionForm key={editing?.id ?? "new"} action={saveUser} resetOnSuccess={!editing}>
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <FieldGroup>
                <Field><FieldLabel htmlFor="fullName">Full name</FieldLabel><Input id="fullName" name="fullName" defaultValue={editing?.fullName} required /></Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field><FieldLabel htmlFor="username">Username</FieldLabel><Input id="username" name="username" defaultValue={editing?.username} required /></Field>
                  <Field>
                    <FieldLabel htmlFor="role">Role</FieldLabel>
                    <NativeSelect id="role" name="role" className="w-full" defaultValue={editing?.role ?? ""} required>
                      <NativeSelectOption value="" disabled>Choose a role</NativeSelectOption>
                      {STAFF_ROLES.map((r) => <NativeSelectOption key={r} value={r}>{ROLE_LABELS[r]}</NativeSelectOption>)}
                    </NativeSelect>
                  </Field>
                </div>
                <Field><FieldLabel htmlFor="email">Email</FieldLabel><Input id="email" name="email" type="email" defaultValue={editing?.email ?? ""} /></Field>
                <Field>
                  <FieldLabel htmlFor="password">{editing ? "New password" : "Password"}</FieldLabel>
                  <Input id="password" name="password" type="password" autoComplete="new-password" required={!editing} />
                  <FieldDescription>{editing ? "Leave blank to keep the current password. " : ""}At least 8 characters, with a letter and a number.</FieldDescription>
                </Field>
                {editing && (
                  <Field orientation="horizontal">
                    <Checkbox id="isActive" name="isActive" defaultChecked={editing.isActive} />
                    <FieldLabel htmlFor="isActive" className="font-normal">Account active</FieldLabel>
                  </Field>
                )}
                <div><SubmitButton>{editing ? "Save account" : "Create account"}</SubmitButton></div>
              </FieldGroup>
            </ActionForm>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
