import { Badge, Card, Progress } from "@belajargratis/ui";

import type { StudentDashboardData } from "../dashboard.types";
import { ActivityList } from "../components/activity-list";
import { AppIcon } from "../components/app-icon";
import { MetricCard } from "../components/metric-card";
import { SectionHeading } from "../components/section-heading";
import { UnavailableFeature } from "../components/unavailable-feature";

export function StudentDashboard({ data }: { readonly data: StudentDashboardData }) {
  return (
    <div className="dashboard-view student-dashboard">
      <header className="dashboard-hero dashboard-hero--student">
        <div>
          <Badge tone="primary" dot>Perjalanan belajarmu</Badge>
          <h1>Ayo lanjut belajar, {data.user.displayName.split(" ")[0]}!</h1>
          <p>Satu langkah kecil hari ini bisa jadi pencapaian besar besok.</p>
        </div>
        <div className="student-hero__quest" aria-hidden="true">
          <span><AppIcon name="level" /></span>
          <i>Next quest</i>
        </div>
      </header>

      <div className="student-stats">
        <Card padding="lg" className="student-level-card" variant="accent">
          <div className="student-level-card__top">
            <span className="student-level-card__icon"><AppIcon name="level" /></span>
            <Badge>Belum tersedia</Badge>
          </div>
          <span>Level</span><strong>—</strong>
          <Progress value={0} label="Progres ke level berikutnya" showValue={false} />
        </Card>
        <MetricCard label="Total XP" icon="award" tone="purple" unavailable />
        <MetricCard label="Streak" icon="fire" tone="orange" unavailable />
        <MetricCard label="Kelas aktif" icon="class" tone="blue" unavailable />
      </div>

      <section>
        <SectionHeading title="Misi belajarmu" description="Aktivitas pembelajaran akan muncul setelah kamu terhubung ke kelas." />
        <div className="dashboard-grid dashboard-grid--student">
          <Card padding="lg" className="student-learning-card">
            <UnavailableFeature title="Belum ada kelas aktif" description="Kelas dan materi yang benar-benar terhubung ke akunmu akan muncul di sini." icon="book" />
          </Card>
          <div className="student-side-stack">
            <Card padding="lg"><SectionHeading title="Tugas & kuis" /><UnavailableFeature title="Tidak ada data tugas" description="Deadline dan kuis belum tersedia pada data saat ini." icon="quiz" /></Card>
            <Card padding="lg"><SectionHeading title="Achievements" /><UnavailableFeature title="Pencapaian menantimu" description="XP, badge, dan achievement akan diaktifkan bersama sistem gamifikasi." icon="award" /></Card>
          </div>
        </div>
      </section>

      <Card padding="lg">
        <SectionHeading title="Aktivitas akun" description="Catatan terbaru dari akun BelajarGratis-mu." />
        <ActivityList activities={data.recentActivity} />
      </Card>
    </div>
  );
}
