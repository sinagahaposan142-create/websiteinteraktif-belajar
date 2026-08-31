import { Badge, EmptyState } from "@belajargratis/ui";

import type { DashboardActivity } from "../dashboard.types";
import { AppIcon } from "./app-icon";

const actionLabels: Record<string, string> = {
  "auth.login": "Masuk ke akun",
  "auth.login.failed": "Percobaan masuk gagal",
  "auth.login.suspended": "Akun ditolak saat masuk",
  "auth.logout": "Keluar dari akun",
  "auth.password_reset.completed": "Kata sandi diperbarui",
  "auth.password_reset.requested": "Reset kata sandi diminta",
  "auth.register": "Akun baru dibuat",
};

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function ActivityList({ activities }: { readonly activities: readonly DashboardActivity[] }) {
  if (activities.length === 0) {
    return (
      <EmptyState
        title="Belum ada aktivitas"
        description="Aktivitas akun akan tampil di sini setelah Anda menggunakan platform."
        icon={<AppIcon name="activity" />}
      />
    );
  }

  return (
    <ol className="activity-list">
      {activities.map((activity) => (
        <li key={activity.id}>
          <span className="activity-list__icon"><AppIcon name="activity" /></span>
          <div>
            <strong>{actionLabels[activity.action] ?? activity.action}</strong>
            <time dateTime={activity.occurredAt}>{formatDate(activity.occurredAt)}</time>
          </div>
          <Badge tone={activity.action.includes("failed") ? "danger" : "success"}>
            {activity.action.includes("failed") ? "Ditolak" : "Tercatat"}
          </Badge>
        </li>
      ))}
    </ol>
  );
}
