// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
"use client";

// Client-side form helpers shared by every screen.
// They submit to a server action, show its message, and keep what the user typed when validation fails.

import { createContext, useContext, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CalendarDays, KeyRound, Minus, Plus, Search } from "lucide-react";
import type { Matcher } from "react-day-picker";
import { cn, money, type ActionResult } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

type Action = (fd: FormData) => Promise<ActionResult>;
type ButtonVariant = "default" | "outline" | "secondary" | "destructive" | "ghost";

const ErrorsContext = createContext<Record<string, string>>({});
/** Set by FilterBar, so fields that post from a hidden input (dates) can apply the filters when they change. */
const FilterChangeContext = createContext<(() => void) | null>(null);

/** Calls a server action and reports the result with a notification. */
function useAction(action: Action, onDone?: () => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const [version, setVersion] = useState(0);
  const submit = (fd: FormData) =>
    start(async () => {
      const r = await action(fd);
      setResult(r);
      if (r.ok) {
        toast.success(r.message);
        setVersion((v) => v + 1);
        onDone?.();
      } else toast.error(r.message);
      if (r.redirect) router.push(r.redirect);
    });
  // version changes after a success, which clears the form for the next entry.
  return { pending, result, submit, version };
}

/** A form that posts to a server action. Errors are shown above the button and under the fields they belong to. */
export function ActionForm({ action, submitLabel, onDone, wide = false, children }: { action: Action; submitLabel: string; onDone?: () => void; wide?: boolean; children: ReactNode }) {
  const { pending, result, submit, version } = useAction(action, onDone);
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      <ErrorsContext.Provider value={result?.ok ? {} : (result?.errors ?? {})}>
        <div key={version} className="flex flex-col gap-4">{children}</div>
      </ErrorsContext.Provider>
      {result && !result.ok && (
        <Alert variant="destructive">
          <AlertDescription>{result.message}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" disabled={pending} className={wide ? "h-10 w-full" : "self-start"}>
        {pending ? "Saving..." : submitLabel}
      </Button>
    </form>
  );
}

/** A button that opens a side panel containing an ActionForm. The panel closes when the action succeeds. */
export function FormSheet({ trigger, title, description, action, submitLabel = "Save", variant = "default", size = "default", icon, iconOnly = false, triggerClassName, children }: {
  trigger: string; title: string; description?: string; action: Action; submitLabel?: string; variant?: ButtonVariant; size?: "default" | "sm" | "icon";
  icon?: ReactNode; iconOnly?: boolean; triggerClassName?: string; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant={variant} size={size} className={triggerClassName} aria-label={iconOnly ? trigger : undefined} title={iconOnly ? trigger : undefined}>
          {icon}{!iconOnly && trigger}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="text-base font-semibold">{title}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        <div className="px-4 pb-6">
          <ActionForm action={action} submitLabel={submitLabel} onDone={() => setOpen(false)}>{children}</ActionForm>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** "Change password" for the signed-in user (staff and customers). The current password is asked for first. */
export function PasswordSheet({ action, iconOnly = false, variant = "ghost", triggerClassName }: { action: Action; iconOnly?: boolean; variant?: ButtonVariant; triggerClassName?: string }) {
  return (
    <FormSheet
      trigger="Change password" title="Change your password" description="You stay signed in. Use the new password the next time you sign in."
      action={action} submitLabel="Change password" variant={variant} size={iconOnly ? "icon" : "default"} icon={<KeyRound />} iconOnly={iconOnly} triggerClassName={triggerClassName}
    >
      <FormField name="currentPassword" label="Current password"><Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" /></FormField>
      <FormField name="newPassword" label="New password" hint="At least 8 characters."><Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" /></FormField>
      <FormField name="confirmPassword" label="Repeat the new password"><Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" /></FormField>
    </FormSheet>
  );
}

/** Label, control, optional hint and the validation message for one field. */
export function FormField({ name, label, hint, children }: { name: string; label: string; hint?: string; children: ReactNode }) {
  const error = useContext(ErrorsContext)[name];
  return (
    <Field data-invalid={!!error} className="gap-1.5">
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      {children}
      {hint && <FieldDescription>{hint}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}

export type ChoiceOption = { value: string | number; label: string };
const NONE = "__none__";

/**
 * The one dropdown of the app (shadcn Select). Its value is posted from a hidden input, so it works in every
 * ActionForm and FilterBar. emptyLabel adds a first choice meaning "no value" (for example "All statuses");
 * without it, placeholder is shown until something is chosen.
 */
export function Choice({ id, name, options, defaultValue, value, onValueChange, placeholder = "Choose...", emptyLabel, className, ...rest }: {
  id?: string; name?: string; options: ChoiceOption[]; defaultValue?: string | number | null; value?: string;
  onValueChange?: (value: string) => void; placeholder?: string; emptyLabel?: string; className?: string; "aria-label"?: string;
}) {
  const [own, setOwn] = useState(defaultValue == null ? "" : String(defaultValue));
  const current = value ?? own;
  const invalid = !!useContext(ErrorsContext)[name ?? ""];
  return (
    <>
      {name && <input type="hidden" name={name} value={current} />}
      <Select
        value={current === "" && emptyLabel ? NONE : current}
        onValueChange={(v) => {
          const next = v === NONE ? "" : v;
          if (value === undefined) setOwn(next);
          onValueChange?.(next);
        }}
      >
        <SelectTrigger id={id} aria-label={rest["aria-label"]} aria-invalid={invalid || undefined} className={cn("w-full", className)}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {emptyLabel && <SelectItem value={NONE}>{emptyLabel}</SelectItem>}
          {options.map((o) => <SelectItem key={String(o.value)} value={String(o.value)}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </>
  );
}

function fromIso(text?: string | null) {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return undefined;
  const [y, m, d] = text.split("-").map(Number);
  return new Date(y, m - 1, d);
}
const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const showDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

/**
 * The one date field of the app (shadcn Calendar in a Popover). Values are "YYYY-MM-DD", posted from a hidden input
 * like Choice, so it works in every ActionForm and FilterBar. min and max limit the days that can be picked.
 * clearable adds a Clear button, for optional dates such as filters.
 */
export function DatePicker({ id, name, value, defaultValue, onValueChange, min, max, placeholder = "Pick a date", clearable = false, className, ...rest }: {
  id?: string; name?: string; value?: string; defaultValue?: string | null; onValueChange?: (value: string) => void;
  min?: string; max?: string; placeholder?: string; clearable?: boolean; className?: string; "aria-label"?: string;
}) {
  const [own, setOwn] = useState(defaultValue ?? "");
  const [open, setOpen] = useState(false);
  const current = value ?? own;
  const invalid = !!useContext(ErrorsContext)[name ?? ""];
  const filterChanged = useContext(FilterChangeContext);
  const selected = fromIso(current);
  const earliest = fromIso(min);
  const latest = fromIso(max);
  const todayIso = toIso(new Date());
  const todayAllowed = (!min || todayIso >= min) && (!max || todayIso <= max);
  const disabled: Matcher[] = [];
  if (earliest) disabled.push({ before: earliest });
  if (latest) disabled.push({ after: latest });
  const set = (next: string) => {
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
    setOpen(false);
    // Wait for the hidden input to show the new value before the filters read the form.
    if (filterChanged) setTimeout(filterChanged, 0);
  };
  return (
    <>
      {name && <input type="hidden" name={name} value={current} />}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button" id={id} variant="outline" aria-label={rest["aria-label"]} aria-invalid={invalid || undefined} data-empty={!selected}
            className={cn("w-full justify-start gap-2 border-input bg-transparent px-2.5 font-normal data-[empty=true]:text-muted-foreground", className)}
          >
            <CalendarDays className="text-muted-foreground" />
            {selected ? showDate(selected) : placeholder}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto gap-0 p-0">
          <Calendar
            mode="single" weekStartsOn={1} autoFocus selected={selected} disabled={disabled}
            defaultMonth={selected ?? (latest && latest < new Date() ? latest : earliest && earliest > new Date() ? earliest : undefined)}
            onSelect={(d) => d && set(toIso(d))}
          />
          {(todayAllowed || (clearable && current)) && (
            <div className="flex justify-between gap-2 border-t p-2">
              {todayAllowed ? <Button type="button" variant="ghost" size="sm" onClick={() => set(todayIso)}>Today</Button> : <span />}
              {clearable && current && <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => set("")}>Clear</Button>}
            </div>
          )}
        </PopoverContent>
      </Popover>
    </>
  );
}

const TIMES = Array.from({ length: 23 }, (_, i) => {
  const t = `${String(7 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`;
  return { value: t, label: t };
});

/** A date and a half-hourly time (07:00 to 18:00), posted together as "YYYY-MM-DDTHH:MM". */
export function DateTimePicker({ name, min }: { name: string; min?: string }) {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  return (
    <div className="flex flex-wrap gap-2">
      <input type="hidden" name={name} value={date && time ? `${date}T${time}` : ""} />
      <DatePicker id={name} value={date} onValueChange={setDate} min={min} className="w-44" aria-label="Collection date" />
      <Choice id={`${name}Time`} value={time} onValueChange={setTime} options={TIMES} placeholder="Time" className="w-28" aria-label="Collection time" />
    </div>
  );
}

/** A single button that runs a server action with fixed values, for example "Start batch" or "Deactivate". */
export function ActionButton({ action, values, label, variant = "outline", size = "sm", disabled = false, title, icon, iconOnly = false, className }: {
  action: Action; values: Record<string, string | number | boolean>; label: string; variant?: ButtonVariant; size?: "default" | "sm" | "lg" | "icon";
  disabled?: boolean; title?: string; icon?: ReactNode; iconOnly?: boolean; className?: string;
}) {
  const { pending, submit } = useAction(action);
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={pending || disabled}
      title={title}
      className={className}
      onClick={() => {
        const fd = new FormData();
        for (const [k, v] of Object.entries(values)) fd.set(k, String(v));
        submit(fd);
      }}
    >
      {icon}
      {iconOnly ? <span className="sr-only">{label}</span> : label}
    </Button>
  );
}

/** A checkbox that shows extra fields when ticked, used for the special order details. */
export function Reveal({ name, label, children }: { name: string; label: string; children: ReactNode }) {
  const [on, setOn] = useState(false);
  return (
    <>
      <label className="flex items-center gap-2 text-sm font-medium">
        <Checkbox name={name} checked={on} onCheckedChange={(v) => setOn(v === true)} />
        {label}
      </label>
      {on && children}
    </>
  );
}

export type LineColumn = {
  key: string;
  label: string;
  type: "select" | "number" | "text" | "date";
  options?: { value: string; label: string; price?: number }[];
  step?: string;
};

/**
 * An editable list of rows (order items, sale items, delivery lines, recipe ingredients).
 * The rows are sent as JSON in a hidden field. With totalFrom, it shows a running total from the option prices.
 */
export function LineItems({ columns, initial, addLabel = "Add line", totalFrom }: {
  columns: LineColumn[]; initial?: Record<string, string>[]; addLabel?: string; totalFrom?: { select: string; quantity: string };
}) {
  const blank = () => Object.fromEntries(columns.map((c) => [c.key, ""]));
  const [rows, setRows] = useState<Record<string, string>[]>(initial?.length ? initial : [blank()]);
  const error = useContext(ErrorsContext).lines;
  const set = (i: number, key: string, value: string) => setRows(rows.map((r, n) => (n === i ? { ...r, [key]: value } : r)));
  const total = totalFrom
    ? rows.reduce((sum, r) => {
        const price = columns.find((c) => c.key === totalFrom.select)?.options?.find((o) => o.value === r[totalFrom.select])?.price ?? 0;
        return sum + price * (Number(r[totalFrom.quantity]) || 0);
      }, 0)
    : null;

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name="lines" value={JSON.stringify(rows)} />
      {rows.map((row, i) => (
        <div key={i} className="flex flex-wrap items-end gap-3 rounded-lg bg-muted p-3">
          {columns.map((c) => (
            <label key={c.key} className={cn("flex flex-col gap-1.5 text-xs font-medium text-muted-foreground", c.type === "select" ? "min-w-40 flex-1" : c.type === "date" ? "w-44" : "w-32")}>
              {c.label}
              {c.type === "select" ? (
                <Choice className="bg-card" value={row[c.key]} onValueChange={(v) => set(i, c.key, v)} aria-label={`${c.label} ${i + 1}`} options={c.options ?? []} />
              ) : c.type === "date" ? (
                <DatePicker className="bg-card" value={row[c.key]} onValueChange={(v) => set(i, c.key, v)} aria-label={`${c.label} ${i + 1}`} />
              ) : (
                <Input className="bg-card" type={c.type} min={c.type === "number" ? 0 : undefined} step={c.step} value={row[c.key]} onChange={(e) => set(i, c.key, e.target.value)} aria-label={`${c.label} ${i + 1}`} />
              )}
            </label>
          ))}
          <Button type="button" variant="ghost" size="sm" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, n) => n !== i))}>Remove</Button>
        </div>
      ))}
      <div className="flex items-center justify-between">
        <Button type="button" variant="outline" size="sm" onClick={() => setRows([...rows, blank()])}>{addLabel}</Button>
        {total !== null && <p className="text-sm">Total <span className="font-semibold">{money(total)}</span></p>}
      </div>
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

/** Phone first: a known customer's name is filled in from their phone number. */
function CustomerFields({ customers }: { customers: { name: string; phone: string }[] }) {
  const [name, setName] = useState("");
  const [known, setKnown] = useState(false);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField name="customerPhone" label="Customer phone" hint={known ? "Existing customer." : "Pick a known customer or enter a new number."}>
        <Input
          id="customerPhone"
          name="customerPhone"
          type="tel"
          list="known-customers"
          autoComplete="off"
          onChange={(e) => {
            const match = customers.find((c) => c.phone === e.target.value.trim());
            setKnown(!!match);
            if (match) setName(match.name);
          }}
        />
      </FormField>
      <datalist id="known-customers">
        {customers.map((c) => <option key={c.phone} value={c.phone}>{c.name}</option>)}
      </datalist>
      <FormField name="customerName" label="Customer name"><Input id="customerName" name="customerName" value={name} onChange={(e) => setName(e.target.value)} /></FormField>
    </div>
  );
}

/** The order form, shared by staff (who enter the customer's details) and signed-in customers. */
export function OrderFields({ products, withCustomer, customers = [] }: { products: { value: string; label: string; price: number }[]; withCustomer: boolean; customers?: { name: string; phone: string }[] }) {
  return (
    <>
      {withCustomer && <CustomerFields customers={customers} />}
      <CollectionField />
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">Order items</p>
        <LineItems
          addLabel="Add item"
          totalFrom={{ select: "productId", quantity: "quantity" }}
          columns={[
            { key: "productId", label: "Product", type: "select", options: products },
            { key: "quantity", label: "Quantity", type: "number", step: "1" },
          ]}
        />
      </div>
      <OrderExtras />
    </>
  );
}

function CollectionField() {
  return (
    <FormField name="collectionAt" label="Collection date and time">
      <DateTimePicker name="collectionAt" min={toIso(new Date())} />
    </FormField>
  );
}

/** Special order details, instructions and collection details, shared by both order forms. */
function OrderExtras() {
  return (
    <>
      <Reveal name="isSpecial" label="Special order (custom cake)">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField name="cakeSize" label="Size"><Input id="cakeSize" name="cakeSize" placeholder="For example 1 kg, 20 cm round" /></FormField>
          <FormField name="flavour" label="Flavour"><Input id="flavour" name="flavour" /></FormField>
        </div>
        <FormField name="designNotes" label="Design notes"><Textarea id="designNotes" name="designNotes" rows={3} /></FormField>
      </Reveal>
      <FormField name="instructions" label="Customer instructions (optional)"><Textarea id="instructions" name="instructions" rows={2} /></FormField>
      <FormField name="collectionDetails" label="Agreed collection details (optional)" hint="For example who will collect the order.">
        <Input id="collectionDetails" name="collectionDetails" />
      </FormField>
    </>
  );
}

export type TileProduct = {
  id: number; name: string; category: string; price: number; stock: number; imageUpdatedAt: string | null;
  /** For customers: a description, and the availability label in place of the stock count. */
  description?: string; availability?: string;
};
export type BasketLine = { product: TileProduct; quantity: number };

/** The products chosen so far, with their quantities. With limitToStock, a quantity can never pass the stock. */
export function useBasket(limitToStock: boolean) {
  const [lines, setLines] = useState<BasketLine[]>([]);
  const cap = (p: TileProduct, q: number) => (limitToStock ? Math.min(q, p.stock) : q);
  const add = (product: TileProduct) =>
    setLines((ls) => {
      const found = ls.find((l) => l.product.id === product.id);
      if (found) return ls.map((l) => (l === found ? { ...l, quantity: cap(product, l.quantity + 1) } : l));
      return cap(product, 1) > 0 ? [...ls, { product, quantity: 1 }] : ls;
    });
  const setQuantity = (id: number, quantity: number) =>
    setLines((ls) => ls.flatMap((l) => (l.product.id !== id ? [l] : quantity <= 0 ? [] : [{ ...l, quantity: cap(l.product, quantity) }])));
  const total = lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0);
  const asJson = JSON.stringify(lines.map((l) => ({ productId: String(l.product.id), quantity: String(l.quantity) })));
  return { lines, add, setQuantity, clear: () => setLines([]), total, asJson };
}

/** Large, touch-friendly product tiles with category buttons and a search box. */
export function ProductTiles({ products, onAdd, quantities, disableOutOfStock }: {
  products: TileProduct[]; onAdd: (p: TileProduct) => void; quantities: Record<number, number>; disableOutOfStock: boolean;
}) {
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const categories = useMemo(() => [...new Set(products.map((p) => p.category))].sort(), [products]);
  const shown = products.filter((p) => (!category || p.category === category) && p.name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className="@container flex flex-col gap-3">
      <div className="flex flex-col gap-3 @2xl:flex-row @2xl:items-center">
        <div role="group" aria-label="Product category" className="flex min-w-0 flex-1 flex-wrap gap-2">
          {["", ...categories].map((c) => (
            <Button key={c || "all"} type="button" size="lg" variant={category === c ? "default" : "outline"} aria-pressed={category === c} onClick={() => setCategory(c)} className="h-11 shrink-0 rounded-full px-4">
              {c || "All"}
            </Button>
          ))}
        </div>
        <div className="relative @2xl:w-56 @2xl:shrink-0">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" placeholder="Search products" aria-label="Search products" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} className="h-11 bg-card pl-9" />
        </div>
      </div>
      {shown.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No products match. Clear the search or choose another category.</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
        {shown.map((p, i) => {
          const out = disableOutOfStock && p.stock <= 0;
          const inBasket = quantities[p.id] ?? 0;
          return (
            <button
              key={p.id}
              type="button"
              disabled={out}
              onClick={() => onAdd(p)}
              className={cn(
                "relative flex flex-col overflow-hidden rounded-xl bg-card text-left shadow-xs ring-1 ring-foreground/10 transition-shadow hover:ring-primary/50 focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
                inBasket > 0 && "ring-2 ring-primary hover:ring-primary",
              )}
            >
              <ProductImage product={p} priority={i < 4} className="aspect-[4/3] w-full rounded-none" />
              {inBasket > 0 && <span className="absolute top-2 right-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-primary px-2 text-sm font-semibold text-primary-foreground shadow-sm">{inBasket}</span>}
              <span className="flex flex-1 flex-col gap-1 p-3">
                <span className="text-sm leading-tight font-medium">{p.name}</span>
                {p.description && <span className="line-clamp-2 text-xs text-muted-foreground">{p.description}</span>}
                <span className="mt-auto flex flex-col pt-1 text-sm">
                  <span className="font-semibold tabular-nums">{money(p.price)}</span>
                  {p.availability ? (
                    <span className={cn("text-xs", p.availability === "Out of stock" ? "text-destructive" : "text-muted-foreground")}>{p.availability === "Out of stock" ? "Out of stock today, order for later" : `${p.availability} today`}</span>
                  ) : (
                    <span className={cn("text-xs", p.stock <= 0 ? "text-destructive" : "text-muted-foreground")}>{p.stock <= 0 ? "Out of stock" : `${p.stock} in stock`}</span>
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The basket: each line with minus and plus buttons, and the total. */
export function BasketList({ basket, empty }: { basket: ReturnType<typeof useBasket>; empty: string }) {
  if (basket.lines.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-col divide-y">
      {basket.lines.map((l) => (
        <li key={l.product.id} className="flex items-center gap-2 py-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm leading-tight font-medium">{l.product.name}</p>
            <p className="text-xs text-muted-foreground tabular-nums">{l.quantity} x {money(l.product.price)} = {money(l.product.price * l.quantity)}</p>
          </div>
          <Button type="button" variant="outline" size="icon" className="size-11" aria-label={`One less ${l.product.name}`} onClick={() => basket.setQuantity(l.product.id, l.quantity - 1)}><Minus /></Button>
          <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">{l.quantity}</span>
          <Button type="button" variant="outline" size="icon" className="size-11" aria-label={`One more ${l.product.name}`} onClick={() => basket.setQuantity(l.product.id, l.quantity + 1)}><Plus /></Button>
        </li>
      ))}
    </ul>
  );
}

const PAYMENT_METHODS = [{ value: "CASH", label: "Cash" }, { value: "CARD", label: "Card" }, { value: "BANK_TRANSFER", label: "Bank transfer" }];

/**
 * The counter sales screen: tap a product to add it, adjust quantities, choose how the customer paid, record the sale.
 * The server recalculates the total from the current prices and refuses the sale if stock is short.
 */
export function PointOfSale({ products, action }: { products: TileProduct[]; action: Action }) {
  const basket = useBasket(true);
  const [payment, setPayment] = useState("CASH");
  const { pending, result, submit } = useAction(action, () => {
    basket.clear();
    setPayment("CASH");
  });
  const quantities = Object.fromEntries(basket.lines.map((l) => [l.product.id, l.quantity]));
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <ProductTiles products={products} onAdd={basket.add} quantities={quantities} disableOutOfStock />
      <section aria-label="Current sale" className="flex flex-col gap-4 rounded-xl bg-card p-5 shadow-xs ring-1 ring-foreground/10 lg:sticky lg:top-18">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Current sale</h2>
          {basket.lines.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={basket.clear}>Clear</Button>}
        </div>
        <BasketList basket={basket} empty="Tap a product to add it to the sale." />
        <div className="flex items-baseline justify-between border-t pt-3">
          <span className="text-sm text-muted-foreground">Total</span>
          <span className="text-figure font-semibold tabular-nums">{money(basket.total)}</span>
        </div>
        <div role="group" aria-label="Payment method" className="grid grid-cols-3 gap-2">
          {PAYMENT_METHODS.map((m) => (
            <Button key={m.value} type="button" variant={payment === m.value ? "default" : "outline"} aria-pressed={payment === m.value} className="h-12" onClick={() => setPayment(m.value)}>
              {m.label}
            </Button>
          ))}
        </div>
        {result && !result.ok && (
          <Alert variant="destructive"><AlertDescription>{result.message}</AlertDescription></Alert>
        )}
        <Button
          type="button"
          className="h-14 text-base"
          disabled={pending || basket.lines.length === 0}
          onClick={() => {
            const fd = new FormData();
            fd.set("lines", basket.asJson);
            fd.set("paymentMethod", payment);
            submit(fd);
          }}
        >
          {pending ? "Recording..." : basket.lines.length ? `Record sale ${money(basket.total)}` : "Record sale"}
        </Button>
        <p className="text-xs text-muted-foreground">No payment is processed. The payment method is recorded for reports only.</p>
      </section>
    </div>
  );
}

function LinesError() {
  const error = useContext(ErrorsContext).lines;
  return error ? <FieldError>{error}</FieldError> : null;
}

/**
 * The customer shop: tap products to add them, then choose when to collect and submit.
 * Products out of stock today can still be ordered for a later collection date.
 */
export function ShopOrder({ products, action }: { products: TileProduct[]; action: Action }) {
  const basket = useBasket(false);
  const { pending, result, submit } = useAction(action);
  const quantities = Object.fromEntries(basket.lines.map((l) => [l.product.id, l.quantity]));
  return (
    <form
      noValidate
      className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.set("lines", basket.asJson);
        submit(fd);
      }}
    >
      <ErrorsContext.Provider value={result?.ok ? {} : (result?.errors ?? {})}>
        <ProductTiles products={products} onAdd={basket.add} quantities={quantities} disableOutOfStock={false} />
        <section aria-label="Your order" className="flex flex-col gap-4 rounded-xl bg-card p-5 shadow-xs ring-1 ring-foreground/10 lg:sticky lg:top-18">
          <h2 className="text-base font-semibold">Your order</h2>
          <BasketList basket={basket} empty="Tap a product to add it to your order." />
          <LinesError />
          <div className="flex items-baseline justify-between border-t pt-3">
            <span className="text-sm text-muted-foreground">Total</span>
            <span className="text-figure font-semibold tabular-nums">{money(basket.total)}</span>
          </div>
          <CollectionField />
          <OrderExtras />
          {result && !result.ok && <Alert variant="destructive"><AlertDescription>{result.message}</AlertDescription></Alert>}
          <Button type="submit" className="h-12 text-base" disabled={pending}>{pending ? "Submitting..." : "Submit order"}</Button>
        </section>
      </ErrorsContext.Provider>
    </form>
  );
}

/**
 * A product's photo, or a plain tile with its initials when it has none.
 * The address includes the photo's update time so a replaced photo is fetched again.
 */
export function ProductImage({ product, className, priority = false }: { product: { id: number; name: string; imageUpdatedAt: Date | string | null }; className?: string; priority?: boolean }) {
  const initials = product.name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <div className={cn("relative overflow-hidden rounded-md bg-muted", className)}>
      {product.imageUpdatedAt ? (
        <Image src={`/product-image/${product.id}?v=${new Date(product.imageUpdatedAt).getTime()}`} alt={product.name} fill unoptimized priority={priority} sizes="200px" className="object-cover" />
      ) : (
        <span aria-hidden className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-muted-foreground">{initials}</span>
      )}
    </div>
  );
}

/**
 * A search and filter row. Filters apply as soon as they change (typing waits a moment),
 * and they stay in the address so a filtered list can be bookmarked or shared.
 */
export function FilterBar({ clearHref, hidden, children }: { clearHref: string; hidden?: Record<string, string>; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const current = useSearchParams().toString();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const apply = (form: HTMLFormElement) => {
    const params = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (typeof v === "string" && v !== "") params.set(k, v);
    // Keep the table's sort when a filter changes; paging starts again from page 1.
    const kept = new URLSearchParams(current);
    for (const k of ["sort", "dir"]) if (kept.get(k)) params.set(k, kept.get(k)!);
    router.replace(`${pathname}?${params}`, { scroll: false });
  };
  return (
    // The key resets the fields when the address changes, for example after Clear.
    <FilterChangeContext.Provider value={() => formRef.current && apply(formRef.current)}>
    <form
      ref={formRef}
      key={current}
      role="search"
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        clearTimeout(timer.current);
        apply(e.currentTarget);
      }}
      onChange={(e) => {
        const form = e.currentTarget;
        const typing = e.target instanceof HTMLInputElement && (e.target.type === "text" || e.target.type === "search");
        clearTimeout(timer.current);
        timer.current = setTimeout(() => apply(form), typing ? 500 : 0);
      }}
    >
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <button type="submit" className="sr-only">Apply filters</button>
      <Button variant="ghost" className="text-muted-foreground" asChild><Link href={clearHref}>Clear filters</Link></Button>
    </form>
    </FilterChangeContext.Provider>
  );
}
