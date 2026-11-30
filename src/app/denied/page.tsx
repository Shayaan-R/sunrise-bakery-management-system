import Link from "next/link";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";

export default function Denied() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-muted p-6">
      <div className="w-full max-w-md rounded-xl border bg-background">
        <EmptyState icon={Lock} title="You don't have access to this page" description="Your role can't open this page. If you need it for your work, ask the administrator to change your role.">
          <Button asChild><Link href="/">Go to my home page</Link></Button>
        </EmptyState>
      </div>
    </div>
  );
}
