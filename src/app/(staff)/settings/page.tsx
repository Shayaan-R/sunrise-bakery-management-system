import { requirePermission } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { dateTime } from "@/lib/format";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { saveSettings } from "@/app/actions/settings";

/** Administrator: system settings. */
export default async function SettingsPage() {
  await requirePermission("settings.manage");
  const s = await getSettings();
  const by = s.updatedById ? await prisma.user.findUnique({ where: { id: s.updatedById }, select: { fullName: true } }) : null;
  return (
    <>
      <PageHeader title="System settings" description={by ? `Last changed by ${by.fullName}, ${dateTime(s.updatedAt)}` : "Settings that apply to everyone using the system"} />
      <Card className="max-w-2xl">
        <CardHeader><CardTitle>General</CardTitle><CardDescription>Changes apply straight away</CardDescription></CardHeader>
        <CardContent>
          <ActionForm action={saveSettings}>
            <FieldGroup>
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="customerAccessEnabled">Customer access</FieldLabel>
                  <FieldDescription>Let customers create accounts, browse products, place orders and check order status online. When off, customers can’t sign in.</FieldDescription>
                </FieldContent>
                <Switch id="customerAccessEnabled" name="customerAccessEnabled" defaultChecked={s.customerAccessEnabled} />
              </Field>
              <FieldSeparator />
              <Field>
                <FieldLabel htmlFor="nearExpiryDays">Near-expiry warning period (days)</FieldLabel>
                <Input id="nearExpiryDays" name="nearExpiryDays" type="number" min={1} max={60} step={1} defaultValue={s.nearExpiryDays} className="w-32" required />
                <FieldDescription>Ingredient batches that expire within this many days are listed as near expiry.</FieldDescription>
              </Field>
              <div><SubmitButton>Save settings</SubmitButton></div>
            </FieldGroup>
          </ActionForm>
        </CardContent>
      </Card>
    </>
  );
}
