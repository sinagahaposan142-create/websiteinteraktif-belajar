import { LoadingState } from "@belajargratis/ui";

export default function DashboardLoading() {
  return (
    <LoadingState
      title="Menyiapkan dashboard…"
      description="Kami sedang mengambil data terbaru dari ruang belajar Anda."
    />
  );
}
