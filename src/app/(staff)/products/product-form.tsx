import type { Product, ProductCategory } from "@prisma/client";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { saveProduct } from "@/app/actions/products";

export function ProductForm({ product, categories, canChangePrice }: { product?: Product; categories: ProductCategory[]; canChangePrice: boolean }) {
  return (
    <ActionForm action={saveProduct} resetOnSuccess={!product}>
      {product && <input type="hidden" name="id" value={product.id} />}
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="code">Product code</FieldLabel>
            <Input id="code" name="code" className="uppercase" defaultValue={product?.code} required maxLength={20} />
            <FieldDescription>Unique, for example BR-005</FieldDescription>
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="name">Name</FieldLabel>
            <Input id="name" name="name" defaultValue={product?.name} required maxLength={100} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="categoryId">Category</FieldLabel>
            <NativeSelect id="categoryId" name="categoryId" className="w-full" defaultValue={product?.categoryId ?? ""} required>
              <NativeSelectOption value="" disabled>Choose a category</NativeSelectOption>
              {categories.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="sellingPrice">Selling price (MVR)</FieldLabel>
            <Input
              id="sellingPrice" name="sellingPrice" type="number" step="0.01" min="0.01"
              defaultValue={product ? Number(product.sellingPrice).toFixed(2) : ""} required readOnly={!!product && !canChangePrice}
            />
            {!!product && !canChangePrice && <FieldDescription>Only managers can change prices</FieldDescription>}
          </Field>
          <div className="flex flex-col justify-end gap-3 pb-1">
            <Field orientation="horizontal">
              <Checkbox id="trackStock" name="trackStock" defaultChecked={product?.trackStock ?? true} />
              <FieldLabel htmlFor="trackStock" className="font-normal">Track finished stock</FieldLabel>
            </Field>
            <Field orientation="horizontal">
              <Checkbox id="isActive" name="isActive" defaultChecked={product?.isActive ?? true} />
              <FieldLabel htmlFor="isActive" className="font-normal">Active (available for sale)</FieldLabel>
            </Field>
          </div>
        </div>
        <Field>
          <FieldLabel htmlFor="description">Description</FieldLabel>
          <Textarea id="description" name="description" rows={3} defaultValue={product?.description ?? ""} />
        </Field>
        <div><SubmitButton>{product ? "Save changes" : "Add product"}</SubmitButton></div>
      </FieldGroup>
    </ActionForm>
  );
}
