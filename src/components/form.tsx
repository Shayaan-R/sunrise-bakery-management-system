"use client";

import { createContext, useActionState, useContext, useEffect, useRef, startTransition } from "react";
import type { ActionResult } from "@/lib/action";

type Action = (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;

const PendingContext = createContext(false);

/**
 * Form wrapper for server actions: shows a pending state on submit,
 * then a clear success or error message returned by the server.
 * Submission is handled manually so the user's input is kept when the server rejects it
 * (React would otherwise reset the form after every action).
 */
export function ActionForm({
  action,
  children,
  className = "",
  resetOnSuccess = false,
  onSuccess,
  confirm,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: (r: ActionResult) => void;
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.(state);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        if (confirm && !window.confirm(confirm)) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
    >
      <PendingContext.Provider value={pending}>{children}</PendingContext.Provider>
      {state && !pending && (
        <div
          role={state.ok ? "status" : "alert"}
          data-form-message={state.ok ? "ok" : "error"}
          className={`mt-3 rounded-lg border px-3 py-2 text-sm ${state.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}
        >
          {state.message}
        </div>
      )}
    </form>
  );
}

export function SubmitButton({ children, className = "btn-primary", pendingText = "Saving…" }: { children: React.ReactNode; className?: string; pendingText?: string }) {
  const pending = useContext(PendingContext);
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? pendingText : children}
    </button>
  );
}
