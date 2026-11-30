"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, Search, ShoppingBag } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { recordSale } from "@/app/actions/sales";

type Product = { id: number; code: string; name: string; price: number; category: string; stockQty: number };

/** Counter sale screen: tap products, adjust quantities, record the sale. */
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
    <div className="grid items-start gap-6 xl:grid-cols-[1.6fr_1fr]">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ToggleGroup type="single" variant="outline" size="sm" value={cat} onValueChange={(v) => v && setCat(v)} className="flex-wrap" aria-label="Category">
            {cats.map((c) => <ToggleGroupItem key={c} value={c}>{c}</ToggleGroupItem>)}
          </ToggleGroup>
          <InputGroup className="w-56">
            <InputGroupAddon><Search /></InputGroupAddon>
            <InputGroupInput placeholder="Find a product" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Find a product" />
          </InputGroup>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-4">
          {shown.map((p) => {
            const soldOut = p.stockQty === 0 || (cart[p.id] ?? 0) >= p.stockQty;
            return (
              <button
                key={p.id}
                type="button"
                disabled={soldOut}
                onClick={() => add(p)}
                className="flex flex-col gap-2 rounded-xl border bg-card p-4 text-left text-sm shadow-xs transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
              >
                <span className="font-medium leading-snug">{p.name}</span>
                <span className="mt-auto flex items-end justify-between gap-2">
                  <span className="font-semibold tabular-nums">MVR {p.price.toFixed(2)}</span>
                  <span className={cn("text-xs", p.stockQty < 10 ? "text-amber-700" : "text-muted-foreground")}>{p.stockQty === 0 ? "Sold out" : `${p.stockQty} left`}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <Card className="xl:sticky xl:top-16">
        <CardHeader><CardTitle>Current sale</CardTitle></CardHeader>
        <ActionForm action={recordSale} onSuccess={() => { setCart({}); router.refresh(); }} className="flex flex-col gap-4">
          <CardContent>
            {lines.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-muted-foreground"><ShoppingBag className="size-5" />Tap products to add them to the sale.</div>
            ) : (
              <ul className="flex flex-col divide-y">
                {lines.map((l) => (
                  <li key={l.product.id} className="flex items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1">{l.product.name}<span className="block text-xs text-muted-foreground">MVR {l.product.price.toFixed(2)} each</span></span>
                    <Button type="button" variant="outline" size="icon-xs" onClick={() => add(l.product, -1)} aria-label={`Remove one ${l.product.name}`}><Minus /></Button>
                    <span className="w-6 text-center tabular-nums">{l.quantity}</span>
                    <Button type="button" variant="outline" size="icon-xs" onClick={() => add(l.product, 1)} disabled={l.quantity >= l.product.stockQty} aria-label={`Add one ${l.product.name}`}><Plus /></Button>
                    <span className="w-24 text-right tabular-nums">MVR {(l.product.price * l.quantity).toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
          <Separator />
          <CardFooter className="flex flex-col items-stretch gap-4">
            <div className="flex justify-between text-xl font-semibold"><span>Total</span><span className="tabular-nums">MVR {total.toFixed(2)}</span></div>
            <Field>
              <FieldLabel htmlFor="paymentMethod">Payment method (recorded for reports only)</FieldLabel>
              <NativeSelect id="paymentMethod" name="paymentMethod" className="w-full" defaultValue="CASH">
                <NativeSelectOption value="CASH">Cash</NativeSelectOption>
                <NativeSelectOption value="CARD">Card</NativeSelectOption>
                <NativeSelectOption value="BANK_TRANSFER">Bank transfer</NativeSelectOption>
                <NativeSelectOption value="OTHER">Other</NativeSelectOption>
              </NativeSelect>
            </Field>
            <input type="hidden" name="lines" value={JSON.stringify(lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })))} />
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setCart({})} disabled={lines.length === 0}>Clear</Button>
              <SubmitButton className="flex-1">Complete sale</SubmitButton>
            </div>
          </CardFooter>
        </ActionForm>
      </Card>
    </div>
  );
}
