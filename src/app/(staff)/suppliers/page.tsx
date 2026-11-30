import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { date } from "@/lib/format";
import { PageHeader, Section, Badge, Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/form";
import { saveSupplier } from "@/app/actions/inventory";

export default async function SuppliersPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const user = await requirePermission("suppliers.view");
  const { edit } = await searchParams;
  const suppliers = await prisma.supplier.findMany({
    include: { _count: { select: { ingredients: true, deliveries: true } }, deliveries: { orderBy: { deliveryDate: "desc" }, take: 1 } },
    orderBy: { name: "asc" },
  });
  const editing = edit ? suppliers.find((s) => s.id === Number(edit)) : undefined;
  const manage = can(user.role, "suppliers.manage");

  return (
    <>
      <PageHeader title="Suppliers" subtitle="Registered ingredient suppliers" />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Section title={`${suppliers.length} suppliers`}>
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Name</th><th>Contact</th><th>Phone / Email</th><th className="text-right">Ingredients</th><th>Last delivery</th><th>Status</th><th /></tr></thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="font-medium">{s.name}</td>
                    <td>{s.contactPerson}</td>
                    <td className="text-xs">{s.phone}<div className="text-stone-500">{s.email}</div></td>
                    <td className="text-right">{s._count.ingredients}</td>
                    <td>{date(s.deliveries[0]?.deliveryDate)}</td>
                    <td>{s.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</td>
                    <td>{manage && <Link href={`/suppliers?edit=${s.id}`} className="link text-xs">Edit</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
        {manage && (
          <Section title={editing ? `Edit ${editing.name}` : "Register supplier"} actions={editing && <Link href="/suppliers" className="link text-xs">Cancel</Link>}>
            <ActionForm key={editing?.id ?? "new"} action={saveSupplier} className="space-y-3 p-5" resetOnSuccess={!editing}>
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <Field label="Supplier name"><input name="name" className="input" defaultValue={editing?.name} required /></Field>
              <Field label="Contact person"><input name="contactPerson" className="input" defaultValue={editing?.contactPerson ?? ""} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Phone"><input name="phone" className="input" defaultValue={editing?.phone ?? ""} /></Field>
                <Field label="Email"><input name="email" type="email" className="input" defaultValue={editing?.email ?? ""} /></Field>
              </div>
              <Field label="Address"><input name="address" className="input" defaultValue={editing?.address ?? ""} /></Field>
              {editing && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isActive" defaultChecked={editing.isActive} /> Active</label>}
              <SubmitButton>{editing ? "Save supplier" : "Register supplier"}</SubmitButton>
            </ActionForm>
          </Section>
        )}
      </div>
    </>
  );
}
