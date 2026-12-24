// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function DeniedPage() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardContent className="flex flex-col items-start gap-4">
          <div className="flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <ShieldAlert className="size-5" aria-hidden />
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">Access denied</h1>
            <p className="text-sm text-muted-foreground">Your role cannot open this page. If you need it for your work, ask the administrator to change your role.</p>
          </div>
          <Button asChild><Link href="/">Back to my start page</Link></Button>
        </CardContent>
      </Card>
    </main>
  );
}
