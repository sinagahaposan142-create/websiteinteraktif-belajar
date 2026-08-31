import { FoundationCard } from "@/components/foundation-card";

export default function HomePage() {
  return (
    <main className="page-shell">
      <section className="hero" aria-labelledby="foundation-title">
        <p className="eyebrow">BelajarGratis · Phase 4</p>
        <h1 id="foundation-title">Ruang belajar untuk setiap peran.</h1>
        <p className="hero__description">
          Design system modern dan dashboard responsif kini tersedia untuk admin, guru, siswa,
          dan orang tua—dengan data yang jujur dari database.
        </p>
        <div
          style={{ display: "flex", gap: "0.75rem", marginBottom: "2rem", flexWrap: "wrap" }}
        >
          <a className="ui-button ui-button--primary ui-button--lg" href="/login">
            Masuk ke dashboard
          </a>
          <a className="ui-button ui-button--secondary ui-button--lg" href="/api/v1/health">
            Status sistem
          </a>
        </div>
        <FoundationCard />
      </section>
    </main>
  );
}
