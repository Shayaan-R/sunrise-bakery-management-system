"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/form";
import { recordSale } from "@/app/actions/sales";

type Product = { id: number; code: string; name: string; price: number; category: string; stockQty: number };

export function CounterSale({ products }: { products: Product[] }) {
  const router = useRouter();
  const [cart, setCart] = useState<Record<number, number>>({});
  const [filter, setFilter] = useState("");
  const [cat, setCat] = useState("All");
  const cats = ["All", ...new Set(products.map((p) => p.category))];
  const shown = products.filter((p) => (cat === "All" || p.category === cat) && (!filter || `${p.name} ${p.code}`.toLowerCase().includes(filter.toLowerCase())));
  const lines = Object.entries(cart).filter(([, q]) => q > 0).map(([id, q]) => ({ product: products.find((p) => p.id === Number(id))!, quantity: q }));
  const total = useMemo(() => lines.reduce((s, l) => s + l.product.price * l.quantity, 0), [lines]);
  const add = (p: Product, n = 1) => setCart((c) => ({ ...c, [p.id]: Math.max(0, Math.min(p.stockQty, (c[p.id] ?? 0) + n)) }));

  return (
    <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
      <div>
        <div className="mb-3 flex flex-wrap gap-2">
          {cats.map((c) => <button key={c} type="button" onClick={() => setCat(c)} className={`tab ${cat === c ? "tab-active" : ""}`}>{c}</button>)}
          <input className="input ml-auto w-56" placeholder="Search…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-4">
          {shown.map((p) => (
            <button key={p.id} type="button" disabled={p.stockQty === 0 || (cart[p.id] ?? 0) >= p.stockQty} onClick={() => add(p)}
              className="card card-pad text-left transition hover:border-brand-500 hover:shadow disabled:cursor-not-allowed disabled:opacity-40">
              <div className="text-xs text-stone-500">{p.code}</div>
              <div className="font-medium leading-tight">{p.name}</div>
              <div className="mt-2 flex items-end justify-between">
                <span className="font-bold text-brand-700">MVR {p.price.toFixed(2)}</span>
                <span className={`text-xs ${p.stockQty < 10 ? "text-amber-600" : "text-stone-500"}`}>{p.stockQty === 0 ? "Sold out" : `${p.stockQty} left`}</span>
              </div>
            </button>
          ))}
        </div>
      </div>
      <ActionForm action={recordSale} className="card h-fit xl:sticky xl:top-6" onSuccess={() => { setCart({}); router.refresh(); }}>
        <div className="border-b border-stone-100 px-5 py-3 font-semibold">Current sale</div>
        <div className="px-5 py-3">
          {lines.length === 0 ? <p className="py-6 text-center text-sm text-stone-500">Tap products to add them.</p> : (
            <ul className="divide-y divide-stone-100">
              {lines.map((l) => (
                <li key={l.product.id} className="flex items-center gap-2 py-2 text-sm">
                  <span className="flex-1">{l.product.name}<div className="text-xs text-stone-500">MVR {l.product.price.toFixed(2)} each</div></span>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => add(l.product, -1)} aria-label="Decrease">−</button>
                  <span className="w-6 text-center font-medium">{l.quantity}</span>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => add(l.product, 1)} disabled={l.quantity >= l.product.stockQty} aria-label="Increase">+</button>
                  <span className="w-24 text-right font-medium">MVR {(l.product.price * l.quantity).toFixed(2)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="space-y-3 border-t border-stone-100 px-5 py-4">
          <div className="flex justify-between text-xl font-bold"><span>Total</span><span>MVR {total.toFixed(2)}</span></div>
          <label className="block">
            <span className="label">Payment method (for records)</span>
            <select name="paymentMethod" className="input" defaultValue="CASH">
              <option value="CASH">Cash</option><option value="CARD">Card</option><option value="BANK_TRANSFER">Bank transfer</option><option value="OTHER">Other</option>
            </select>
          </label>
          <input type="hidden" name="lines" value={JSON.stringify(lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })))} />
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={() => setCart({})} disabled={lines.length === 0}>Clear</button>
            <SubmitButton className="btn-primary flex-1" pendingText="Recording…">Complete sale</SubmitButton>
          </div>
        </div>
      </ActionForm>
    </div>
  );
}
