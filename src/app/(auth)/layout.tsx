export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 via-stone-50 to-brand-100 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-2xl text-white shadow">☀</div>
          <h1 className="text-xl font-bold text-stone-900">Sunrise Bakery</h1>
          <p className="text-sm text-stone-500">Bakery Management System</p>
        </div>
        <div className="card p-6">{children}</div>
      </div>
    </div>
  );
}
