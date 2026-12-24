// Module owner: Ismail Firushan Mohamed (25050143). Practice project, written with AI assistance.
import { prisma } from "@/lib/db";
import { requireUser, can } from "@/lib/auth";
import { money } from "@/lib/utils";
import { ProductService } from "@/services/ProductService";
import { saveCategory, saveProduct, setProductActive, writeOffProduct } from "@/app/actions";
import { Choice, ActionButton, FormField, FormSheet } from "@/components/forms";
import { EmptyRow, FilterBar, FilterField, PAGE_SIZE, PageHeader, Pager, ProductImage, Section, SortHead, StatusBadge, TabLinks } from "@/components/layout";
import { readSort, sortRows, type SortDir } from "@/lib/sort";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Category = { id: number; name: string };
type ProductValues = { id: number; code: string; name: string; categoryId: number; description: string; sellingPrice: number; imageUpdatedAt: Date | null };

function ProductFields({ categories, product, canChangePrice }: { categories: Category[]; product?: ProductValues; canChangePrice: boolean }) {
  return (
    <>
      {product && <input type="hidden" name="id" value={product.id} />}
      <FormField name="code" label="Product code" hint="Must be unique, for example BR-001.">
        <Input id="code" name="code" defaultValue={product?.code} />
      </FormField>
      <FormField name="name" label="Name"><Input id="name" name="name" defaultValue={product?.name} /></FormField>
      <FormField name="categoryId" label="Category">
        <Choice id="categoryId" name="categoryId" defaultValue={product?.categoryId ?? ""} className="w-full" placeholder="Choose a category" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
      </FormField>
      <FormField name="description" label="Description"><Textarea id="description" name="description" rows={3} defaultValue={product?.description} /></FormField>
      <FormField name="sellingPrice" label="Selling price (MVR)" hint={product ? "Price changes are recorded in the audit log." : undefined}>
        <Input id="sellingPrice" name="sellingPrice" type="number" min="0" step="0.01" defaultValue={product?.sellingPrice} readOnly={!!product && !canChangePrice} />
      </FormField>
      <FormField name="image" label="Photo (optional)" hint="JPEG, PNG or WebP, up to 2 MB. Shown in the catalogue, at the counter and in the customer shop.">
        <div className="flex items-center gap-3">
          {product && <ProductImage product={{ id: product.id, name: product.name, imageUpdatedAt: product.imageUpdatedAt }} className="size-16 shrink-0" />}
          <Input id="image" name="image" type="file" accept="image/jpeg,image/png,image/webp" />
        </div>
      </FormField>
      {product?.imageUpdatedAt && (
        <label className="flex items-center gap-2 text-sm"><Checkbox name="removeImage" />Remove the current photo</label>
      )}
    </>
  );
}

const PRODUCT_ORDER: Record<string, (d: SortDir) => object> = {
  code: (d) => ({ code: d }),
  name: (d) => ({ name: d }),
  price: (d) => ({ sellingPrice: d }),
  stock: (d) => ({ stockQty: d }),
};

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser("products.view");
  const sp = await searchParams;
  const tab = sp.tab === "categories" ? "categories" : "products";
  const canManage = can(user.role, "products.manage");
  const canWriteOff = can(user.role, "products.writeOff");
  const showActions = canManage || canWriteOff;
  const categories = await prisma.productCategory.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { products: true } } } });
  const page = Math.max(1, Number(sp.page) || 1);
  const where = {
    ...(sp.q ? { OR: [{ code: { contains: sp.q } }, { name: { contains: sp.q } }] } : {}),
    ...(Number(sp.category) ? { categoryId: Number(sp.category) } : {}),
    ...(sp.status === "active" ? { isActive: true } : sp.status === "inactive" ? { isActive: false } : {}),
  };
  const sort = readSort(sp, Object.keys(PRODUCT_ORDER), { key: "code", dir: "asc" });
  const categoryTable = { base: "/products", params: sp, sort: readSort(sp, ["category", "count"], { key: "category", dir: "asc" }) };
  const productTable = { base: "/products", params: sp, sort };
  const [products, total] = await Promise.all([
    prisma.product.findMany({ where, include: { category: true }, orderBy: [PRODUCT_ORDER[sort.key](sort.dir), { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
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
              <FilterField label="Search code or name"><Input name="q" defaultValue={sp.q} className="w-64" /></FilterField>
              <FilterField label="Category">
                <Choice name="category" defaultValue={sp.category ?? ""} className="w-44" emptyLabel="All categories" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
              </FilterField>
              <FilterField label="Status">
                <Choice name="status" defaultValue={sp.status ?? ""} className="w-44" emptyLabel="Active and inactive" options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />
              </FilterField>
            </FilterBar>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-14"><span className="sr-only">Photo</span></TableHead><SortHead table={productTable} column="name" label="Product, code and category" /><TableHead>Description</TableHead>
                  <SortHead table={productTable} column="price" label="Selling price" align="right" first="desc" /><SortHead table={productTable} column="stock" label="Availability" first="desc" />
                  {showActions && <TableHead><span className="sr-only">Actions</span></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.length === 0 && <EmptyRow columns={showActions ? 6 : 5} text="No products match these filters." />}
                {products.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell><ProductImage product={{ id: p.id, name: p.name, imageUpdatedAt: p.imageUpdatedAt }} className="size-10" /></TableCell>
                    <TableCell className="min-w-44 whitespace-normal">
                      <p className="font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{p.code}, {p.category.name}</p>
                    </TableCell>
                    <TableCell className="max-w-44 min-w-32 whitespace-normal text-muted-foreground" title={p.description}><span className="line-clamp-2">{p.description}</span></TableCell>
                    <TableCell className="text-right">{money(p.sellingPrice)}</TableCell>
                    <TableCell><span className="flex items-center gap-2"><StatusBadge status={ProductService.availability(p)} /><span className="text-muted-foreground">{p.stockQty}</span></span></TableCell>
                    {showActions && (
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          {canWriteOff && p.stockQty > 0 && (
                            <FormSheet trigger="Write off" title={`Write off ${p.name}`} description={`For products that can no longer be sold, such as items unsold at closing or damaged. ${p.stockQty} in stock now.`} action={writeOffProduct} submitLabel="Write off" variant="outline" size="sm">
                              <input type="hidden" name="productId" value={p.id} />
                              <FormField name="quantity" label="Quantity to write off"><Input id="quantity" name="quantity" type="number" min="1" max={p.stockQty} step="1" className="w-32" /></FormField>
                              <FormField name="reason" label="Reason" hint="Shown in the wastage report and the audit log."><Input id="reason" name="reason" placeholder="For example Unsold at closing" /></FormField>
                            </FormSheet>
                          )}
                          {canManage && (<>
                          <FormSheet trigger="Edit" title={`Edit ${p.code}`} action={saveProduct} submitLabel="Save changes" variant="outline" size="sm">
                            <ProductFields categories={categories} canChangePrice={can(user.role, "products.changePrice")} product={{ ...p, sellingPrice: Number(p.sellingPrice) }} />
                          </FormSheet>
                          <ActionButton action={setProductActive} values={{ id: p.id, active: !p.isActive }} label={p.isActive ? "Deactivate" : "Reactivate"} />
                          </>)}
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
            <TableHeader><TableRow><SortHead table={categoryTable} column="category" label="Category" /><SortHead table={categoryTable} column="count" label="Products" align="right" first="desc" /><TableHead /></TableRow></TableHeader>
            <TableBody>
              {sortRows(categories, categoryTable.sort, { category: (c) => c.name, count: (c) => c._count.products }).map((c) => (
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
