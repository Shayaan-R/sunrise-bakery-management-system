"use client";

import { createContext, startTransition, useActionState, useContext, useRef, useState } from "react";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Action = (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;
export type Confirm = { title: string; description: string; action: string; destructive?: boolean };

const PendingContext = createContext(false);

/**
 * Form wrapper for server actions.
 * - shows a spinner on the submit button while the server works;
 * - success messages appear as a toast, errors stay under the form until fixed;
 * - the user's input is kept when the server rejects it;
 * - optional confirmation dialog for irreversible actions.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  onSuccess,
  confirm,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: (r: ActionResult) => void;
  confirm?: Confirm;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const pendingData = useRef<FormData | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  // The success message is shown as soon as the server replies, so it still appears when the
  // action changes the page so much that this form is no longer shown (e.g. a status change).
  const [state, formAction, pending] = useActionState(async (prev: ActionResult | null, fd: FormData) => {
    const result = await action(prev, fd);
    if (result.ok) {
      toast.success(result.message);
      if (resetOnSuccess) formRef.current?.reset();
      onSuccess?.(result);
    }
    return result;
  }, null);

  const send = (fd: FormData) => startTransition(() => formAction(fd));

  return (
    <form
      ref={formRef}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const fd = new FormData(e.currentTarget);
        if (confirm) {
          pendingData.current = fd;
          setAskOpen(true);
          return;
        }
        send(fd);
      }}
    >
      <PendingContext.Provider value={pending}>{children}</PendingContext.Provider>
      {state && !state.ok && !pending && (
        <Alert variant="destructive" className="mt-4" data-form-message="error">
          <CircleAlert />
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      {confirm && (
        <AlertDialog open={askOpen} onOpenChange={setAskOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{confirm.title}</AlertDialogTitle>
              <AlertDialogDescription>{confirm.description}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction
                variant={confirm.destructive ? "destructive" : "default"}
                onClick={() => {
                  if (pendingData.current) send(pendingData.current);
                  pendingData.current = null;
                }}
              >
                {confirm.action}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </form>
  );
}

export function SubmitButton({
  children,
  variant = "default",
  className,
  size,
}: {
  children: React.ReactNode;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
}) {
  const pending = useContext(PendingContext);
  return (
    <Button type="submit" variant={variant} size={size} className={className} disabled={pending}>
      {pending && <Spinner data-icon="inline-start" />}
      {children}
    </Button>
  );
}
