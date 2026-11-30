import Link from "next/link";

export default function Denied() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card max-w-md p-8 text-center">
        <div className="text-4xl">🔒</div>
        <h1 className="mt-3 text-xl font-bold">Access denied</h1>
        <p className="mt-2 text-sm text-stone-600">Your role does not have permission to open this page. If you need access, ask the administrator.</p>
        <Link href="/" className="btn-primary mt-5">Back to my home page</Link>
      </div>
    </div>
  );
}
