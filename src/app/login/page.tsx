import Link from "next/link";
import { login } from "@/app/actions";
import { AdminService } from "@/services/AdminService";
import { ActionForm, FormField } from "@/components/forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const { customerAccess } = await AdminService.settings();
  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center p-6">
      <Card>
        <CardHeader>
          <CardTitle>Sunrise Bakery Management System</CardTitle>
          <CardDescription>Sign in with your username and password.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ActionForm action={login} submitLabel="Sign in">
            <FormField name="username" label="Username"><Input id="username" name="username" autoComplete="username" /></FormField>
            <FormField name="password" label="Password"><Input id="password" name="password" type="password" autoComplete="current-password" /></FormField>
          </ActionForm>
          {customerAccess && (
            <p className="text-sm text-muted-foreground">
              Customer without an account? <Link href="/register" className="underline">Register here</Link>.
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
