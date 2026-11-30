import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { label } from "@/lib/format";

export type Tone = "neutral" | "info" | "good" | "warn" | "bad" | "special";

const DOT: Record<Tone, string> = {
  neutral: "bg-muted-foreground/60",
  info: "bg-sky-500",
  good: "bg-emerald-500",
  warn: "bg-amber-500",
  bad: "bg-red-500",
  special: "bg-violet-500",
};

/** A status indicator: coloured dot plus a text label, so meaning never depends on colour alone. */
export function Indicator({ tone = "neutral", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-normal", tone === "bad" && "border-red-200 text-red-700", className)}>
      <span aria-hidden className={cn("size-1.5 rounded-full", DOT[tone])} />
      {children}
    </Badge>
  );
}

const STATUS_TONE: Record<string, Tone> = {
  RECEIVED: "neutral",
  CONFIRMED: "info",
  IN_PREPARATION: "warn",
  READY_FOR_COLLECTION: "special",
  COLLECTED: "good",
  CANCELLED: "bad",
  PLANNED: "neutral",
  IN_PROGRESS: "warn",
  COMPLETED: "good",
};

/** Order and production batch statuses. */
export function StatusBadge({ status }: { status: string }) {
  return <Indicator tone={STATUS_TONE[status] ?? "neutral"}>{label(status)}</Indicator>;
}
