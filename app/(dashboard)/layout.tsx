import React from "react";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { CommandPalette } from "@/components/ui/CommandPalette";
import { NavigationProgress } from "@/components/layout/NavigationProgress";
import { getPrimarySession, getServerSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Defense-in-depth: verify Step 1 + Step 2 MFA session server-side so
  // no dashboard route (including /docs) can ever render without auth.
  const session = await getServerSession();
  if (!session) {
    const primary = await getPrimarySession();
    if (primary) {
      redirect("/verify-2fa");
    }
    redirect("/login");
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      {/* Collapsible Left Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar />
        <main className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
          <div className="max-w-[1280px] mx-auto w-full space-y-6 animate-page-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Global Command Palette */}
      <CommandPalette />
      <NavigationProgress />
    </div>
  );
}
