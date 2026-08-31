"use client";

import type { AuthenticatedUser } from "@belajargratis/shared-types";
import {
  Avatar,
  Button,
  Drawer,
  Dropdown,
  DropdownItem,
  Tooltip,
  useToast,
} from "@belajargratis/ui";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { AppIcon } from "./app-icon";
import { BrandMark } from "./brand-mark";
import { DashboardNavigation } from "./dashboard-navigation";

const roleLabel = {
  ADMIN: "Administrator",
  TEACHER: "Guru",
  STUDENT: "Siswa",
  PARENT: "Orang Tua",
} as const;

const roleClass = {
  ADMIN: "admin",
  TEACHER: "teacher",
  STUDENT: "student",
  PARENT: "parent",
} as const;

interface DashboardShellProps {
  readonly children: ReactNode;
  readonly user: AuthenticatedUser;
}

export function DashboardShell({ children, user }: DashboardShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  async function logout() {
    setLoggingOut(true);
    try {
      const response = await fetch("/api/v1/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Logout failed");
      router.push("/");
      router.refresh();
    } catch {
      setLoggingOut(false);
      toast({
        title: "Belum berhasil keluar",
        description: "Periksa koneksi Anda, lalu coba lagi.",
        tone: "danger",
      });
    }
  }

  return (
    <div className={`dashboard-shell dashboard-shell--${roleClass[user.role]}`}>
      <a className="skip-link" href="#dashboard-main">Lewati ke konten utama</a>
      <aside className="dashboard-sidebar">
        <a className="dashboard-sidebar__brand" href="/dashboard" aria-label="Beranda BelajarGratis">
          <BrandMark />
        </a>
        <DashboardNavigation role={user.role} />
        <div className="dashboard-sidebar__help">
          <span><AppIcon name="award" /></span>
          <strong>Terus berkembang</strong>
          <p>Fitur pembelajaran berikutnya sedang kami siapkan.</p>
        </div>
      </aside>

      <div className="dashboard-workspace">
        <header className="dashboard-topbar">
          <Button
            className="dashboard-topbar__menu"
            variant="ghost"
            size="sm"
            aria-label="Buka menu"
            onClick={() => setMobileNavOpen(true)}
            icon={<AppIcon name="menu" />}
          >
            Menu
          </Button>
          <div className="dashboard-search" role="search">
            <AppIcon name="search" />
            <input type="search" placeholder="Cari di ruang belajar…" aria-label="Cari" disabled />
            <span>Segera</span>
          </div>
          <div className="dashboard-topbar__actions">
            <Tooltip content={`Sesi aktif sebagai ${roleLabel[user.role]}`}>
              <span className="dashboard-status-dot" aria-label="Sesi aktif" />
            </Tooltip>
            <Dropdown
              trigger={
                <span className="dashboard-profile-trigger">
                  <Avatar alt={user.displayName} size="md" />
                  <span>
                    <strong>{user.displayName}</strong>
                    <small>{roleLabel[user.role]}</small>
                  </span>
                  <AppIcon name="chevron" />
                </span>
              }
            >
              <div className="dashboard-profile-menu__identity">
                <strong>{user.displayName}</strong>
                <small>{user.email}</small>
              </div>
              <DropdownItem onClick={logout} disabled={loggingOut}>
                {loggingOut ? "Keluar…" : "Keluar dari akun"}
              </DropdownItem>
            </Dropdown>
          </div>
        </header>
        <main id="dashboard-main" className="dashboard-main" tabIndex={-1}>
          {children}
        </main>
      </div>

      <Drawer open={mobileNavOpen} onOpenChange={setMobileNavOpen} title="Menu utama">
        <div className="dashboard-drawer__brand"><BrandMark /></div>
        <DashboardNavigation role={user.role} />
      </Drawer>
    </div>
  );
}
