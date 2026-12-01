"use client";

import Link from "next/link";
import { LogOut, Menu, Settings, User } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { CreditBadge } from "./credit-badge";
import { Wordmark } from "./wordmark";

const NAV = [
  { href: "/app", label: "Studio" },
  { href: "/library", label: "Library" },
  { href: "/pricing", label: "Pricing" },
];

export function Header() {
  return (
    <header className="glass sticky top-0 z-40 border-b border-border">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-4 sm:px-6">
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
        <div className="ml-auto flex items-center gap-3">
          <CreditBadge />
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Account menu"
              className="rounded-full focus-visible:outline-2"
            >
              <Avatar>
                <AvatarFallback>HM</AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem render={<Link href="/account" />}>
                <User /> Account
              </DropdownMenuItem>
              <DropdownMenuItem render={<Link href="/account" />}>
                <Settings /> Settings
              </DropdownMenuItem>
              <DropdownMenuItem>
                <LogOut /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Sheet>
            <SheetTrigger
              render={
                <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu" />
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
      </div>
    </header>
  );
}
