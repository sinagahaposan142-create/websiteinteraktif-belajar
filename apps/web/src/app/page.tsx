import { FoundationCard } from "@/components/foundation-card";

export default function HomePage() {
  return (
    <main className="page-shell">
      <section className="hero" aria-labelledby="foundation-title">
        <p className="eyebrow">BelajarGratis</p>
        <h1 id="foundation-title">Fondasi teknis siap dikembangkan.</h1>
        <p className="hero__description">
          Tahap ini hanya menyiapkan arsitektur modular, API, database, validasi,
          logging, dan quality gates. Belum ada fitur pembelajaran atau dashboard.
        </p>
        <FoundationCard />
      </section>
    </main>
  );
}
