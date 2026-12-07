import Link from "next/link";
import { register } from "@/app/actions";
import { AdminService } from "@/services/AdminService";
import { ActionForm, FormField } from "@/components/forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const { customerAccess } = await AdminService.settings();
  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center p-6">
      <Card>
        <CardHeader>
          <CardTitle>Customer registration</CardTitle>
          <CardDescription>
            {customerAccess ? "Create an account to place orders and check their status." : "Online ordering is currently unavailable. Please contact the bakery to place an order."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {customerAccess && (
            <ActionForm action={register} submitLabel="Create account">
              <FormField name="fullName" label="Full name"><Input id="fullName" name="fullName" /></FormField>
              <FormField name="phone" label="Phone number"><Input id="phone" name="phone" /></FormField>
              <FormField name="email" label="Email (optional)"><Input id="email" name="email" type="email" /></FormField>
              <FormField name="username" label="Username"><Input id="username" name="username" autoComplete="username" /></FormField>
              <FormField name="password" label="Password" hint="At least 8 characters."><Input id="password" name="password" type="password" autoComplete="new-password" /></FormField>
            </ActionForm>
          )}
          <p className="text-sm text-muted-foreground"><Link href="/login" className="underline">Back to sign in</Link></p>
        </CardContent>
      </Card>
    </main>
  );
}
