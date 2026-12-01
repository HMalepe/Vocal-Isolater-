import { AppShell } from "@/components/shell/app-shell";
import { Library } from "@/components/workspace/library";

export const metadata = { title: "Library" };

export default function LibraryPage() {
  return (
    <AppShell>
      <Library />
    </AppShell>
  );
}
