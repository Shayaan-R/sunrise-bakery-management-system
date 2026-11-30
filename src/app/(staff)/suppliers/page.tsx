import Link from "next/link";
import { Pencil } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { date } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Indicator } from "@/components/status-badge";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { saveSupplier } from "@/app/actions/inventory";

export default async function SuppliersPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const user = await requirePermission("suppliers.view");
  const { edit } = await searchParams;
  const suppliers = await prisma.supplier.findMany({
    include: { _count: { select: { ingredients: true } }, deliveries: { orderBy: { deliveryDate: "desc" }, take: 1 } },
    orderBy: { name: "asc" },
  });
  const editing = edit ? suppliers.find((s) => s.id === Number(edit)) : undefined;
  const manage = can(user.role, "suppliers.manage");

  return (
    <>
      <PageHeader title="Suppliers" description={`${suppliers.length} registered ingredient suppliers`} />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Card className="gap-0 py-0">
          <Table>
            <TableHeader><TableRow><TableHead className="pl-4">Name</TableHead><TableHead>Contact</TableHead><TableHead>Phone and email</TableHead><TableHead className="text-right">Ingredients</TableHead><TableHead>Last delivery</TableHead><TableHead>Status</TableHead><TableHead className="pr-4" /></TableRow></TableHeader>
            <TableBody>
              {suppliers.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="pl-4 font-medium">{s.name}</TableCell>
                  <TableCell>{s.contactPerson}</TableCell>
                  <TableCell>{s.phone}<div className="text-xs text-muted-foreground">{s.email}</div></TableCell>
                  <TableCell className="text-right tabular-nums">{s._count.ingredients}</TableCell>
                  <TableCell>{date(s.deliveries[0]?.deliveryDate)}</TableCell>
                  <TableCell>{s.isActive ? <Indicator tone="good">Active</Indicator> : <Indicator>Inactive</Indicator>}</TableCell>
                  <TableCell className="pr-4 text-right">
                    {manage && <Button variant="ghost" size="icon-sm" asChild><Link href={`/suppliers?edit=${s.id}`} aria-label={`Edit ${s.name}`}><Pencil /></Link></Button>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        {manage && (
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>{editing ? `Edit ${editing.name}` : "Register a supplier"}</CardTitle>
              {editing && <CardAction><Button variant="ghost" size="sm" asChild><Link href="/suppliers">Cancel</Link></Button></CardAction>}
            </CardHeader>
            <CardContent>
              <ActionForm key={editing?.id ?? "new"} action={saveSupplier} resetOnSuccess={!editing}>
                {editing && <input type="hidden" name="id" value={editing.id} />}
                <FieldGroup>
                  <Field><FieldLabel htmlFor="name">Supplier name</FieldLabel><Input id="name" name="name" defaultValue={editing?.name} required /></Field>
                  <Field><FieldLabel htmlFor="contactPerson">Contact person</FieldLabel><Input id="contactPerson" name="contactPerson" defaultValue={editing?.contactPerson ?? ""} /></Field>
                  <div className="grid grid-cols-2 gap-4">
                    <Field><FieldLabel htmlFor="phone">Phone</FieldLabel><Input id="phone" name="phone" defaultValue={editing?.phone ?? ""} /></Field>
                    <Field><FieldLabel htmlFor="email">Email</FieldLabel><Input id="email" name="email" type="email" defaultValue={editing?.email ?? ""} /></Field>
                  </div>
                  <Field><FieldLabel htmlFor="address">Address</FieldLabel><Input id="address" name="address" defaultValue={editing?.address ?? ""} /></Field>
                  {editing && (
                    <Field orientation="horizontal">
                      <Checkbox id="isActive" name="isActive" defaultChecked={editing.isActive} />
                      <FieldLabel htmlFor="isActive" className="font-normal">Active supplier</FieldLabel>
                    </Field>
                  )}
                  <div><SubmitButton>{editing ? "Save supplier" : "Register supplier"}</SubmitButton></div>
                </FieldGroup>
              </ActionForm>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
