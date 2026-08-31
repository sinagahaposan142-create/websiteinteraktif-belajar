import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Progress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@belajargratis/ui";

import type { AdminDashboardData } from "../dashboard.types";
import { ActivityList } from "../components/activity-list";
import { AppIcon } from "../components/app-icon";
import { MetricCard } from "../components/metric-card";
import { SectionHeading } from "../components/section-heading";

const roleLabels = { ADMIN: "Admin", TEACHER: "Guru", STUDENT: "Siswa", PARENT: "Orang tua" } as const;

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(new Date(value));
}

export function AdminDashboard({ data }: { readonly data: AdminDashboardData }) {
  const activeRatio = data.totalUsers === 0 ? 0 : (data.activeUsers / data.totalUsers) * 100;

  return (
    <div className="dashboard-view admin-dashboard">
      <header className="dashboard-hero dashboard-hero--admin">
        <div>
          <Badge tone="primary" dot>Kontrol pusat</Badge>
          <h1>Selamat datang, {data.user.displayName.split(" ")[0]}</h1>
          <p>Pantau kesehatan platform dan aktivitas pengguna dari satu tempat.</p>
        </div>
        <div className="dashboard-hero__visual" aria-hidden="true">
          <span><AppIcon name="chart" /></span>
          <i /><i /><i />
        </div>
      </header>

      <section aria-labelledby="admin-metrics-title">
        <SectionHeading
          title="Ikhtisar platform"
          description="Data akun diambil langsung dari database saat halaman dimuat."
        />
        <h2 id="admin-metrics-title" className="sr-only">Metrik platform</h2>
        <div className="metrics-grid metrics-grid--admin">
          <MetricCard label="Total pengguna" value={data.totalUsers} icon="users" tone="purple" helper="Semua role" />
          <MetricCard label="Guru" value={data.teachers} icon="teacher" tone="blue" helper="Akun terdaftar" />
          <MetricCard label="Siswa" value={data.students} icon="student" tone="green" helper="Akun terdaftar" />
          <MetricCard label="Orang tua" value={data.parents} icon="family" tone="orange" helper="Akun terdaftar" />
          <MetricCard label="Kelas" icon="class" tone="pink" unavailable />
          <MetricCard label="Kuis" icon="quiz" tone="purple" unavailable />
        </div>
      </section>

      <div className="dashboard-grid dashboard-grid--wide">
        <Card padding="none" className="dashboard-panel">
          <div className="dashboard-panel__header">
            <div>
              <h2>Pengguna terbaru</h2>
              <p>Akun terbaru yang tersimpan di platform.</p>
            </div>
            <Badge tone="info">Data real-time</Badge>
          </div>
          {data.recentUsers.length === 0 ? (
            <div className="dashboard-panel__empty">Belum ada pengguna terdaftar.</div>
          ) : (
            <TableContainer aria-label="Daftar pengguna terbaru">
              <Table>
                <caption className="sr-only">Pengguna terbaru BelajarGratis</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pengguna</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Bergabung</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recentUsers.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell>
                        <span className="user-cell"><strong>{user.displayName}</strong><small>{user.email}</small></span>
                      </TableCell>
                      <TableCell>{roleLabels[user.role]}</TableCell>
                      <TableCell><Badge tone={user.status === "ACTIVE" ? "success" : "danger"} dot>{user.status === "ACTIVE" ? "Aktif" : "Ditangguhkan"}</Badge></TableCell>
                      <TableCell>{formatDate(user.createdAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Card>

        <Card padding="lg" className="system-overview">
          <CardHeader>
            <div><CardTitle>System overview</CardTitle><CardDescription>Kondisi identitas & sesi saat ini.</CardDescription></div>
            <span className="system-overview__pulse system-overview__pulse--neutral" aria-label="Monitoring layanan belum tersedia" />
          </CardHeader>
          <CardContent>
            <div className="system-overview__score"><strong>{Math.round(activeRatio)}%</strong><span>akun aktif</span></div>
            <Progress value={activeRatio} label="Kesehatan akun" tone="success" />
            <dl className="system-overview__list">
              <div><dt>Sesi belum kedaluwarsa</dt><dd>{data.activeSessions}</dd></div>
              <div><dt>Akun aktif</dt><dd>{data.activeUsers}</dd></div>
              <div><dt>Akun ditangguhkan</dt><dd>{data.suspendedUsers}</dd></div>
              <div><dt>Monitoring layanan</dt><dd><Badge tone="neutral">Belum tersedia</Badge></dd></div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card padding="lg">
        <SectionHeading title="Aktivitas terbaru" description="Jejak autentikasi terbaru di seluruh platform." />
        <ActivityList activities={data.recentActivity} />
      </Card>
    </div>
  );
}
