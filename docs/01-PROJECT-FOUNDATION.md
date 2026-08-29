# Phase 1 — Project Foundation

## Scope

Phase ini hanya membangun fondasi: struktur modular, environment, database/ORM, validation, API, error handling, logging, shared code, serta test/build tooling. Authentication, dashboard, real-time, dan seluruh domain pembelajaran sengaja tidak diimplementasikan.

## Arsitektur

Aplikasi dimulai sebagai **modular monolith** dalam npm workspaces. Boundary package dibuat sejak awal agar concern lintas fitur tidak melekat pada Next.js dan dapat digunakan oleh service lain di masa depan.

### Dependency direction

```text
apps/web (routes, pages, app services)
  ├─ packages/api
  ├─ packages/database
  ├─ packages/ui
  ├─ packages/shared-types
  └─ packages/utils

packages/api
  ├─ packages/logger
  ├─ packages/shared-types
  └─ packages/utils

packages/database
  ├─ packages/config
  └─ packages/shared-types

packages/logger ── packages/config
packages/validation ── packages/shared-types + packages/utils
packages/utils ── packages/shared-types
```

Prinsip utama:

1. Route handler hanya mengadaptasi HTTP dan mendelegasikan pekerjaan ke service.
2. Database hanya diakses melalui `@belajargratis/database`.
3. Environment dibaca dan divalidasi melalui `@belajargratis/config`; tidak ada akses env tersebar.
4. Semua API memakai response envelope, request ID tervalidasi, status HTTP, dan error normalization yang sama.
5. Error 5xx tidak mengekspos message atau detail internal.
6. Logger menggunakan JSON terstruktur, serializer error standar, dan redaksi field sensitif.
7. Domain model ditunda sampai requirements domain disetujui; schema Prisma pada phase ini hanya menetapkan provider PostgreSQL dan generator.

## Environment

`.env.example` adalah kontrak konfigurasi development. `DATABASE_URL` wajib pada runtime, harus dapat diparse, memakai protokol PostgreSQL, serta memiliki host dan nama database. URL aplikasi dibatasi ke HTTP(S). Timeout koneksi dan readiness memiliki batas eksplisit.

Prisma CLI hanya memakai URL placeholder yang tidak dapat diakses ketika perintahnya tepat `generate`, karena code generation tidak membuka koneksi. Perintah `validate`, `migrate`, dan `deploy` bersifat fail-closed dan menolak berjalan tanpa `DATABASE_URL` eksplisit.

## Database lifecycle

- `npm run db:generate` menghasilkan typed Prisma Client tanpa membuka koneksi.
- `npm run db:migrate` membuat/menerapkan migrasi development setelah model disetujui.
- `npm run db:deploy` menerapkan migrasi yang sudah ditinjau di environment deployment.
- `npm run db:validate` memvalidasi schema dan konfigurasi Prisma.
- Prisma client dibuat secara lazy agar build tidak membutuhkan koneksi database.
- Driver dan endpoint readiness memakai timeout terbatas agar probe tidak menggantung.

`npm run typecheck` otomatis menjalankan code generation lebih dahulu sehingga bekerja pada clean checkout.

## API contract

Success:

```json
{
  "success": true,
  "data": {},
  "meta": { "requestId": "...", "timestamp": "..." }
}
```

Failure:

```json
{
  "success": false,
  "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [] },
  "meta": { "requestId": "...", "timestamp": "..." }
}
```

## Testing baseline

Vitest menjalankan unit test untuk environment validation, validation helper, API wrapper dan request ID, error normalization, logger serialization/redaction, database readiness timeout, health service failure mapping, dan shared utilities. Integration test dengan PostgreSQL nyata ditunda sampai lifecycle database test terisolasi tersedia; endpoint readiness tetap menyediakan pemeriksaan koneksi runtime.
