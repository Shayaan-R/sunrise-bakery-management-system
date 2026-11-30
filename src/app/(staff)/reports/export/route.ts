import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { parseRange, salesByDay, salesByMonth, bestSellers, productionReport, deliveriesReport } from "@/lib/reports";
import { dbIso as isoDate } from "@/lib/format";

function csv(rows: (string | number | null | undefined)[][]) {
  return rows.map((r) => r.map((c) => {
    const s = c === null || c === undefined ? "" : String(c);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\n");
}

/** CSV export of the current report view (authorised users only). */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "reports.view")) return new NextResponse("Not authorised", { status: 403 });
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const range = parseRange(sp);
  const cat = sp.category ? Number(sp.category) : undefined;
  let rows: (string | number | null)[][] = [];
  switch (sp.tab) {
    case "sales":
      rows = sp.group === "month"
        ? [["Month", "Sales", "Units", "Revenue (MVR)"], ...(await salesByMonth(range, cat)).map((r) => [r.month, r.sales, r.units, r.revenue.toFixed(2)])]
        : [["Date", "Sales", "Units", "Revenue (MVR)"], ...(await salesByDay(range, cat)).map((r) => [r.date, r.sales, r.units, r.revenue.toFixed(2)])];
      break;
    case "best":
      rows = [["Rank", "Code", "Product", "Category", "Units", "Revenue (MVR)"], ...(await bestSellers(range, cat, 100)).map((r, i) => [i + 1, r.code, r.name, r.category, r.units, r.revenue.toFixed(2)])];
      break;
    case "production": {
      const { batches } = await productionReport(range, cat);
      rows = [["Batch", "Date", "Product", "Planned", "Actual", "Waste", "Status"], ...batches.map((b) => [b.batchCode, isoDate(b.productionDate), b.product.name, b.plannedQty, b.actualQty, b.wasteQty, b.status])];
      break;
    }
    case "deliveries":
      rows = [["Reference", "Date", "Supplier", "Ingredient", "Batch", "Quantity", "Unit", "Expiry"]];
      for (const d of await deliveriesReport(range, sp.supplier ? Number(sp.supplier) : undefined))
        for (const b of d.batches) rows.push([d.reference, isoDate(d.deliveryDate), d.supplier.name, b.ingredient.name, b.batchNumber, Number(b.quantityReceived), b.ingredient.unit, b.expiryDate ? isoDate(b.expiryDate) : ""]);
      break;
    case "stock":
      rows = [["Code", "Ingredient", "Current", "Reorder level", "Unit"], ...(await prisma.ingredient.findMany({ where: { isActive: true }, orderBy: { code: "asc" } })).map((i) => [i.code, i.name, Number(i.currentQty), Number(i.reorderLevel), i.unit])];
      break;
    default:
      return new NextResponse("Unknown report", { status: 400 });
  }
  return new NextResponse(csv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="sbms-${sp.tab}-${range.fromStr}-to-${range.toStr}.csv"` },
  });
}
