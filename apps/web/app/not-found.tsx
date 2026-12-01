import Link from "next/link";
import { AppShell } from "@/components/shell/app-shell";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <AppShell>
      <div className="mx-auto my-16 max-w-md space-y-4 text-center">
        <p className="font-mono text-sm text-text-dim">404</p>
        <h1 className="text-3xl font-semibold tracking-tight">Nothing here.</h1>
        <p className="text-text-dim">That page doesn&apos;t exist.</p>
        <Link href="/" className={buttonVariants({ size: "lg" })}>
          Back to the studio
        </Link>
      </div>
    </AppShell>
  );
}
