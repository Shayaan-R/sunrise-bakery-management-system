// Module owner: Mohamed Shafie (25046932). Practice project, written with AI assistance.
import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { REPORTS, ReportService } from "@/services/ReportService";

/** Downloads the report on screen as a CSV file, with the same filters. Only roles that may view reports. */
export async function GET(req: NextRequest) {
  await requireUser("reports.view");
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const tab = REPORTS[sp.tab] ? sp.tab : "daily";
  const { filename, text } = await ReportService.csv(tab, ReportService.filter(tab, sp));
  // The byte-order mark makes Excel read the file as UTF-8.
  return new Response(`\uFEFF${text}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" },
  });
}
