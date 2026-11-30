import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { login } from "@/app/actions/auth";
import { getSettings } from "@/lib/settings";

export default async function LoginPage() {
  const { customerAccessEnabled } = await getSettings();
  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle className="text-xl">Sign in</CardTitle>
        <CardDescription>Bakery management system</CardDescription>
      </CardHeader>
      <CardContent>
        <ActionForm action={login}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="username">Username</FieldLabel>
              <Input id="username" name="username" autoComplete="username" required autoFocus />
            </Field>
            <Field>
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </Field>
            <Field>
              <SubmitButton className="w-full">Sign in</SubmitButton>
              {customerAccessEnabled && (
                <FieldDescription className="text-center">
                  Customer? <Link href="/register">Create an account</Link> to order online.
                </FieldDescription>
              )}
            </Field>
          </FieldGroup>
        </ActionForm>
      </CardContent>
    </Card>
  );
}
