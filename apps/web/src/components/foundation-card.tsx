import { StatusBadge } from "@belajargratis/ui";

const foundationItems = [
  "TypeScript strict",
  "API terstruktur",
  "PostgreSQL + Prisma",
  "Validasi terpusat",
  "Structured logging",
  "Unit testing",
] as const;

export function FoundationCard() {
  return (
    <div className="foundation-card">
      <div className="foundation-card__header">
        <h2>Project foundation</h2>
        <StatusBadge tone="positive">Ready</StatusBadge>
      </div>
      <ul className="foundation-grid">
        {foundationItems.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
