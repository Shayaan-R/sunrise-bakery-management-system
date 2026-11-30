import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { label } from "@/lib/format";

const FLOW = ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION", "COLLECTED"] as const;

/** The order status sequence from the case study, with the current step highlighted. */
export function OrderProgress({ status }: { status: string }) {
  const step = FLOW.indexOf(status as (typeof FLOW)[number]);
  return (
    <ol className="grid grid-cols-5 gap-2" aria-label="Order progress">
      {FLOW.map((s, i) => (
        <li
          key={s}
          aria-current={i === step ? "step" : undefined}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-md border px-2 py-2 text-center text-xs font-medium",
            i < step && "border-emerald-200 bg-emerald-50 text-emerald-700",
            i === step && "border-primary bg-primary text-primary-foreground",
            i > step && "text-muted-foreground",
          )}
        >
          {i < step && <Check className="size-3.5" aria-hidden />}
          {label(s)}
        </li>
      ))}
    </ol>
  );
}
