// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import Link from "next/link";
import { register } from "@/app/actions";
import { AdminService } from "@/services/AdminService";
import { ActionForm, FormField } from "@/components/forms";
import { AuthShell } from "@/components/layout";
import { Input } from "@/components/ui/input";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const { customerAccess } = await AdminService.settings();
  return (
    <AuthShell
      title="Create a customer account"
      description={customerAccess ? "Order online for collection and follow your orders." : "Online ordering is currently unavailable. Please contact the bakery to place an order."}
    >
      {customerAccess && (
        <ActionForm action={register} submitLabel="Create account" wide>
          <FormField name="fullName" label="Full name"><Input id="fullName" name="fullName" autoComplete="name" /></FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField name="phone" label="Phone number"><Input id="phone" name="phone" type="tel" autoComplete="tel" /></FormField>
            <FormField name="email" label="Email (optional)"><Input id="email" name="email" type="email" autoComplete="email" /></FormField>
          </div>
          <FormField name="username" label="Username"><Input id="username" name="username" autoComplete="username" /></FormField>
          <FormField name="password" label="Password" hint="At least 8 characters."><Input id="password" name="password" type="password" autoComplete="new-password" /></FormField>
        </ActionForm>
      )}
      <p className="text-sm text-muted-foreground">
        Already registered? <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">Sign in</Link>
      </p>
    </AuthShell>
  );
}
