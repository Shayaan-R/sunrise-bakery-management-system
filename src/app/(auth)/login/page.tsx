import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/form";
import { Field } from "@/components/ui";
import { login } from "@/app/actions/auth";

export default function LoginPage() {
  return (
    <>
      <h2 className="mb-4 text-lg font-semibold">Sign in</h2>
      <ActionForm action={login} className="space-y-4">
        <Field label="Username">
          <input name="username" className="input" autoComplete="username" required autoFocus />
        </Field>
        <Field label="Password">
          <input name="password" type="password" className="input" autoComplete="current-password" required />
        </Field>
        <SubmitButton className="btn-primary w-full" pendingText="Signing in…">Sign in</SubmitButton>
      </ActionForm>
      <p className="mt-5 text-center text-sm text-stone-500">
        Customer? <Link href="/register" className="link">Create an account</Link> to place special orders.
      </p>
    </>
  );
}
