import { notFound } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { UiKit } from "./ui-kit";

export const metadata = { title: "UI kit", robots: { index: false } };

export default function DevUiPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AppShell>
      <UiKit />
    </AppShell>
  );
}
