import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function DeniedPage() {
  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-3 p-6">
      <h1 className="text-xl font-semibold">Access denied</h1>
      <p className="text-sm text-muted-foreground">Your role is not allowed to open this page. If you need access, ask the administrator.</p>
      <Button asChild className="self-start"><Link href="/">Back to my start page</Link></Button>
    </main>
  );
}
