# BelajarGratis

Fondasi teknis modular untuk platform pembelajaran interaktif BelajarGratis. Phase 1 ini belum berisi authentication, dashboard, atau fitur pembelajaran.

## Prasyarat

- Node.js 22+
- npm 11+
- Docker dengan Compose (untuk PostgreSQL lokal)

## Menjalankan secara lokal

```bash
cp .env.example .env
npm install
docker compose up -d postgres
npm run db:generate
npm run dev
```

Aplikasi tersedia di `http://localhost:3000`.

## Quality gates

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

## API foundation

- `GET /api/v1/health` — liveness aplikasi.
- `GET /api/v1/health/database` — readiness koneksi PostgreSQL.

Semua response API memakai envelope yang konsisten, metadata `requestId`, dan error yang dinormalisasi tanpa membocorkan detail internal.

## Struktur

```text
apps/web/                    Next.js App Router
  src/app/                   UI pages dan HTTP route adapters
  src/components/            Komponen aplikasi
  src/features/              Feature modules (kosong pada Phase 1)
  src/services/              Application/use-case services
packages/api/                API handler dan error response
packages/config/             Validasi environment
packages/database/           Prisma, PostgreSQL adapter, DB health
packages/logger/             Structured logger
packages/shared-types/       Kontrak TypeScript lintas package
packages/ui/                 UI primitives
packages/utils/              Utility dan base application error
packages/validation/         Skema dan helper validasi
```

Aturan dependency dan alasan arsitektur dijelaskan di [`docs/01-PROJECT-FOUNDATION.md`](docs/01-PROJECT-FOUNDATION.md).
