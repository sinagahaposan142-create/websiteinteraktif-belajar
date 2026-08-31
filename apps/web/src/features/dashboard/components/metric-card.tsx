import { Badge, Card } from "@belajargratis/ui";

import { AppIcon, type AppIconName } from "./app-icon";

interface MetricCardProps {
  readonly helper?: string;
  readonly icon: AppIconName;
  readonly label: string;
  readonly tone?: "purple" | "blue" | "green" | "orange" | "pink";
  readonly unavailable?: boolean;
  readonly value?: number | string;
}

export function MetricCard({
  helper,
  icon,
  label,
  tone = "purple",
  unavailable = false,
  value,
}: MetricCardProps) {
  return (
    <Card className="metric-card" padding="md">
      <div className={`metric-card__icon metric-card__icon--${tone}`}>
        <AppIcon name={icon} />
      </div>
      <div className="metric-card__body">
        <span className="metric-card__label">{label}</span>
        <strong className="metric-card__value">{unavailable ? "—" : value}</strong>
        {unavailable ? <Badge tone="neutral">Belum tersedia</Badge> : helper ? <small>{helper}</small> : null}
      </div>
    </Card>
  );
}
