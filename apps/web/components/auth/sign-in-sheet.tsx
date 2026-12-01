"use client";

import { useState, type FormEvent, type ReactElement } from "react";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { createClient } from "@/lib/supabase/client";

type State = "idle" | "sending" | "sent" | "error";

export function SignInSheet({
  trigger,
  next = "/app",
  defaultOpen = false,
}: {
  trigger: ReactElement;
  next?: string;
  defaultOpen?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<State>("idle");
  const [message, setMessage] = useState("");
  const redirectTo = () =>
    `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function google() {
    setState("sending");
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirectTo() },
    });
    if (error) {
      setState("error");
      setMessage("Google sign-in didn't start. Try the email link instead.");
    }
  }

  async function magic(e: FormEvent) {
    e.preventDefault();
    setState("sending");
    const { error } = await createClient().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo() },
    });
    if (error) {
      setState("error");
      setMessage("We couldn't send that link. Check the address and try again.");
    } else {
      setState("sent");
    }
  }

  return (
    <Sheet defaultOpen={defaultOpen}>
      <SheetTrigger render={trigger} />
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="text-xl">Sign in to Stemcraft</SheetTitle>
          <SheetDescription>New here? You&apos;ll get 3 free songs on us.</SheetDescription>
        </SheetHeader>
        <div className="space-y-6 p-4">
          <Button
            variant="outline"
            size="lg"
            className="w-full"
            onClick={google}
            disabled={state === "sending"}
          >
            Continue with Google
          </Button>
          <div className="flex items-center gap-3 text-xs text-text-dim" aria-hidden>
            <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
          </div>
          {state === "sent" ? (
            <p
              role="status"
              className="rounded-[10px] border border-border bg-surface-2 p-4 text-sm"
            >
              Check <strong>{email}</strong> — your sign-in link is on its way.
            </p>
          ) : (
            <form onSubmit={magic} className="space-y-3">
              <label htmlFor="signin-email" className="text-sm text-text-dim">
                Email
              </label>
              <Input
                id="signin-email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@studio.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Button type="submit" size="lg" className="w-full" loading={state === "sending"}>
                <Mail /> Email me a link
              </Button>
              {state === "error" && (
                <p role="alert" className="text-sm text-danger">
                  {message}
                </p>
              )}
            </form>
          )}
          <p className="text-xs text-text-dim">
            By continuing you agree to the Terms and confirm you only upload audio you have the
            rights to.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
