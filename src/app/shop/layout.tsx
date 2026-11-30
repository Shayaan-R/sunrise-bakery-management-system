import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { logout } from "@/app/actions/auth";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "CUSTOMER") redirect("/dashboard");
  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
          <Link href="/shop" className="flex items-center gap-2 font-bold"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">☀</span>Sunrise Bakery</Link>
          <nav className="flex gap-1 text-sm">
            <Link href="/shop" className="tab">Products</Link>
            <Link href="/shop/order" className="tab">Place an order</Link>
            <Link href="/shop/orders" className="tab">My orders</Link>
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-stone-600">{user.fullName}</span>
            <form action={logout}><button className="btn-secondary btn-sm">Sign out</button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-6">{children}</main>
    </div>
  );
}
