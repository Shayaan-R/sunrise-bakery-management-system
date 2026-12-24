// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import Link from "next/link";
import { login } from "@/app/actions";
import { AdminService } from "@/services/AdminService";
import { ActionForm, FormField } from "@/components/forms";
import { AuthShell } from "@/components/layout";
import { Input } from "@/components/ui/input";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const { customerAccess } = await AdminService.settings();
  return (
    <AuthShell title="Sign in" description="Use the username and password the bakery gave you.">
      <ActionForm action={login} submitLabel="Sign in" wide>
        <FormField name="username" label="Username"><Input id="username" name="username" autoComplete="username" className="h-10" /></FormField>
        <FormField name="password" label="Password"><Input id="password" name="password" type="password" autoComplete="current-password" className="h-10" /></FormField>
      </ActionForm>
      {customerAccess && (
        <p className="text-sm text-muted-foreground">
          New customer? <Link href="/register" className="font-medium text-primary underline-offset-4 hover:underline">Create an account</Link> to order online.
        </p>
      )}
    </AuthShell>
  );
}
