import { AppShell } from "@/components/shell/app-shell";
import { JobPage } from "@/components/workspace/job-view";

export const metadata = { title: "Job" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AppShell>
      <JobPage id={id} />
    </AppShell>
  );
}
