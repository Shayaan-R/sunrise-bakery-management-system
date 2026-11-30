import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addCategory } from "@/app/actions/products";

export default async function Categories() {
  await requirePermission("products.manage");
  const cats = await prisma.productCategory.findMany({ include: { _count: { select: { products: true } } }, orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader title="Product categories" back={{ href: "/products", label: "Product catalogue" }} />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card className="gap-0 py-0">
          <Table>
            <TableHeader><TableRow><TableHead className="pl-4">Name</TableHead><TableHead>Description</TableHead><TableHead className="pr-4 text-right">Products</TableHead></TableRow></TableHeader>
            <TableBody>
              {cats.map((c) => (
                <TableRow key={c.id}><TableCell className="pl-4 font-medium">{c.name}</TableCell><TableCell className="text-muted-foreground">{c.description}</TableCell><TableCell className="pr-4 text-right tabular-nums">{c._count.products}</TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        <Card className="h-fit">
          <CardHeader><CardTitle>Add category</CardTitle></CardHeader>
          <CardContent>
            <ActionForm action={addCategory} resetOnSuccess>
              <FieldGroup>
                <Field><FieldLabel htmlFor="name">Name</FieldLabel><Input id="name" name="name" required /></Field>
                <Field><FieldLabel htmlFor="description">Description</FieldLabel><Input id="description" name="description" /></Field>
                <div><SubmitButton>Add category</SubmitButton></div>
              </FieldGroup>
            </ActionForm>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
