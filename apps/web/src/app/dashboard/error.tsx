"use client";

import { ErrorState } from "@belajargratis/ui";
import { useEffect } from "react";

export default function DashboardError({ error, reset }: { readonly error: Error; readonly reset: () => void }) {
  useEffect(() => {
    console.error("Dashboard rendering failed", error);
  }, [error]);

  return (
    <div className="dashboard-main">
      <ErrorState
        title="Dashboard belum bisa dimuat"
        description="Terjadi kendala saat mengambil data. Data Anda tetap aman. Silakan coba kembali."
        onRetry={reset}
      />
    </div>
  );
}
