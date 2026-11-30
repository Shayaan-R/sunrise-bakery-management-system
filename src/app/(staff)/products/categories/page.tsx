import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader, Section, Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/form";
import { addCategory } from "@/app/actions/products";

export default async function Categories() {
  await requirePermission("products.manage");
  const cats = await prisma.productCategory.findMany({ include: { _count: { select: { products: true } } }, orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader title="Product categories" actions={<Link href="/products" className="btn-secondary">Back to catalogue</Link>} />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Section title="Categories">
          <table className="table">
            <thead><tr><th>Name</th><th>Description</th><th className="text-right">Products</th></tr></thead>
            <tbody>{cats.map((c) => <tr key={c.id}><td className="font-medium">{c.name}</td><td className="text-stone-500">{c.description}</td><td className="text-right">{c._count.products}</td></tr>)}</tbody>
          </table>
        </Section>
        <Section title="Add category">
          <ActionForm action={addCategory} className="space-y-3 p-5" resetOnSuccess>
            <Field label="Name"><input name="name" className="input" required /></Field>
            <Field label="Description"><input name="description" className="input" /></Field>
            <SubmitButton>Add category</SubmitButton>
          </ActionForm>
        </Section>
      </div>
    </>
  );
}
