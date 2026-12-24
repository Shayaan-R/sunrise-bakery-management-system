// Module owner: Mohamed Shafie (25046932). Practice project, written with AI assistance.
import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, CircleAlert, Clock } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { fmtDate, money, qty } from "@/lib/utils";
import { ReportService } from "@/services/ReportService";
import { PageHeader, ProductImage, Section, StatusBadge } from "@/components/layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Dashboard = Awaited<ReturnType<typeof ReportService.dashboard>>;

const time = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const weekday = (iso: string, style: "short" | "long" = "short") => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: style, timeZone: "UTC" });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The manager's start page: what needs doing first, today's figures, then today's collections and production. */
export default async function DashboardPage() {
  const user = await requireUser("dashboard.view");
  const d = await ReportService.dashboard();
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const todayIso = d.last7[6].date;

  return (
    <>
      <PageHeader title={`${greeting}, ${user.name.split(" ")[0]}`} description={`${weekday(todayIso, "long")} ${fmtDate(new Date(`${todayIso}T00:00:00Z`))}. Here is how the bakery is doing today.`}>
        <div className="flex flex-wrap gap-2">
          <Button asChild><Link href="/orders">New order</Link></Button>
          <Button variant="outline" asChild><Link href="/production?tab=plan">Plan batch</Link></Button>
          <Button variant="outline" asChild><Link href="/inventory?tab=deliveries">Record delivery</Link></Button>
          <Button variant="outline" asChild><Link href="/reports">Open reports</Link></Button>
        </div>
      </PageHeader>

      <NeedsAttention d={d} now={now} />
      <Figures d={d} />

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="flex flex-col gap-5">
          <Collections d={d} now={now} />
          <Production d={d} />
        </div>
        <div className="flex flex-col gap-5">
          <SalesChart days={d.last7} />
          <BestSellers d={d} />
        </div>
      </div>
    </>
  );
}

/** One line per problem, each with the button that fixes it. Severity is in the icon and the words, not only the colour. */
function NeedsAttention({ d, now }: { d: Dashboard; now: Date }) {
  const { expired, lowStock, nearExpiry, nearExpiryDays } = d.alerts;
  const overdue = d.collections.filter((o) => o.status !== "COLLECTED" && o.collectionAt < now);
  const short = d.batchesToday.filter((b) => d.shortIds.includes(b.id));
  const tasks: { urgent: boolean; title: string; detail?: string; href: string; action: string }[] = [];
  if (overdue.length) tasks.push({ urgent: true, title: `${plural(overdue.length, "collection")} overdue`, detail: overdue.map((o) => `${o.customer.name} (${time(o.collectionAt)})`).join(", "), href: "/orders?tab=due", action: "Open" });
  if (expired.length) tasks.push({ urgent: true, title: `${plural(expired.length, "expired ingredient batch", "expired ingredient batches")} still in stock`, detail: expired.map((b) => b.ingredient.name).join(", "), href: "/inventory?tab=batches&status=EXPIRED", action: "Write off" });
  if (short.length) tasks.push({ urgent: true, title: `${plural(short.length, "batch", "batches")} today short of ingredients`, detail: short.map((b) => b.product.name).join(", "), href: "/production?tab=plan", action: "Open plan" });
  if (d.toConfirm) tasks.push({ urgent: false, title: `${plural(d.toConfirm, "new order")} to confirm`, href: "/orders?status=RECEIVED", action: "Review" });
  if (lowStock.length) tasks.push({ urgent: false, title: `${plural(lowStock.length, "ingredient")} at or below reorder level`, detail: lowStock.map((i) => `${i.name} (${qty(i.currentQty)} ${i.unit})`).join(", "), href: "/inventory?tab=ingredients&status=LOW", action: "View" });
  if (nearExpiry.length) tasks.push({ urgent: false, title: `${plural(nearExpiry.length, "batch", "batches")} expire within ${plural(nearExpiryDays, "day")}`, detail: nearExpiry.map((b) => `${b.ingredient.name} (${fmtDate(b.expiryDate)})`).join(", "), href: "/inventory?tab=batches&status=NEAR", action: "View" });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-semibold">Needs attention</CardTitle>
        <CardDescription>{tasks.length ? "Most urgent first. Each button opens the page where it is fixed." : "Nothing is waiting for you."}</CardDescription>
      </CardHeader>
      <CardContent>
        {tasks.length === 0 ? (
          <p className="flex items-center gap-2 text-sm"><CheckCircle2 className="size-5 text-primary" aria-hidden /> All clear for today.</p>
        ) : (
          <ul className="divide-y">
            {tasks.map((t) => (
              <li key={t.title} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                {t.urgent ? <CircleAlert className="size-5 shrink-0 text-destructive" aria-hidden /> : <AlertTriangle className="size-5 shrink-0 text-warning-foreground" aria-hidden />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    <span className="sr-only">{t.urgent ? "Urgent: " : "To do: "}</span>{t.title}
                  </p>
                  {t.detail && <p className="truncate text-xs text-muted-foreground" title={t.detail}>{t.detail}</p>}
                </div>
                <Button variant={t.urgent ? "default" : "outline"} size="sm" asChild><Link href={t.href}>{t.action}</Link></Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** Four headline figures. Each card opens the page with the detail. */
function Figures({ d }: { d: Dashboard }) {
  const change = d.salesSameDayLastWeek ? Math.round(((d.salesToday - d.salesSameDayLastWeek) / d.salesSameDayLastWeek) * 100) : null;
  const lastWeekName = weekday(d.last7[6].date, "long");
  const collected = d.collections.filter((o) => o.status === "COLLECTED").length;
  const ready = d.collections.filter((o) => o.status === "READY_FOR_COLLECTION").length;
  const done = d.batchesToday.filter((b) => b.status === "COMPLETED");
  const made = done.reduce((n, b) => n + (b.actualQty ?? 0), 0);
  const planned = d.batchesToday.reduce((n, b) => n + b.plannedQty, 0);
  const wastePct = d.wasteWeek.planned ? Math.round((d.wasteWeek.waste / d.wasteWeek.planned) * 1000) / 10 : 0;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Figure href="/sales/history" label="Sales today" value={money(d.salesToday)}
        hint={change === null ? `No sales last ${lastWeekName}` : `${change >= 0 ? "Up" : "Down"} ${Math.abs(change)}% on last ${lastWeekName} (${money(d.salesSameDayLastWeek)})`} />
      <Figure href="/orders?tab=due" label="Collections today" value={String(d.collections.length)}
        hint={d.collections.length ? `${collected} collected, ${ready} ready, ${d.collections.length - collected - ready} still to finish` : "No orders due today"} />
      <Figure href="/production?tab=plan" label="Batches done today" value={`${done.length} of ${d.batchesToday.length}`}
        hint={d.batchesToday.length ? `${made} of ${planned} items made so far` : "Nothing planned for today"}>
        {d.batchesToday.length > 0 && <Progress value={done.length} max={d.batchesToday.length} label="Batches completed" />}
      </Figure>
      <Figure href="/reports?tab=wastage" label="Waste, last 7 days" value={plural(d.wasteWeek.waste, "item")} hint={`${wastePct}% of planned output`} />
    </div>
  );
}

function Figure({ href, label, value, hint, children }: { href: string; label: string; value: string; hint: string; children?: ReactNode }) {
  return (
    <Link href={href} className="group rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      <Card className="h-full transition-shadow [--card-spacing:--spacing(5)] group-hover:ring-primary/40">
        <CardHeader>
          <CardDescription>{label}</CardDescription>
          <CardTitle className="text-figure font-semibold tracking-tight whitespace-nowrap tabular-nums">{value}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
          {children}
          <span>{hint}</span>
        </CardContent>
      </Card>
    </Link>
  );
}

function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} className="h-2 overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full bg-primary" style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} />
    </div>
  );
}

/** Orders to be collected today, in time order. */
function Collections({ d, now }: { d: Dashboard; now: Date }) {
  return (
    <Section title="Collections today" description="Due today, earliest first." action={<Button variant="outline" size="sm" asChild><Link href="/orders?tab=due">All due today</Link></Button>}>
      {d.collections.length === 0 ? (
        <p className="text-sm text-muted-foreground">No orders are due for collection today.</p>
      ) : (
        <ul className="divide-y">
          {d.collections.map((o) => {
            const late = o.status !== "COLLECTED" && o.collectionAt < now;
            return (
              <li key={o.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <span className="flex w-14 shrink-0 items-center gap-1 text-sm font-medium tabular-nums"><Clock className="size-3.5 text-muted-foreground" aria-hidden />{time(o.collectionAt)}</span>
                <div className="min-w-0 flex-1">
                  <Link href={`/orders/${o.id}`} className="text-sm font-medium underline-offset-4 hover:underline">{o.customer.name}</Link>
                  <p className="text-xs text-muted-foreground">{o.reference}, {plural(o.items.length, "item")}{o.isSpecial ? ", special order" : ""}</p>
                </div>
                {late && <Badge variant="destructive">Overdue</Badge>}
                <StatusBadge status={o.status} />
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

/** Today's batches with planned against made, and the ones that cannot start. */
function Production({ d }: { d: Dashboard }) {
  return (
    <Section title="Production today" action={<Button variant="outline" size="sm" asChild><Link href="/production?tab=plan">Daily plan</Link></Button>}>
      {d.batchesToday.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing is planned for today.</p>
      ) : (
        <ul className="divide-y">
          {d.batchesToday.map((b) => (
            <li key={b.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <Link href={`/production/${b.id}`} className="text-sm font-medium underline-offset-4 hover:underline">{b.product.name}</Link>
                <p className="text-xs text-muted-foreground">{b.reference}, {b.staff.fullName}</p>
              </div>
              <div className="flex w-28 shrink-0 flex-col gap-1 text-right text-xs text-muted-foreground">
                {b.status === "COMPLETED" ? `${b.actualQty} of ${b.plannedQty} made` : `${b.plannedQty} planned`}
                <Progress value={b.status === "COMPLETED" ? b.actualQty ?? 0 : 0} max={b.plannedQty} label={`${b.product.name} made against planned`} />
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <StatusBadge status={b.status} />
                {d.shortIds.includes(b.id) && <StatusBadge status="Insufficient" />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Seven bars, one per day, today highlighted. One series, so no legend; a hidden table carries the same figures. */
function SalesChart({ days }: { days: Dashboard["last7"] }) {
  const max = Math.max(...days.map((x) => x.total), 1);
  const total = days.reduce((n, x) => n + x.total, 0);
  return (
    <Section title="Sales, last 7 days" description={`${money(total)} in total, counter sales and collected orders. Point at a bar for the figure.`}>
      <div className="flex h-44 items-end gap-0.5 border-b border-border" aria-hidden>
        {days.map((x, i) => {
          const isToday = i === days.length - 1;
          return (
            <div key={x.date} className="group relative flex h-full flex-1 flex-col items-center justify-end">
              {isToday && <span className="mb-1 text-xs font-medium whitespace-nowrap tabular-nums">{money(x.total)}</span>}
              <div className={`w-full max-w-12 rounded-t-[4px] ${isToday ? "bg-primary" : "bg-primary/35 group-hover:bg-primary/55"}`} style={{ height: `${Math.max(2, (x.total / max) * (isToday ? 80 : 88))}%` }} />
              <span className="pointer-events-none absolute -top-1 z-10 hidden -translate-y-full rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap shadow-sm group-hover:block">
                {weekday(x.date)} {fmtDate(new Date(`${x.date}T00:00:00Z`))}: {money(x.total)}, {plural(x.units, "item")}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-0.5 text-xs text-muted-foreground" aria-hidden>
        {days.map((x, i) => <span key={x.date} className={`flex-1 text-center ${i === days.length - 1 ? "font-medium text-foreground" : ""}`}>{i === days.length - 1 ? "Today" : weekday(x.date)}</span>)}
      </div>
      <table className="sr-only">
        <caption>Sales for each of the last 7 days</caption>
        <thead><tr><th>Day</th><th>Sales</th><th>Items</th></tr></thead>
        <tbody>{days.map((x) => <tr key={x.date}><td>{weekday(x.date, "long")} {fmtDate(new Date(`${x.date}T00:00:00Z`))}</td><td>{money(x.total)}</td><td>{x.units}</td></tr>)}</tbody>
      </table>
    </Section>
  );
}

/** Top five products over the last 7 days, with a bar for units sold. */
function BestSellers({ d }: { d: Dashboard }) {
  const max = Math.max(...d.bestSellers.map((p) => p.units), 1);
  return (
    <Section title="Best sellers" description="Last 7 days, counter sales and collected orders." action={<Button variant="outline" size="sm" asChild><Link href="/reports?tab=best">Full report</Link></Button>}>
      {d.bestSellers.length === 0 ? (
        <p className="text-sm text-muted-foreground">No sales in the last 7 days.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {d.bestSellers.map((p) => (
            <li key={p.code} className="flex items-center gap-3">
              {p.product && <ProductImage product={{ id: p.product.id, name: p.name, imageUpdatedAt: p.product.imageUpdatedAt }} className="size-10 shrink-0" />}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{p.name}</span>
                  <span className="shrink-0 tabular-nums">{plural(p.units, "sold", "sold")}</span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <div className="h-full rounded-full bg-primary/70" style={{ width: `${(p.units / max) * 100}%` }} />
                  </div>
                  <span className="w-24 shrink-0 text-right text-xs text-muted-foreground tabular-nums">{money(p.revenue)}</span>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
