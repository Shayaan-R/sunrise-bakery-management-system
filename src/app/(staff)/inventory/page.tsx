import type { MovementType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser, can } from "@/lib/auth";
import { STATUS_LABELS, dayRange, fmtDate, fmtDateTime, isoDate, qty, today } from "@/lib/utils";
import { InventoryService } from "@/services/InventoryService";
import { adjustStock, receiveDelivery, saveIngredient, saveSupplier } from "@/app/actions";
import { ActionButton, FormField, FormSheet, LineItems } from "@/components/forms";
import { EmptyRow, FilterBar, FilterField, PAGE_SIZE, PageHeader, Pager, Section, StatusBadge, TabLinks } from "@/components/layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const TABS = [
  { value: "ingredients", label: "Ingredients" },
  { value: "suppliers", label: "Suppliers" },
  { value: "deliveries", label: "Deliveries" },
  { value: "batches", label: "Batches and Expiry" },
  { value: "movements", label: "Stock Movements" },
];
const UNITS = ["kg", "g", "L", "ml", "pcs"];

type Params = Record<string, string | undefined>;
type SupplierOption = { id: number; name: string };

export default async function InventoryPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireUser("inventory.view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.value === sp.tab) ? sp.tab! : "ingredients";
  const alerts = await InventoryService.alerts();
  const suppliers = await prisma.supplier.findMany({ orderBy: { name: "asc" } });
  const activeSuppliers = suppliers.filter((s) => s.isActive);

  return (
    <>
      <PageHeader title="Ingredients and Suppliers" description="Ingredient stock, suppliers, deliveries, batch expiry dates and the history of every stock movement." />

      {alerts.lowStock.length > 0 && (
        <Alert>
          <AlertTitle>Low stock: {alerts.lowStock.length} ingredient(s) at or below reorder level</AlertTitle>
          <AlertDescription>{alerts.lowStock.map((i) => `${i.name} (${qty(i.currentQty)} ${i.unit}, reorder at ${qty(i.reorderLevel)})`).join("; ")}</AlertDescription>
        </Alert>
      )}
      {alerts.expired.length > 0 && (
        <Alert variant="destructive">
          <AlertTitle>Expired: {alerts.expired.length} batch(es) still hold stock</AlertTitle>
          <AlertDescription>{alerts.expired.map((b) => `${b.ingredient.name} batch ${b.batchNumber} (expired ${fmtDate(b.expiryDate)})`).join("; ")}. Expired stock is not used for production. Write it off on the Batches and Expiry tab.</AlertDescription>
        </Alert>
      )}
      {alerts.nearExpiry.length > 0 && (
        <Alert>
          <AlertTitle>Near expiry: {alerts.nearExpiry.length} batch(es) expire within {alerts.nearExpiryDays} day(s)</AlertTitle>
          <AlertDescription>{alerts.nearExpiry.map((b) => `${b.ingredient.name} batch ${b.batchNumber} (${fmtDate(b.expiryDate)})`).join("; ")}</AlertDescription>
        </Alert>
      )}

      <TabLinks base="/inventory" current={tab} tabs={TABS} />
      {tab === "ingredients" && <Ingredients sp={sp} suppliers={activeSuppliers} canManage={can(user.role, "ingredients.manage")} canAdjust={can(user.role, "stock.adjust")} />}
      {tab === "suppliers" && <Suppliers canManage={can(user.role, "suppliers.manage")} />}
      {tab === "deliveries" && <Deliveries sp={sp} suppliers={activeSuppliers} canReceive={can(user.role, "deliveries.receive")} />}
      {tab === "batches" && <Batches sp={sp} nearExpiryDays={alerts.nearExpiryDays} canAdjust={can(user.role, "stock.adjust")} />}
      {tab === "movements" && <Movements sp={sp} />}
    </>
  );
}

function IngredientFields({ suppliers, ingredient }: { suppliers: SupplierOption[]; ingredient?: { id: number; code: string; name: string; unit: string; reorderLevel: number; supplierId: number | null } }) {
  return (
    <>
      {ingredient && <input type="hidden" name="id" value={ingredient.id} />}
      <FormField name="code" label="Ingredient code" hint="Must be unique, for example ING-001."><Input id="code" name="code" defaultValue={ingredient?.code} /></FormField>
      <FormField name="name" label="Name"><Input id="name" name="name" defaultValue={ingredient?.name} /></FormField>
      <FormField name="unit" label="Unit of measurement">
        <NativeSelect id="unit" name="unit" defaultValue={ingredient?.unit ?? ""} className="w-full">
          <NativeSelectOption value="">Choose a unit</NativeSelectOption>
          {UNITS.map((u) => <NativeSelectOption key={u} value={u}>{u}</NativeSelectOption>)}
        </NativeSelect>
      </FormField>
      <FormField name="reorderLevel" label="Reorder level" hint="A warning is shown when stock is at or below this quantity.">
        <Input id="reorderLevel" name="reorderLevel" type="number" min="0" step="0.001" defaultValue={ingredient?.reorderLevel} />
      </FormField>
      <FormField name="supplierId" label="Usual supplier (optional)">
        <NativeSelect id="supplierId" name="supplierId" defaultValue={ingredient?.supplierId ?? ""} className="w-full">
          <NativeSelectOption value="">No supplier</NativeSelectOption>
          {suppliers.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.name}</NativeSelectOption>)}
        </NativeSelect>
      </FormField>
    </>
  );
}

async function Ingredients({ sp, suppliers, canManage, canAdjust }: { sp: Params; suppliers: SupplierOption[]; canManage: boolean; canAdjust: boolean }) {
  const all = await prisma.ingredient.findMany({
    where: sp.q ? { OR: [{ code: { contains: sp.q } }, { name: { contains: sp.q } }] } : {},
    include: { supplier: true },
    orderBy: { name: "asc" },
  });
  const rows = all.map((i) => ({ ...i, low: Number(i.currentQty) <= Number(i.reorderLevel) })).filter((i) => (sp.status === "LOW" ? i.low : sp.status === "OK" ? !i.low : true));
  return (
    <Section
      title="Ingredients"
      description="Quantities change only through deliveries, production use and authorised adjustments."
      action={canManage && (
        <FormSheet trigger="Add ingredient" title="Add ingredient" description="Stock starts at zero. Record a delivery to add stock." action={saveIngredient} submitLabel="Save ingredient">
          <IngredientFields suppliers={suppliers} />
        </FormSheet>
      )}
    >
      <div className="flex flex-col gap-4">
        <FilterBar clearHref="/inventory?tab=ingredients" hidden={{ tab: "ingredients" }}>
          <FilterField label="Search code or name"><Input name="q" defaultValue={sp.q} className="w-56" /></FilterField>
          <FilterField label="Stock status">
            <NativeSelect name="status" defaultValue={sp.status ?? ""}>
              <NativeSelectOption value="">All</NativeSelectOption>
              <NativeSelectOption value="LOW">Low stock</NativeSelectOption>
              <NativeSelectOption value="OK">Above reorder level</NativeSelectOption>
            </NativeSelect>
          </FilterField>
        </FilterBar>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead><TableHead>Name</TableHead><TableHead className="text-right">Current quantity</TableHead>
              <TableHead className="text-right">Reorder level</TableHead><TableHead>Unit</TableHead><TableHead>Supplier</TableHead><TableHead>Stock status</TableHead><TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && <EmptyRow columns={8} text="No ingredients match these filters." />}
            {rows.map((i) => (
              <TableRow key={i.id}>
                <TableCell className="font-medium">{i.code}</TableCell>
                <TableCell>{i.name}</TableCell>
                <TableCell className="text-right">{qty(i.currentQty)}</TableCell>
                <TableCell className="text-right">{qty(i.reorderLevel)}</TableCell>
                <TableCell>{i.unit}</TableCell>
                <TableCell>{i.supplier?.name ?? "-"}</TableCell>
                <TableCell><StatusBadge status={i.low ? "LOW" : "In stock"} /></TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    {canManage && (
                      <FormSheet trigger="Edit" title={`Edit ${i.code}`} action={saveIngredient} submitLabel="Save changes" variant="outline" size="sm">
                        <IngredientFields suppliers={suppliers} ingredient={{ ...i, reorderLevel: Number(i.reorderLevel) }} />
                      </FormSheet>
                    )}
                    {canAdjust && (
                      <FormSheet trigger="Adjust stock" title={`Adjust stock: ${i.name}`} description={`Current quantity ${qty(i.currentQty)} ${i.unit}. Adjustments are recorded in the audit log with your name and the time.`} action={adjustStock} submitLabel="Record adjustment" variant="outline" size="sm">
                        <input type="hidden" name="ingredientId" value={i.id} />
                        <FormField name="direction" label="Type of adjustment">
                          <NativeSelect id="direction" name="direction" defaultValue="" className="w-full">
                            <NativeSelectOption value="">Choose a type</NativeSelectOption>
                            <NativeSelectOption value="INCREASE">Increase (stock count correction)</NativeSelectOption>
                            <NativeSelectOption value="DECREASE">Decrease (stock count correction)</NativeSelectOption>
                            <NativeSelectOption value="WASTE">Write off as waste (damaged, spoiled or expired)</NativeSelectOption>
                          </NativeSelect>
                        </FormField>
                        <FormField name="quantity" label={`Quantity (${i.unit})`}><Input id="quantity" name="quantity" type="number" min="0" step="0.001" /></FormField>
                        <FormField name="reason" label="Reason"><Input id="reason" name="reason" /></FormField>
                      </FormSheet>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Section>
  );
}

async function Suppliers({ canManage }: { canManage: boolean }) {
  const suppliers = await prisma.supplier.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { deliveries: true } } } });
  const fields = (s?: (typeof suppliers)[number]) => (
    <>
      {s && <input type="hidden" name="id" value={s.id} />}
      <FormField name="name" label="Supplier name"><Input id="name" name="name" defaultValue={s?.name} /></FormField>
      <FormField name="contactPerson" label="Contact person (optional)"><Input id="contactPerson" name="contactPerson" defaultValue={s?.contactPerson ?? ""} /></FormField>
      <FormField name="phone" label="Phone"><Input id="phone" name="phone" defaultValue={s?.phone} /></FormField>
      <FormField name="email" label="Email (optional)"><Input id="email" name="email" type="email" defaultValue={s?.email ?? ""} /></FormField>
      <FormField name="address" label="Address (optional)"><Input id="address" name="address" defaultValue={s?.address ?? ""} /></FormField>
      <FormField name="isActive" label="Status">
        <NativeSelect id="isActive" name="isActive" defaultValue={s && !s.isActive ? "false" : "true"} className="w-full">
          <NativeSelectOption value="true">Active</NativeSelectOption>
          <NativeSelectOption value="false">Inactive</NativeSelectOption>
        </NativeSelect>
      </FormField>
    </>
  );
  return (
    <Section title="Suppliers" action={canManage && <FormSheet trigger="Register supplier" title="Register supplier" action={saveSupplier} submitLabel="Save supplier">{fields()}</FormSheet>}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead><TableHead>Contact person</TableHead><TableHead>Phone</TableHead><TableHead>Email</TableHead>
            <TableHead>Address</TableHead><TableHead className="text-right">Deliveries</TableHead><TableHead>Status</TableHead>{canManage && <TableHead />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {suppliers.length === 0 && <EmptyRow columns={8} text="No suppliers have been registered yet." />}
          {suppliers.map((s) => (
            <TableRow key={s.id}>
              <TableCell className="font-medium">{s.name}</TableCell>
              <TableCell>{s.contactPerson ?? "-"}</TableCell>
              <TableCell>{s.phone}</TableCell>
              <TableCell>{s.email ?? "-"}</TableCell>
              <TableCell>{s.address ?? "-"}</TableCell>
              <TableCell className="text-right">{s._count.deliveries}</TableCell>
              <TableCell><StatusBadge status={s.isActive ? "ACTIVE" : "Inactive"} /></TableCell>
              {canManage && (
                <TableCell className="text-right">
                  <FormSheet trigger="Edit" title={`Edit ${s.name}`} action={saveSupplier} submitLabel="Save changes" variant="outline" size="sm">{fields(s)}</FormSheet>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}

async function Deliveries({ sp, suppliers, canReceive }: { sp: Params; suppliers: SupplierOption[]; canReceive: boolean }) {
  const ingredients = await prisma.ingredient.findMany({ orderBy: { name: "asc" } });
  const page = Math.max(1, Number(sp.page) || 1);
  const where = {
    ...(Number(sp.supplier) ? { supplierId: Number(sp.supplier) } : {}),
    ...(sp.from || sp.to ? { deliveryDate: { ...(sp.from ? { gte: new Date(sp.from) } : {}), ...(sp.to ? { lte: new Date(sp.to) } : {}) } } : {}),
  };
  const [deliveries, total] = await Promise.all([
    prisma.ingredientDelivery.findMany({
      where, include: { supplier: true, receivedBy: true, batches: { include: { ingredient: true } } },
      orderBy: [{ deliveryDate: "desc" }, { id: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
    }),
    prisma.ingredientDelivery.count({ where }),
  ]);
  return (
    <Section
      title="Ingredient deliveries"
      description="Each delivery line becomes an ingredient batch with its own batch number and expiry date."
      action={canReceive && (
        <FormSheet trigger="Record delivery" title="Record delivery" description="Stock is increased as soon as the delivery is saved." action={receiveDelivery} submitLabel="Save delivery">
          <FormField name="supplierId" label="Supplier">
            <NativeSelect id="supplierId" name="supplierId" defaultValue="" className="w-full">
              <NativeSelectOption value="">Choose a supplier</NativeSelectOption>
              {suppliers.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.name}</NativeSelectOption>)}
            </NativeSelect>
          </FormField>
          <FormField name="deliveryDate" label="Delivery date"><Input id="deliveryDate" name="deliveryDate" type="date" max={isoDate(today())} defaultValue={isoDate(today())} className="w-fit" /></FormField>
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-medium">Ingredients received</p>
            <LineItems
              addLabel="Add ingredient"
              columns={[
                { key: "ingredientId", label: "Ingredient", type: "select", options: ingredients.map((i) => ({ value: String(i.id), label: `${i.name} (${i.unit})` })) },
                { key: "batchNumber", label: "Batch number", type: "text" },
                { key: "quantity", label: "Quantity", type: "number", step: "0.001" },
                { key: "expiryDate", label: "Expiry date", type: "date" },
              ]}
            />
          </div>
        </FormSheet>
      )}
    >
      <div className="flex flex-col gap-4">
        <FilterBar clearHref="/inventory?tab=deliveries" hidden={{ tab: "deliveries" }}>
          <FilterField label="Supplier">
            <NativeSelect name="supplier" defaultValue={sp.supplier ?? ""}>
              <NativeSelectOption value="">All suppliers</NativeSelectOption>
              {suppliers.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.name}</NativeSelectOption>)}
            </NativeSelect>
          </FilterField>
          <FilterField label="From"><Input type="date" name="from" defaultValue={sp.from} /></FilterField>
          <FilterField label="To"><Input type="date" name="to" defaultValue={sp.to} /></FilterField>
        </FilterBar>
        <Table>
          <TableHeader>
            <TableRow><TableHead>Reference</TableHead><TableHead>Delivery date</TableHead><TableHead>Supplier</TableHead><TableHead>Ingredients received (batch, expiry)</TableHead><TableHead>Received by</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {deliveries.length === 0 && <EmptyRow columns={5} text="No deliveries match these filters." />}
            {deliveries.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="font-medium">{d.reference}</TableCell>
                <TableCell>{fmtDate(d.deliveryDate)}</TableCell>
                <TableCell>{d.supplier.name}</TableCell>
                <TableCell className="whitespace-normal">
                  {d.batches.map((b) => (
                    <div key={b.id}>{b.ingredient.name}: {qty(b.quantityReceived)} {b.ingredient.unit} (batch {b.batchNumber}, {b.expiryDate ? `expires ${fmtDate(b.expiryDate)}` : "no expiry"})</div>
                  ))}
                </TableCell>
                <TableCell>{d.receivedBy.fullName}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pager base="/inventory" params={sp} page={page} total={total} />
      </div>
    </Section>
  );
}

async function Batches({ sp, nearExpiryDays, canAdjust }: { sp: Params; nearExpiryDays: number; canAdjust: boolean }) {
  const all = await prisma.ingredientBatch.findMany({
    where: { ...(sp.show === "all" ? {} : { quantityRemaining: { gt: 0 } }), ...(sp.q ? { OR: [{ batchNumber: { contains: sp.q } }, { ingredient: { name: { contains: sp.q } } }] } : {}) },
    include: { ingredient: true, delivery: true },
  });
  const rows = all
    .map((b) => ({ ...b, state: InventoryService.expiryState(b.expiryDate, nearExpiryDays) }))
    .filter((b) => (sp.status ? b.state === sp.status : true))
    .sort((a, b) => (a.expiryDate?.getTime() ?? Infinity) - (b.expiryDate?.getTime() ?? Infinity));
  return (
    <Section title="Ingredient batches and expiry dates" description={`Batches are used earliest expiry first. A batch is near expiry when it expires within ${nearExpiryDays} day(s).`}>
      <div className="flex flex-col gap-4">
        <FilterBar clearHref="/inventory?tab=batches" hidden={{ tab: "batches" }}>
          <FilterField label="Search ingredient or batch"><Input name="q" defaultValue={sp.q} className="w-56" /></FilterField>
          <FilterField label="Expiry status">
            <NativeSelect name="status" defaultValue={sp.status ?? ""}>
              <NativeSelectOption value="">All</NativeSelectOption>
              <NativeSelectOption value="EXPIRED">Expired</NativeSelectOption>
              <NativeSelectOption value="NEAR">Near expiry</NativeSelectOption>
              <NativeSelectOption value="OK">In date</NativeSelectOption>
            </NativeSelect>
          </FilterField>
          <FilterField label="Show">
            <NativeSelect name="show" defaultValue={sp.show ?? ""}>
              <NativeSelectOption value="">Batches with stock left</NativeSelectOption>
              <NativeSelectOption value="all">All batches</NativeSelectOption>
            </NativeSelect>
          </FilterField>
        </FilterBar>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ingredient</TableHead><TableHead>Batch number</TableHead><TableHead>Delivery</TableHead><TableHead className="text-right">Received</TableHead>
              <TableHead className="text-right">Remaining</TableHead><TableHead>Expiry date</TableHead><TableHead>Expiry status</TableHead>{canAdjust && <TableHead />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && <EmptyRow columns={8} text="No batches match these filters." />}
            {rows.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-medium">{b.ingredient.name}</TableCell>
                <TableCell>{b.batchNumber}</TableCell>
                <TableCell>{b.delivery?.reference ?? "Adjustment"}</TableCell>
                <TableCell className="text-right">{qty(b.quantityReceived)} {b.ingredient.unit}</TableCell>
                <TableCell className="text-right">{qty(b.quantityRemaining)} {b.ingredient.unit}</TableCell>
                <TableCell>{fmtDate(b.expiryDate)}</TableCell>
                <TableCell><StatusBadge status={b.state} /></TableCell>
                {canAdjust && (
                  <TableCell className="text-right">
                    {b.state === "EXPIRED" && Number(b.quantityRemaining) > 0 && (
                      <ActionButton action={adjustStock} label="Write off" values={{ ingredientId: b.ingredientId, batchId: b.id, direction: "WASTE", quantity: Number(b.quantityRemaining), reason: `Expired batch ${b.batchNumber} written off` }} />
                    )}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Section>
  );
}

async function Movements({ sp }: { sp: Params }) {
  const ingredients = await prisma.ingredient.findMany({ orderBy: { name: "asc" } });
  const types: MovementType[] = ["DELIVERY", "PRODUCTION_USE", "PRODUCTION_OUTPUT", "SALE", "ORDER", "ORDER_RETURN", "WASTE", "ADJUSTMENT"];
  const page = Math.max(1, Number(sp.page) || 1);
  const where = {
    ...(sp.item === "products" ? { productId: { not: null } } : Number(sp.item) ? { ingredientId: Number(sp.item) } : {}),
    ...(types.includes(sp.type as MovementType) ? { type: sp.type as MovementType } : {}),
    ...(sp.from && sp.to ? { createdAt: dayRange(sp.from, sp.to) } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.stockMovement.findMany({ where, include: { ingredient: true, product: true, user: true }, orderBy: { id: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.stockMovement.count({ where }),
  ]);
  return (
    <Section title="Stock movement history" description="Every addition, use, sale, waste and adjustment, with the balance afterwards, the user and the time. Movements are never edited or deleted.">
      <div className="flex flex-col gap-4">
        <FilterBar clearHref="/inventory?tab=movements" hidden={{ tab: "movements" }}>
          <FilterField label="Item">
            <NativeSelect name="item" defaultValue={sp.item ?? ""}>
              <NativeSelectOption value="">All items</NativeSelectOption>
              <NativeSelectOption value="products">Finished products</NativeSelectOption>
              {ingredients.map((i) => <NativeSelectOption key={i.id} value={i.id}>{i.name}</NativeSelectOption>)}
            </NativeSelect>
          </FilterField>
          <FilterField label="Movement type">
            <NativeSelect name="type" defaultValue={sp.type ?? ""}>
              <NativeSelectOption value="">All types</NativeSelectOption>
              {types.map((t) => <NativeSelectOption key={t} value={t}>{STATUS_LABELS[t]}</NativeSelectOption>)}
            </NativeSelect>
          </FilterField>
          <FilterField label="From"><Input type="date" name="from" defaultValue={sp.from} /></FilterField>
          <FilterField label="To"><Input type="date" name="to" defaultValue={sp.to} /></FilterField>
        </FilterBar>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date and time</TableHead><TableHead>Item</TableHead><TableHead>Type</TableHead><TableHead className="text-right">Quantity</TableHead>
              <TableHead className="text-right">Balance after</TableHead><TableHead>Reference</TableHead><TableHead>Reason</TableHead><TableHead>User</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && <EmptyRow columns={8} text="No stock movements match these filters." />}
            {rows.map((m) => {
              const unit = m.ingredient?.unit ?? "units";
              return (
                <TableRow key={m.id}>
                  <TableCell>{fmtDateTime(m.createdAt)}</TableCell>
                  <TableCell className="font-medium">{m.ingredient?.name ?? m.product?.name}</TableCell>
                  <TableCell>{STATUS_LABELS[m.type]}</TableCell>
                  <TableCell className="text-right">{Number(m.quantity) > 0 ? "+" : ""}{qty(m.quantity)} {unit}</TableCell>
                  <TableCell className="text-right">{qty(m.balanceAfter)} {unit}</TableCell>
                  <TableCell>{m.reference}</TableCell>
                  <TableCell className="max-w-56 whitespace-normal">{m.reason ?? "-"}</TableCell>
                  <TableCell>{m.user.fullName}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <Pager base="/inventory" params={sp} page={page} total={total} />
      </div>
    </Section>
  );
}
