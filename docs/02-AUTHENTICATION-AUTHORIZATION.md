# Phase 3 — Authentication & Authorization

## Scope

Phase ini membangun identitas dan otorisasi yang menjadi fondasi seluruh domain berikutnya: registrasi, login, logout, sesi, reset password, RBAC 4-role berbasis policy, serta audit log dasar. Sesuai keputusan yang disetujui, autentikasi memakai **session-based auth**, hashing password memakai **argon2id**, dan otorisasi memakai **RBAC**.

UI dashboard, manajemen sekolah/kelas, dan domain pembelajaran sengaja **tidak** diimplementasikan di phase ini.

## Keputusan yang disetujui

- **Session-based auth** (bukan JWT stateless): token sesi opak disimpan sebagai cookie `httpOnly`; server menyimpan hanya hash-nya. Sesi dapat dicabut kapan saja (mis. saat reset password).
- **argon2id** untuk hashing password (via `@node-rs/argon2`, prebuilt, tanpa kompilasi native).
- **RBAC**: role `ADMIN`, `TEACHER`, `STUDENT`, `PARENT`, dievaluasi lewat permission + resource ownership, bukan pengecekan role mentah di call site.

## Model data

Empat model baru pada `packages/database/prisma/schema.prisma`, dengan migrasi awal di `prisma/migrations/`.

| Model | Peran |
|---|---|
| `User` | Identitas: `email` unik, `passwordHash` (argon2id), `displayName`, `role`, `status` (`ACTIVE`/`SUSPENDED`). |
| `Session` | Sesi aktif. Menyimpan **hanya** `tokenHash` (SHA-256 dari token opak), `expiresAt`, `lastUsedAt`, plus `ipAddress`/`userAgent` untuk audit. |
| `PasswordResetToken` | Token reset sekali-pakai; menyimpan hash token, `expiresAt`, `usedAt`. |
| `AuditLog` | Jejak audit append-only: `action`, `actorId` (nullable, `onDelete: SetNull`), target, konteks, `metadata`. |

Enum `UserRole` dan `UserStatus` didefinisikan di database dan dipetakan ke tipe di `@belajargratis/shared-types`.

## Package `@belajargratis/auth`

Lapisan domain murni (tanpa I/O), sehingga dapat diuji unit dan dipakai ulang oleh service lain di masa depan:

- **`password`** — `hashPassword` / `verifyPassword` (argon2id, parameter selaras panduan OWASP: memory 19 MiB, 2 iterasi, 1 lane). `verifyPassword` mengembalikan `false` untuk hash rusak alih-alih melempar.
- **`tokens`** — `generateToken` (32 byte acak, base64url), `hashToken` (SHA-256), `tokenHashesMatch` (perbandingan waktu-konstan). Token mentah tidak pernah disimpan.
- **`session`** — matematika kedaluwarsa & refresh sliding-window.
- **`rbac`** — `ROLE_PERMISSIONS` sebagai satu-satunya sumber kebenaran, `can` (predikat murni: status aktif + kapabilitas role + ownership untuk permission `:self`), dan `authorize` (melempar `AppError` 403 yang aman).
- **`cookie`** — atribut cookie sesi yang di-hardening (`httpOnly`, `sameSite=lax`, `secure` dari konfigurasi).

## Alur autentikasi (`apps/web/src/server/auth`)

- **Register** (`POST /api/v1/auth/register`) — hanya `TEACHER`/`STUDENT`/`PARENT` boleh mendaftar sendiri; `ADMIN` di-provision di luar jalur ini. Email duplikat → `409 CONFLICT`. Sukses membuat user + sesi (`201`).
- **Login** (`POST /api/v1/auth/login`) — kredensial salah selalu `401` generik. Untuk mencegah user-enumeration, verifikasi tetap dijalankan terhadap hash dummy saat email tidak ditemukan sehingga waktu respons seragam. Akun `SUSPENDED` → `403`.
- **Logout** (`POST /api/v1/auth/logout`) — menghapus sesi & membersihkan cookie (idempoten).
- **Session** (`GET /api/v1/auth/session`) — mengembalikan user + kedaluwarsa sesi; `401` bila anonim. Menerapkan refresh sliding-window untuk sesi aktif.
- **Password reset** (`POST /api/v1/auth/password-reset` dan `.../confirm`) — permintaan reset selalu sukses tanpa membocorkan keberadaan email. Konfirmasi memvalidasi token (belum dipakai & belum kedaluwarsa), me-rehash password, menandai token terpakai, dan **mencabut semua sesi** pemilik. Pengiriman email di luar scope Phase 3; di non-production token dikembalikan sebagai `devToken` untuk pengujian end-to-end.

Semua handler memakai `createApiHandler` dan envelope respons yang sama dari Phase 2. Error 5xx tidak pernah membocorkan detail internal.

## Otorisasi

`session-guard` menyediakan `requireSession` (401 bila anonim) dan `requirePermission(request, { permission, resourceOwnerId? })` yang mendelegasikan ke `authorize`. Call site cukup menyebut permission; pemetaan role→permission terpusat di `ROLE_PERMISSIONS`.

## Environment

Variabel baru (lihat `.env.example`), divalidasi lewat `@belajargratis/config`:

- `SESSION_COOKIE_NAME` (default `bg_session`)
- `SESSION_COOKIE_SECURE` (set `true` di production/HTTPS)
- `SESSION_TTL_HOURS` (default 168 = 7 hari)
- `SESSION_IDLE_REFRESH_HOURS` (default 24)
- `PASSWORD_RESET_TTL_MINUTES` (default 60)

## Postur keamanan

- Password: argon2id; hash bergaram, tidak pernah dicatat (logger meredaksi field `password`/`token`).
- Token sesi & reset: opak dan high-entropy; hanya hash yang disimpan; cookie `httpOnly` + `sameSite=lax` + `secure` (production).
- Anti-enumeration pada login dan permintaan reset (respons & timing seragam).
- Reset password mencabut seluruh sesi; token reset sekali-pakai dan kedaluwarsa.
- Audit log mencatat register/login/logout (termasuk gagal), dan siklus reset.

## Baseline tooling

Versi toolchain yang di-pin pada Phase 2 ternyata saling tidak kompatibel dan tidak lolos gate mana pun sebelum perubahan apa pun (tidak ada CI/lockfile yang memvalidasinya). Untuk memenuhi syarat "lulus typecheck/lint/test/build", phase ini menstabilkan toolchain dengan perubahan minimal & berjustifikasi:

- `typescript` `7.0.2` (native preview, belum didukung `typescript-eslint`) → `5.9.3` (stabil).
- `eslint` `10.9.1` (memecahkan `eslint-plugin-react` yang dibundel `eslint-config-next@16`) → `9.39.5`.
- Menambah dependency runtime `@prisma/client` yang hilang di `packages/database`.
- Perbaikan kecil `type-only import` di `packages/validation`.

Setelah itu keempat gate hijau. Rincian ada di deskripsi PR.

## Testing

Vitest menambah cakupan untuk: hashing argon2id (round-trip, salt, hash rusak), token (keunikan, hash deterministik, perbandingan waktu-konstan), matematika sesi (kedaluwarsa & refresh), RBAC (kapabilitas per-role, ownership `:self`, penolakan akun non-aktif, `authorize`), skema validasi auth (normalisasi email, policy password, penolakan self-register `ADMIN`), atribut cookie, dan service auth (isu enumeration, penerbitan sesi, penolakan sesi kedaluwarsa, siklus reset lengkap) dengan repository di-mock. Total 64 test lulus.

Integration test terhadap PostgreSQL nyata tetap ditunda (konsisten dengan Phase 2) sampai lifecycle DB test terisolasi tersedia; logika domain diuji lewat unit test dengan repository/config di-mock.
