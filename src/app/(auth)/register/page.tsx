import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/form";
import { Field } from "@/components/ui";
import { registerCustomer } from "@/app/actions/auth";

export default function RegisterPage() {
  return (
    <>
      <h2 className="mb-4 text-lg font-semibold">Create a customer account</h2>
      <ActionForm action={registerCustomer} className="space-y-3">
        <Field label="Full name"><input name="fullName" className="input" required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Phone"><input name="phone" className="input" placeholder="+960 7xx xxxx" required /></Field>
          <Field label="Email"><input name="email" type="email" className="input" required /></Field>
        </div>
        <Field label="Username"><input name="username" className="input" autoComplete="username" required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Password"><input name="password" type="password" className="input" autoComplete="new-password" required minLength={8} /></Field>
          <Field label="Confirm password"><input name="confirm" type="password" className="input" autoComplete="new-password" required /></Field>
        </div>
        <SubmitButton className="btn-primary w-full" pendingText="Creating…">Create account</SubmitButton>
      </ActionForm>
      <p className="mt-5 text-center text-sm text-stone-500">
        Already registered? <Link href="/login" className="link">Sign in</Link>
      </p>
    </>
  );
}
