import type { Product, ProductCategory } from "@prisma/client";
import { ActionForm, SubmitButton } from "@/components/form";
import { Field } from "@/components/ui";
import { saveProduct } from "@/app/actions/products";

export function ProductForm({ product, categories, canChangePrice }: { product?: Product; categories: ProductCategory[]; canChangePrice: boolean }) {
  return (
    <ActionForm action={saveProduct} className="space-y-4" resetOnSuccess={!product}>
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Product code" hint="Unique, e.g. BR-005">
          <input name="code" className="input uppercase" defaultValue={product?.code} required maxLength={20} />
        </Field>
        <Field label="Name" className="sm:col-span-2">
          <input name="name" className="input" defaultValue={product?.name} required maxLength={100} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Category">
          <select name="categoryId" className="input" defaultValue={product?.categoryId ?? ""} required>
            <option value="" disabled>Select…</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Selling price (MVR)" hint={!canChangePrice && product ? "Only managers can change prices" : undefined}>
          <input
            name="sellingPrice" type="number" step="0.01" min="0.01" className="input"
            defaultValue={product ? Number(product.sellingPrice).toFixed(2) : ""} required readOnly={!!product && !canChangePrice}
          />
        </Field>
        <div className="flex flex-col justify-end gap-2 pb-1">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="trackStock" defaultChecked={product?.trackStock ?? true} /> Track finished stock</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isActive" defaultChecked={product?.isActive ?? true} /> Active (available for sale)</label>
        </div>
      </div>
      <Field label="Description">
        <textarea name="description" rows={3} className="input" defaultValue={product?.description ?? ""} />
      </Field>
      <SubmitButton>{product ? "Save changes" : "Add product"}</SubmitButton>
    </ActionForm>
  );
}
