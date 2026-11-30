"use client";

// Client-side form helpers shared by every screen.
// They submit to a server action, show its message, and keep what the user typed when validation fails.

import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { money, type ActionResult } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

type Action = (fd: FormData) => Promise<ActionResult>;
type ButtonVariant = "default" | "outline" | "secondary" | "destructive" | "ghost";

const ErrorsContext = createContext<Record<string, string>>({});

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
export function ActionForm({ action, submitLabel, onDone, children }: { action: Action; submitLabel: string; onDone?: () => void; children: ReactNode }) {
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
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? "Saving..." : submitLabel}
      </Button>
    </form>
  );
}

/** A button that opens a side panel containing an ActionForm. The panel closes when the action succeeds. */
export function FormSheet({ trigger, title, description, action, submitLabel = "Save", variant = "default", size = "default", children }: {
  trigger: string; title: string; description?: string; action: Action; submitLabel?: string; variant?: ButtonVariant; size?: "default" | "sm"; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant={variant} size={size}>{trigger}</Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        <div className="px-4 pb-6">
          <ActionForm action={action} submitLabel={submitLabel} onDone={() => setOpen(false)}>{children}</ActionForm>
        </div>
      </SheetContent>
    </Sheet>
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

/** A single button that runs a server action with fixed values, for example "Start batch" or "Deactivate". */
export function ActionButton({ action, values, label, variant = "outline", size = "sm" }: {
  action: Action; values: Record<string, string | number | boolean>; label: string; variant?: ButtonVariant; size?: "default" | "sm";
}) {
  const { pending, submit } = useAction(action);
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={pending}
      onClick={() => {
        const fd = new FormData();
        for (const [k, v] of Object.entries(values)) fd.set(k, String(v));
        submit(fd);
      }}
    >
      {label}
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
        <div key={i} className="flex flex-wrap items-end gap-2 rounded-md border p-2">
          {columns.map((c) => (
            <label key={c.key} className={c.type === "select" ? "flex min-w-40 flex-1 flex-col gap-1 text-xs text-muted-foreground" : "flex w-32 flex-col gap-1 text-xs text-muted-foreground"}>
              {c.label}
              {c.type === "select" ? (
                <NativeSelect className="w-full" value={row[c.key]} onChange={(e) => set(i, c.key, e.target.value)} aria-label={`${c.label} ${i + 1}`}>
                  <NativeSelectOption value="">Choose...</NativeSelectOption>
                  {c.options?.map((o) => <NativeSelectOption key={o.value} value={o.value}>{o.label}</NativeSelectOption>)}
                </NativeSelect>
              ) : (
                <Input type={c.type} min={c.type === "number" ? 0 : undefined} step={c.step} value={row[c.key]} onChange={(e) => set(i, c.key, e.target.value)} aria-label={`${c.label} ${i + 1}`} />
              )}
            </label>
          ))}
          <Button type="button" variant="ghost" size="sm" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, n) => n !== i))}>Remove</Button>
        </div>
      ))}
      <div className="flex items-center justify-between">
        <Button type="button" variant="outline" size="sm" onClick={() => setRows([...rows, blank()])}>{addLabel}</Button>
        {total !== null && <p className="text-sm font-medium">Total: {money(total)}</p>}
      </div>
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

/** The order form, shared by staff (who enter the customer's details) and signed-in customers. */
export function OrderFields({ products, withCustomer }: { products: { value: string; label: string; price: number }[]; withCustomer: boolean }) {
  return (
    <>
      {withCustomer && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField name="customerName" label="Customer name"><Input id="customerName" name="customerName" /></FormField>
          <FormField name="customerPhone" label="Customer phone"><Input id="customerPhone" name="customerPhone" /></FormField>
        </div>
      )}
      <FormField name="collectionAt" label="Collection date and time">
        <Input id="collectionAt" name="collectionAt" type="datetime-local" className="w-fit" />
      </FormField>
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
