import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getViewer } from "@/lib/auth";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/?signin=1&next=/account");
  return (
    <AppShell>
      <h1 className="mb-6 text-4xl font-semibold">Account</h1>
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>{viewer.displayName}</CardTitle>
          <CardDescription>{viewer.email}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            Credits:{" "}
            <span data-timecode className="text-base font-medium">
              {viewer.credits}
            </span>
          </p>
          <p>
            Plan: <span className="capitalize">{viewer.plan}</span>
          </p>
        </CardContent>
      </Card>
    </AppShell>
  );
}
