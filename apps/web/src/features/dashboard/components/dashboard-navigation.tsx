import type { Role } from "@belajargratis/shared-types";
import { Badge } from "@belajargratis/ui";

import { AppIcon, type AppIconName } from "./app-icon";

interface NavItem {
  readonly icon: AppIconName;
  readonly label: string;
}

const roleNavigation: Record<Role, readonly NavItem[]> = {
  ADMIN: [
    { icon: "users", label: "Pengguna" },
    { icon: "class", label: "Kelas" },
    { icon: "quiz", label: "Kuis" },
    { icon: "chart", label: "Laporan" },
    { icon: "gear", label: "Pengaturan" },
  ],
  TEACHER: [
    { icon: "class", label: "Kelas Saya" },
    { icon: "student", label: "Siswa" },
    { icon: "quiz", label: "Kuis & Tugas" },
    { icon: "calendar", label: "Jadwal" },
  ],
  STUDENT: [
    { icon: "book", label: "Belajar" },
    { icon: "quiz", label: "Tugas & Kuis" },
    { icon: "award", label: "Pencapaian" },
    { icon: "chart", label: "Progres" },
  ],
  PARENT: [
    { icon: "family", label: "Anak Saya" },
    { icon: "chart", label: "Progres" },
    { icon: "calendar", label: "Kehadiran" },
    { icon: "quiz", label: "Tugas" },
  ],
};

export function DashboardNavigation({ role }: { readonly role: Role }) {
  return (
    <nav className="dashboard-nav" aria-label="Navigasi utama">
      <a className="dashboard-nav__item dashboard-nav__item--active" href="/dashboard" aria-current="page">
        <AppIcon name="dashboard" />
        <span>Ringkasan</span>
      </a>
      <p className="dashboard-nav__label">Ruang kerja</p>
      {roleNavigation[role].map((item) => (
        <span className="dashboard-nav__item dashboard-nav__item--disabled" key={item.label}>
          <AppIcon name={item.icon} />
          <span>{item.label}</span>
          <Badge>Segera</Badge>
        </span>
      ))}
    </nav>
  );
}
