import type { Ingredient, Supplier } from "@prisma/client";
import { ActionForm, SubmitButton } from "@/components/form";
import { Field } from "@/components/ui";
import { saveIngredient } from "@/app/actions/inventory";

export function IngredientForm({ ingredient, suppliers }: { ingredient?: Ingredient; suppliers: Supplier[] }) {
  return (
    <ActionForm action={saveIngredient} className="space-y-4" resetOnSuccess={!ingredient}>
      {ingredient && <input type="hidden" name="id" value={ingredient.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Ingredient code" hint="Unique, e.g. ING-018"><input name="code" className="input uppercase" defaultValue={ingredient?.code} required /></Field>
        <Field label="Name" className="sm:col-span-2"><input name="name" className="input" defaultValue={ingredient?.name} required /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Unit of measurement">
          <input name="unit" className="input" list="units" defaultValue={ingredient?.unit} required />
          <datalist id="units"><option value="kg" /><option value="g" /><option value="L" /><option value="ml" /><option value="pcs" /></datalist>
        </Field>
        <Field label="Reorder level" hint="Warn when stock reaches this level">
          <input name="reorderLevel" type="number" step="0.001" min="0" className="input" defaultValue={ingredient ? Number(ingredient.reorderLevel) : ""} required />
        </Field>
        <Field label="Main supplier">
          <select name="supplierId" className="input" defaultValue={ingredient?.supplierId ?? ""}>
            <option value="">— None —</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
      </div>
      {ingredient && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isActive" defaultChecked={ingredient.isActive} /> Active</label>}
      <SubmitButton>{ingredient ? "Save changes" : "Add ingredient"}</SubmitButton>
    </ActionForm>
  );
}
