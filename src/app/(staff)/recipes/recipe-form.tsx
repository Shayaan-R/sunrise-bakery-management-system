"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldSet, FieldLegend } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { saveRecipe } from "@/app/actions/production";

type Opt = { id: number; name: string; code: string; unit?: string };
type Line = { key: number; ingredientId: string; quantity: string };
type RecipeInit = { id: number; productId: number; name: string; standardYield: number; lines: { ingredientId: number; quantity: number }[] };

export function RecipeForm({ products, ingredients, recipe }: { products: Opt[]; ingredients: Opt[]; recipe?: RecipeInit }) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>(
    recipe?.lines.map((l, i) => ({ key: i, ingredientId: String(l.ingredientId), quantity: String(l.quantity) })) ?? [{ key: 0, ingredientId: "", quantity: "" }],
  );
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  return (
    <ActionForm action={saveRecipe} onSuccess={(r) => { if (!recipe && r.id) router.push(`/recipes/${r.id}`); else router.refresh(); }}>
      {recipe && <input type="hidden" name="id" value={recipe.id} />}
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="productId">Product</FieldLabel>
          <NativeSelect id="productId" name="productId" className="w-full" defaultValue={recipe?.productId ?? ""} required>
            <NativeSelectOption value="" disabled>Choose a product</NativeSelectOption>
            {products.map((p) => <NativeSelectOption key={p.id} value={p.id}>{p.code} {p.name}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Field><FieldLabel htmlFor="name">Recipe name</FieldLabel><Input id="name" name="name" defaultValue={recipe?.name} required /></Field>
          <Field>
            <FieldLabel htmlFor="standardYield">Standard yield</FieldLabel>
            <Input id="standardYield" name="standardYield" type="number" min="1" step="1" defaultValue={recipe?.standardYield} required />
            <FieldDescription>Units one run makes</FieldDescription>
          </Field>
        </div>
        <FieldSet>
          <FieldLegend variant="label">Ingredients for one standard yield</FieldLegend>
          <div className="flex flex-col gap-2">
            {lines.map((l) => {
              const unit = ingredients.find((i) => String(i.id) === l.ingredientId)?.unit;
              return (
                <div key={l.key} className="flex items-center gap-2">
                  <NativeSelect className="min-w-0 flex-1" value={l.ingredientId} onChange={(e) => update(l.key, { ingredientId: e.target.value })} required aria-label="Ingredient">
                    <NativeSelectOption value="" disabled>Choose an ingredient</NativeSelectOption>
                    {ingredients.map((i) => <NativeSelectOption key={i.id} value={i.id}>{i.name}</NativeSelectOption>)}
                  </NativeSelect>
                  <Input className="w-28" type="number" min="0.001" step="0.001" placeholder="Quantity" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} required aria-label="Quantity" />
                  <span className="w-8 text-xs text-muted-foreground">{unit}</span>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Remove ingredient"><X /></Button>
                </div>
              );
            })}
          </div>
          <div><Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, { key: Date.now(), ingredientId: "", quantity: "" }])}><Plus data-icon="inline-start" />Add ingredient</Button></div>
        </FieldSet>
        <input type="hidden" name="lines" value={JSON.stringify(lines.map(({ ingredientId, quantity }) => ({ ingredientId, quantity })))} />
        <div><SubmitButton>{recipe ? "Save recipe" : "Create recipe"}</SubmitButton></div>
      </FieldGroup>
    </ActionForm>
  );
}
