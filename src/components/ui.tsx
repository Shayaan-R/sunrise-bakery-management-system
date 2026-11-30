import Link from "next/link";
import { label } from "@/lib/format";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-stone-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const tones = {
  gray: "bg-stone-100 text-stone-700 ring-stone-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
} as const;
export type Tone = keyof typeof tones;

export function Badge({ tone = "gray", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${tones[tone]}`}>{children}</span>;
}

const statusTones: Record<string, Tone> = {
  RECEIVED: "gray",
  CONFIRMED: "blue",
  IN_PREPARATION: "amber",
  READY_FOR_COLLECTION: "violet",
  COLLECTED: "green",
  CANCELLED: "red",
  PLANNED: "gray",
  IN_PROGRESS: "amber",
  COMPLETED: "green",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={statusTones[status] ?? "gray"}>{label(status)}</Badge>;
}

export function Stat({ label: l, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: "warn" | "bad" }) {
  return (
    <div className="card card-pad">
      <div className="text-xs font-semibold tracking-wide text-stone-500 uppercase">{l}</div>
      <div className={`mt-1 text-2xl font-bold ${tone === "bad" ? "text-red-600" : tone === "warn" ? "text-amber-600" : "text-stone-900"}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-stone-500">{hint}</div>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-10 text-center text-sm text-stone-500">{children}</div>;
}

export function Alert({ tone = "amber", title, children }: { tone?: "amber" | "red" | "green" | "blue"; title?: string; children?: React.ReactNode }) {
  const c = {
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    red: "border-red-200 bg-red-50 text-red-900",
    green: "border-emerald-200 bg-emerald-50 text-emerald-900",
    blue: "border-sky-200 bg-sky-50 text-sky-900",
  }[tone];
  return (
    <div className={`rounded-lg border px-4 py-3 text-sm ${c}`} role="alert">
      {title && <div className="font-semibold">{title}</div>}
      {children && <div className={title ? "mt-1" : ""}>{children}</div>}
    </div>
  );
}

export function Section({ title, actions, children, className = "" }: { title: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-5 py-3">
        <h2 className="font-semibold text-stone-900">{title}</h2>
        {actions}
      </div>
      <div>{children}</div>
    </section>
  );
}

export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <nav className="mb-5 flex flex-wrap gap-1">
      {items.map((i) => (
        <Link key={i.key} href={i.href} className={`tab ${i.key === active ? "tab-active" : ""}`}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function Field({ label: l, children, hint, className = "" }: { label: string; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{l}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}
