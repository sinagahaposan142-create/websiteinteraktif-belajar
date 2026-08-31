import { Badge } from "@belajargratis/ui";

const foundationItems = [
  "Design system reusable",
  "Session auth + RBAC",
  "Dashboard 4 role",
  "Data PostgreSQL real",
  "Responsive & accessible",
  "Quality gates aktif",
] as const;

export function FoundationCard() {
  return (
    <div className="foundation-card">
      <div className="foundation-card__header">
        <h2>Platform foundation</h2>
        <Badge tone="success" dot>Ready</Badge>
      </div>
      <ul className="foundation-grid">
        {foundationItems.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}
