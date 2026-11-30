import { prisma } from "@/lib/db";
import { requireUser, can } from "@/lib/auth";
import { money } from "@/lib/utils";
import { ProductService } from "@/services/ProductService";
import { saveCategory, saveProduct, setProductActive } from "@/app/actions";
import { ActionButton, FormField, FormSheet } from "@/components/forms";
import { EmptyRow, FilterBar, FilterField, PAGE_SIZE, PageHeader, Pager, Section, StatusBadge, TabLinks } from "@/components/layout";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Category = { id: number; name: string };
type ProductValues = { id: number; code: string; name: string; categoryId: number; description: string; sellingPrice: number };

function ProductFields({ categories, product, canChangePrice }: { categories: Category[]; product?: ProductValues; canChangePrice: boolean }) {
  return (
    <>
      {product && <input type="hidden" name="id" value={product.id} />}
      <FormField name="code" label="Product code" hint="Must be unique, for example BR-001.">
        <Input id="code" name="code" defaultValue={product?.code} />
      </FormField>
      <FormField name="name" label="Name"><Input id="name" name="name" defaultValue={product?.name} /></FormField>
      <FormField name="categoryId" label="Category">
        <NativeSelect id="categoryId" name="categoryId" defaultValue={product?.categoryId ?? ""} className="w-full">
          <NativeSelectOption value="">Choose a category</NativeSelectOption>
          {categories.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
        </NativeSelect>
      </FormField>
      <FormField name="description" label="Description"><Textarea id="description" name="description" rows={3} defaultValue={product?.description} /></FormField>
      <FormField name="sellingPrice" label="Selling price (MVR)" hint={product ? "Price changes are recorded in the audit log." : undefined}>
        <Input id="sellingPrice" name="sellingPrice" type="number" min="0" step="0.01" defaultValue={product?.sellingPrice} readOnly={!!product && !canChangePrice} />
      </FormField>
    </>
  );
}

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser("products.view");
  const sp = await searchParams;
  const tab = sp.tab === "categories" ? "categories" : "products";
  const canManage = can(user.role, "products.manage");
  const categories = await prisma.productCategory.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { products: true } } } });
  const page = Math.max(1, Number(sp.page) || 1);
  const where = {
    ...(sp.q ? { OR: [{ code: { contains: sp.q } }, { name: { contains: sp.q } }] } : {}),
    ...(Number(sp.category) ? { categoryId: Number(sp.category) } : {}),
    ...(sp.status === "active" ? { isActive: true } : sp.status === "inactive" ? { isActive: false } : {}),
  };
  const [products, total] = await Promise.all([
    prisma.product.findMany({ where, include: { category: true }, orderBy: { code: "asc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.product.count({ where }),
  ]);

  return (
    <>
      <PageHeader title="Product Catalogue" description="Products sold by the bakery, with their prices and current availability.">
        {canManage && tab === "products" && (
          <FormSheet trigger="Add product" title="Add product" action={saveProduct} submitLabel="Save product">
            <ProductFields categories={categories} canChangePrice />
          </FormSheet>
        )}
        {canManage && tab === "categories" && (
          <FormSheet trigger="Add category" title="Add category" action={saveCategory} submitLabel="Save category">
            <FormField name="name" label="Category name"><Input id="name" name="name" /></FormField>
          </FormSheet>
        )}
      </PageHeader>
      {canManage && <TabLinks base="/products" current={tab} tabs={[{ value: "products", label: "Products" }, { value: "categories", label: "Categories" }]} />}

      {tab === "products" ? (
        <Section title="Products">
          <div className="flex flex-col gap-4">
            <FilterBar clearHref="/products">
              <FilterField label="Search code or name"><Input name="q" defaultValue={sp.q} className="w-56" /></FilterField>
              <FilterField label="Category">
                <NativeSelect name="category" defaultValue={sp.category ?? ""}>
                  <NativeSelectOption value="">All categories</NativeSelectOption>
                  {categories.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
                </NativeSelect>
              </FilterField>
              <FilterField label="Status">
                <NativeSelect name="status" defaultValue={sp.status ?? ""}>
                  <NativeSelectOption value="">Active and inactive</NativeSelectOption>
                  <NativeSelectOption value="active">Active</NativeSelectOption>
                  <NativeSelectOption value="inactive">Inactive</NativeSelectOption>
                </NativeSelect>
              </FilterField>
            </FilterBar>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead><TableHead>Name</TableHead><TableHead>Category</TableHead><TableHead>Description</TableHead>
                  <TableHead className="text-right">Selling price</TableHead><TableHead className="text-right">In stock</TableHead>
                  <TableHead>Availability</TableHead><TableHead>Status</TableHead>{canManage && <TableHead />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.length === 0 && <EmptyRow columns={9} text="No products match these filters." />}
                {products.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.code}</TableCell>
                    <TableCell>{p.name}</TableCell>
                    <TableCell>{p.category.name}</TableCell>
                    <TableCell className="max-w-64 whitespace-normal text-muted-foreground">{p.description}</TableCell>
                    <TableCell className="text-right">{money(p.sellingPrice)}</TableCell>
                    <TableCell className="text-right">{p.stockQty}</TableCell>
                    <TableCell><StatusBadge status={ProductService.availability(p)} /></TableCell>
                    <TableCell><StatusBadge status={p.isActive ? "ACTIVE" : "Inactive"} /></TableCell>
                    {canManage && (
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <FormSheet trigger="Edit" title={`Edit ${p.code}`} action={saveProduct} submitLabel="Save changes" variant="outline" size="sm">
                            <ProductFields categories={categories} canChangePrice={can(user.role, "products.changePrice")} product={{ ...p, sellingPrice: Number(p.sellingPrice) }} />
                          </FormSheet>
                          <ActionButton action={setProductActive} values={{ id: p.id, active: !p.isActive }} label={p.isActive ? "Deactivate" : "Reactivate"} />
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager base="/products" params={sp} page={page} total={total} />
          </div>
        </Section>
      ) : (
        <Section title="Product categories">
          <Table>
            <TableHeader><TableRow><TableHead>Category</TableHead><TableHead className="text-right">Products</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {categories.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-right">{c._count.products}</TableCell>
                  <TableCell className="text-right">
                    <FormSheet trigger="Rename" title="Rename category" action={saveCategory} submitLabel="Save category" variant="outline" size="sm">
                      <input type="hidden" name="id" value={c.id} />
                      <FormField name="name" label="Category name"><Input id="name" name="name" defaultValue={c.name} /></FormField>
                    </FormSheet>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      )}
    </>
  );
}
