"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Wordmark } from "./wordmark";

const NAV = [
  { href: "/", label: "Studio" },
  { href: "/library", label: "Library" },
];

export function Header() {
  const router = useRouter();
  const pathname = usePathname();
  // In-app browsers and home-screen apps have no browser back button, so give every inner page one.
  const goBack = () => (window.history.length > 1 ? router.back() : router.push("/"));
  return (
    <header className="glass sticky top-0 z-40 border-b border-border">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-4 sm:px-6">
        {pathname !== "/" ? (
          <Button variant="ghost" size="sm" className="-ml-2 md:hidden" onClick={goBack}>
            <ChevronLeft /> Back
          </Button>
        ) : null}
        <Link href="/" aria-label="Stemcraft home" className="rounded-lg">
          <Wordmark />
        </Link>
        <nav aria-label="Primary" className="hidden gap-1 md:flex">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="rounded-lg px-3 py-2 text-sm text-text-dim transition-colors hover:text-foreground"
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <Sheet>
          <SheetTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="ml-auto md:hidden"
                aria-label="Open menu"
              />
            }
          >
            <Menu />
          </SheetTrigger>
          <SheetContent side="right">
            <SheetTitle className="px-4 pt-4">Menu</SheetTitle>
            <nav aria-label="Mobile" className="flex flex-col gap-1 p-4">
              {NAV.map((n) => (
                <SheetClose
                  key={n.href}
                  render={<Link href={n.href} />}
                  className="rounded-lg px-3 py-3 text-base hover:bg-surface-2"
                >
                  {n.label}
                </SheetClose>
              ))}
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
