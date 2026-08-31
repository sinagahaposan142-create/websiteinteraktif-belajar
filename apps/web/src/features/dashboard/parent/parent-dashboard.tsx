import { Alert, Badge, Card, Tabs } from "@belajargratis/ui";

import type { ParentDashboardData } from "../dashboard.types";
import { ActivityList } from "../components/activity-list";
import { AppIcon } from "../components/app-icon";
import { MetricCard } from "../components/metric-card";
import { SectionHeading } from "../components/section-heading";
import { UnavailableFeature } from "../components/unavailable-feature";

export function ParentDashboard({ data }: { readonly data: ParentDashboardData }) {
  return (
    <div className="dashboard-view parent-dashboard">
      <header className="dashboard-hero dashboard-hero--parent">
        <div>
          <Badge tone="success" dot>Ruang keluarga</Badge>
          <h1>Halo, {data.user.displayName.split(" ")[0]}</h1>
          <p>Temani proses belajar anak dengan informasi yang jelas dan penuh dukungan.</p>
        </div>
        <div className="parent-hero__art" aria-hidden="true"><AppIcon name="family" /></div>
      </header>

      <Alert tone="info" title="Data anak belum terhubung">
        Relasi orang tua–anak belum tersedia pada model database. Dashboard ini tidak menampilkan data contoh agar privasi dan akurasi tetap terjaga.
      </Alert>

      <section>
        <SectionHeading title="Ringkasan keluarga" description="Semua data anak nantinya dibatasi oleh relasi kepemilikan yang terverifikasi." />
        <div className="metrics-grid metrics-grid--parent">
          <MetricCard label="Anak" icon="family" tone="green" unavailable />
          <MetricCard label="Kelas" icon="class" tone="blue" unavailable />
          <MetricCard label="Progres" icon="chart" tone="purple" unavailable />
          <MetricCard label="Nilai" icon="award" tone="orange" unavailable />
          <MetricCard label="Tugas" icon="book" tone="pink" unavailable />
          <MetricCard label="Kehadiran" icon="calendar" tone="green" unavailable />
        </div>
      </section>

      <div className="dashboard-grid dashboard-grid--parent">
        <Card padding="lg" className="parent-child-card">
          <SectionHeading eyebrow="Anak saya" title="Belum ada profil anak" description="Profil hanya akan tampil setelah relasi orang tua–anak diverifikasi." />
          <UnavailableFeature title="Hubungan keluarga belum tersedia" description="Fitur penghubung akun akan hadir pada phase manajemen pengguna dan kelas." icon="family" />
        </Card>
        <Card padding="lg">
          <Tabs
            label="Pemantauan anak"
            tabs={[
              { id: "progress", label: "Progres", content: <UnavailableFeature title="Belum ada progres" description="Progres belajar membutuhkan data kelas dan penyelesaian materi." icon="chart" /> },
              { id: "scores", label: "Nilai", content: <UnavailableFeature title="Belum ada nilai" description="Nilai akan berasal dari kuis dan pengumpulan tugas." icon="award" /> },
              { id: "attendance", label: "Kehadiran", content: <UnavailableFeature title="Belum ada kehadiran" description="Data kehadiran belum tersedia di database." icon="calendar" /> },
            ]}
          />
        </Card>
      </div>

      <Card padding="lg">
        <SectionHeading title="Aktivitas akun" description="Aktivitas keamanan terbaru akun orang tua." />
        <ActivityList activities={data.recentActivity} />
      </Card>
    </div>
  );
}
