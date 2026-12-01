import { AppShell } from "@/components/shell/app-shell";
import { Workspace } from "@/components/workspace/workspace";

export default function Home() {
  return (
    <AppShell>
      <Workspace />
    </AppShell>
  );
}
