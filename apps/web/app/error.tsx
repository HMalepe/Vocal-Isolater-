"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // surfaces in the browser console + any log drain; no user data included
    console.error(
      JSON.stringify({
        level: "error",
        service: "web-client",
        event: "render_error",
        digest: error.digest,
      }),
    );
  }, [error]);
  return (
    <div role="alert" className="mx-auto my-24 max-w-md space-y-4 px-4 text-center">
      <AlertTriangle className="mx-auto size-8 text-danger" aria-hidden />
      <h1 className="text-2xl font-semibold">That didn&apos;t load.</h1>
      <p className="text-text-dim">Something broke on this page. Your jobs are safe — try again.</p>
      <div className="flex justify-center gap-3">
        <Button onClick={reset}>Try again</Button>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Back to the studio
        </Link>
      </div>
    </div>
  );
}
