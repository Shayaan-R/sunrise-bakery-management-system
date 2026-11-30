import type { Ingredient, Supplier } from "@prisma/client";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { saveIngredient } from "@/app/actions/inventory";

export function IngredientForm({ ingredient, suppliers, compact = false }: { ingredient?: Ingredient; suppliers: Supplier[]; compact?: boolean }) {
  const cols = compact ? "grid gap-4" : "grid gap-4 sm:grid-cols-3";
  return (
    <ActionForm action={saveIngredient} resetOnSuccess={!ingredient}>
      {ingredient && <input type="hidden" name="id" value={ingredient.id} />}
      <FieldGroup>
        <div className={cols}>
          <Field>
            <FieldLabel htmlFor="code">Ingredient code</FieldLabel>
            <Input id="code" name="code" className="uppercase" defaultValue={ingredient?.code} required />
            <FieldDescription>Unique, for example ING-018</FieldDescription>
          </Field>
          <Field className={compact ? "" : "sm:col-span-2"}>
            <FieldLabel htmlFor="name">Name</FieldLabel>
            <Input id="name" name="name" defaultValue={ingredient?.name} required />
          </Field>
        </div>
        <div className={cols}>
          <Field>
            <FieldLabel htmlFor="unit">Unit of measurement</FieldLabel>
            <Input id="unit" name="unit" list="units" defaultValue={ingredient?.unit} required />
            <datalist id="units"><option value="kg" /><option value="g" /><option value="L" /><option value="ml" /><option value="pcs" /></datalist>
          </Field>
          <Field>
            <FieldLabel htmlFor="reorderLevel">Reorder level</FieldLabel>
            <Input id="reorderLevel" name="reorderLevel" type="number" step="0.001" min="0" defaultValue={ingredient ? Number(ingredient.reorderLevel) : ""} required />
            <FieldDescription>You are warned when stock reaches this level</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="supplierId">Supplier</FieldLabel>
            <NativeSelect id="supplierId" name="supplierId" className="w-full" defaultValue={ingredient?.supplierId ?? ""}>
              <NativeSelectOption value="">No supplier</NativeSelectOption>
              {suppliers.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.name}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
        </div>
        <div><SubmitButton>{ingredient ? "Save changes" : "Add ingredient"}</SubmitButton></div>
      </FieldGroup>
    </ActionForm>
  );
}
