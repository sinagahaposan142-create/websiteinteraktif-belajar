import type { Metadata } from "next";
import type { ReactNode } from "react";

import { DashboardShell } from "@/features/dashboard/components/dashboard-shell";
import { requireCurrentSession } from "@/server/auth/current-session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardLayout({ children }: { readonly children: ReactNode }) {
  const session = await requireCurrentSession();
  return <DashboardShell user={session.user}>{children}</DashboardShell>;
}
