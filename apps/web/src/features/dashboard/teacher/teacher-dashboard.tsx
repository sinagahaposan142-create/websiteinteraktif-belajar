import { Badge, Card, Tabs } from "@belajargratis/ui";

import type { TeacherDashboardData } from "../dashboard.types";
import { ActivityList } from "../components/activity-list";
import { AppIcon } from "../components/app-icon";
import { MetricCard } from "../components/metric-card";
import { SectionHeading } from "../components/section-heading";
import { UnavailableFeature } from "../components/unavailable-feature";

export function TeacherDashboard({ data }: { readonly data: TeacherDashboardData }) {
  return (
    <div className="dashboard-view teacher-dashboard">
      <header className="dashboard-hero dashboard-hero--teacher">
        <div>
          <Badge tone="warning" dot>Ruang mengajar</Badge>
          <h1>Halo, {data.user.displayName.split(" ")[0]}! 👋</h1>
          <p>Siapkan kelas yang bermakna, lihat prioritas, dan dukung setiap siswa.</p>
        </div>
        <div className="teacher-hero__art" aria-hidden="true">
          <span><AppIcon name="teacher" /></span>
          <i>ABC</i>
        </div>
      </header>

      <section>
        <SectionHeading title="Ringkasan mengajar" description="Metrik akademik akan aktif setelah domain kelas tersedia." />
        <div className="metrics-grid metrics-grid--teacher">
          <MetricCard label="Kelas" icon="class" tone="orange" unavailable />
          <MetricCard label="Siswa" icon="student" tone="blue" unavailable />
          <MetricCard label="Kuis" icon="quiz" tone="purple" unavailable />
          <MetricCard label="Tugas" icon="book" tone="green" unavailable />
          <MetricCard label="Nilai rata-rata" icon="chart" tone="pink" unavailable />
        </div>
      </section>

      <div className="dashboard-grid dashboard-grid--teacher">
        <Card padding="lg" className="teacher-focus-card">
          <SectionHeading eyebrow="Fokus hari ini" title="Kelas & pekerjaan" description="Kelola agenda mengajar dari area ini." />
          <Tabs
            label="Data mengajar"
            tabs={[
              { id: "classes", label: "Kelas", content: <UnavailableFeature title="Belum ada data kelas" description="Model kelas dan keanggotaan akan dibangun pada phase domain berikutnya." icon="class" /> },
              { id: "assignments", label: "Tugas", content: <UnavailableFeature title="Belum ada data tugas" description="Tugas dan pengumpulan belum tersedia di database saat ini." icon="book" /> },
              { id: "quizzes", label: "Kuis", content: <UnavailableFeature title="Belum ada data kuis" description="Bank soal dan kuis akan hadir tanpa data contoh palsu." icon="quiz" /> },
            ]}
          />
        </Card>
        <Card padding="lg">
          <SectionHeading title="Aktivitas terbaru" description="Aktivitas keamanan akun Anda." />
          <ActivityList activities={data.recentActivity} />
        </Card>
      </div>
    </div>
  );
}
