"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/form";
import { saveRecipe } from "@/app/actions/production";

type Opt = { id: number; name: string; code: string; unit?: string };
type Line = { key: number; ingredientId: string; quantity: string };
type RecipeInit = { id: number; productId: number; name: string; standardYield: number; instructions: string | null; lines: { ingredientId: number; quantity: number }[] };

export function RecipeForm({ products, ingredients, recipe }: { products: Opt[]; ingredients: Opt[]; recipe?: RecipeInit }) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>(
    recipe?.lines.map((l, i) => ({ key: i, ingredientId: String(l.ingredientId), quantity: String(l.quantity) })) ?? [{ key: 0, ingredientId: "", quantity: "" }],
  );
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  return (
    <ActionForm action={saveRecipe} className="space-y-4" onSuccess={(r) => { if (!recipe && r.id) router.push(`/recipes/${r.id}`); else router.refresh(); }}>
      {recipe && <input type="hidden" name="id" value={recipe.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="label">Product</span>
          <select name="productId" className="input" defaultValue={recipe?.productId ?? ""} required>
            <option value="" disabled>Select…</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
          </select>
        </label>
        <label className="block"><span className="label">Recipe name</span><input name="name" className="input" defaultValue={recipe?.name} required /></label>
        <label className="block"><span className="label">Standard yield (units)</span><input name="standardYield" type="number" min="1" step="1" className="input" defaultValue={recipe?.standardYield} required /></label>
      </div>
      <div>
        <span className="label">Ingredients for one standard yield</span>
        <div className="space-y-2">
          {lines.map((l) => {
            const unit = ingredients.find((i) => String(i.id) === l.ingredientId)?.unit;
            return (
              <div key={l.key} className="flex gap-2">
                <select className="input flex-1" value={l.ingredientId} onChange={(e) => update(l.key, { ingredientId: e.target.value })} required aria-label="Ingredient">
                  <option value="" disabled>Select ingredient…</option>
                  {ingredients.map((i) => <option key={i.id} value={i.id}>{i.code} · {i.name}</option>)}
                </select>
                <input className="input w-36" type="number" min="0.001" step="0.001" placeholder="Quantity" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} required aria-label="Quantity" />
                <span className="w-10 self-center text-xs text-stone-500">{unit}</span>
                <button type="button" className="btn-secondary btn-sm" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Remove">✕</button>
              </div>
            );
          })}
        </div>
        <button type="button" className="btn-secondary btn-sm mt-2" onClick={() => setLines((ls) => [...ls, { key: Date.now(), ingredientId: "", quantity: "" }])}>+ Add ingredient</button>
      </div>
      <label className="block"><span className="label">Method / instructions</span><textarea name="instructions" rows={3} className="input" defaultValue={recipe?.instructions ?? ""} /></label>
      <input type="hidden" name="lines" value={JSON.stringify(lines.map(({ ingredientId, quantity }) => ({ ingredientId, quantity })))} />
      <SubmitButton>{recipe ? "Save recipe" : "Create recipe"}</SubmitButton>
    </ActionForm>
  );
}
