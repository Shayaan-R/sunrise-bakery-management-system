import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut, Sun } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { logout } from "@/app/actions/auth";
import { ShopNav } from "@/components/shop-nav";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "CUSTOMER") redirect("/");
  const { customerAccessEnabled } = await getSettings();
  return (
    <div className="min-h-svh bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-6 px-6 py-3">
          <Link href="/shop" className="flex items-center gap-2 font-semibold">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground"><Sun className="size-4" /></span>
            Sunrise Bakery
          </Link>
          {customerAccessEnabled && <ShopNav />}
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-muted-foreground">{user.fullName}</span>
            <form action={logout}><Button variant="outline" size="sm"><LogOut data-icon="inline-start" />Sign out</Button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-6 p-6">
        {customerAccessEnabled ? children : (
          <Card className="mx-auto w-full max-w-lg">
            <CardHeader>
              <CardTitle>Online ordering is turned off</CardTitle>
              <CardDescription>The bakery has paused customer access. Please call or visit the bakery to place or check an order.</CardDescription>
            </CardHeader>
          </Card>
        )}
      </main>
    </div>
  );
}
