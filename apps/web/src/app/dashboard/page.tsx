import { AdminDashboard } from "@/features/dashboard/admin/admin-dashboard";
import { ParentDashboard } from "@/features/dashboard/parent/parent-dashboard";
import { StudentDashboard } from "@/features/dashboard/student/student-dashboard";
import { TeacherDashboard } from "@/features/dashboard/teacher/teacher-dashboard";
import { requireCurrentSession } from "@/server/auth/current-session";
import { getDashboardData } from "@/server/dashboard/dashboard.service";

export default async function DashboardPage() {
  const session = await requireCurrentSession();
  const data = await getDashboardData(session);

  switch (data.kind) {
    case "admin":
      return <AdminDashboard data={data} />;
    case "teacher":
      return <TeacherDashboard data={data} />;
    case "student":
      return <StudentDashboard data={data} />;
    case "parent":
      return <ParentDashboard data={data} />;
  }
}
