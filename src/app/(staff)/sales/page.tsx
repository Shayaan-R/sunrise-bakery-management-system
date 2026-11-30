import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { STATUS_LABELS, dayRange, fmtDate, fmtDateTime, isoDate, money, parseDate, today } from "@/lib/utils";
import { ProductService } from "@/services/ProductService";
import { recordSale } from "@/app/actions";
import { ActionForm, FormField, LineItems } from "@/components/forms";
import { EmptyRow, FilterBar, FilterField, PageHeader, Section, StatusBadge } from "@/components/layout";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function SalesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireUser("sales.record");
  const sp = await searchParams;
  const day = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : isoDate(today());
  const [products, sales] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.sale.findMany({ where: { saleDate: dayRange(day, day) }, include: { staff: true, items: { include: { product: true } } }, orderBy: { id: "desc" } }),
  ]);

  return (
    <>
      <PageHeader title="Counter Sales" description="Record products sold at the counter. The total uses the current prices and stock is updated when the sale is saved." />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Section title="New sale" description="No payment is processed. The payment method is recorded for reports only.">
          <ActionForm action={recordSale} submitLabel="Record sale">
            <LineItems
              addLabel="Add product"
              totalFrom={{ select: "productId", quantity: "quantity" }}
              columns={[
                { key: "productId", label: "Product", type: "select", options: products.map((p) => ({ value: String(p.id), label: `${p.name} (${money(p.sellingPrice)}, ${p.stockQty} in stock)`, price: Number(p.sellingPrice) })) },
                { key: "quantity", label: "Quantity", type: "number", step: "1" },
              ]}
            />
            <FormField name="paymentMethod" label="Payment method">
              <NativeSelect id="paymentMethod" name="paymentMethod" defaultValue="CASH">
                <NativeSelectOption value="CASH">Cash</NativeSelectOption>
                <NativeSelectOption value="CARD">Card</NativeSelectOption>
                <NativeSelectOption value="BANK_TRANSFER">Bank Transfer</NativeSelectOption>
              </NativeSelect>
            </FormField>
          </ActionForm>
        </Section>

        <Section title="Product availability">
          <Table>
            <TableHeader><TableRow><TableHead>Product</TableHead><TableHead className="text-right">Price</TableHead><TableHead className="text-right">In stock</TableHead><TableHead>Availability</TableHead></TableRow></TableHeader>
            <TableBody>
              {products.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell className="text-right">{money(p.sellingPrice)}</TableCell>
                  <TableCell className="text-right">{p.stockQty}</TableCell>
                  <TableCell><StatusBadge status={ProductService.availability(p)} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      </div>

      <Section title={`Sales on ${fmtDate(parseDate(day))}`}>
        <div className="flex flex-col gap-4">
          <FilterBar clearHref="/sales">
            <FilterField label="Sale date"><Input type="date" name="date" defaultValue={day} max={isoDate(today())} /></FilterField>
          </FilterBar>
          <Table>
            <TableHeader><TableRow><TableHead>Reference</TableHead><TableHead>Date and time</TableHead><TableHead>Staff member</TableHead><TableHead>Products sold</TableHead><TableHead>Payment method</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
            <TableBody>
              {sales.length === 0 && <EmptyRow columns={6} text="No sales recorded on this date." />}
              {sales.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.reference}</TableCell>
                  <TableCell>{fmtDateTime(s.saleDate)}</TableCell>
                  <TableCell>{s.staff.fullName}</TableCell>
                  <TableCell className="whitespace-normal">{s.items.map((i) => `${i.quantity} x ${i.product.name}`).join(", ")}</TableCell>
                  <TableCell>{STATUS_LABELS[s.paymentMethod]}</TableCell>
                  <TableCell className="text-right">{money(s.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            {sales.length > 0 && (
              <TableFooter>
                <TableRow><TableCell colSpan={5}>{sales.length} sale(s)</TableCell><TableCell className="text-right">{money(sales.reduce((sum, s) => sum + Number(s.total), 0))}</TableCell></TableRow>
              </TableFooter>
            )}
          </Table>
        </div>
      </Section>
    </>
  );
}
