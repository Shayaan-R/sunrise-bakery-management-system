import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { registerCustomer } from "@/app/actions/auth";
import { getSettings } from "@/lib/settings";

export default async function RegisterPage() {
  const { customerAccessEnabled } = await getSettings();
  if (!customerAccessEnabled) {
    return (
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Online ordering is not available</CardTitle>
          <CardDescription>The bakery has turned off customer accounts. Please call or visit the bakery to place an order.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" className="w-full" asChild><Link href="/login">Back to sign in</Link></Button>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle className="text-xl">Create a customer account</CardTitle>
        <CardDescription>Order cakes and bakery items for collection</CardDescription>
      </CardHeader>
      <CardContent>
        <ActionForm action={registerCustomer}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="fullName">Full name</FieldLabel>
              <Input id="fullName" name="fullName" autoComplete="name" required />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="phone">Phone</FieldLabel>
                <Input id="phone" name="phone" autoComplete="tel" placeholder="+960 7xx xxxx" required />
              </Field>
              <Field>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input id="email" name="email" type="email" autoComplete="email" required />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="username">Username</FieldLabel>
              <Input id="username" name="username" autoComplete="username" required />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
              </Field>
              <Field>
                <FieldLabel htmlFor="confirm">Confirm password</FieldLabel>
                <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
              </Field>
            </div>
            <Field>
              <SubmitButton className="w-full">Create account</SubmitButton>
              <FieldDescription className="text-center">
                Already registered? <Link href="/login">Sign in</Link>
              </FieldDescription>
            </Field>
          </FieldGroup>
        </ActionForm>
      </CardContent>
    </Card>
  );
}
