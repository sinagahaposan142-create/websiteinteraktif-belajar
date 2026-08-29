# BelajarGratis — Analisis Arsitektur & Roadmap

> Status dokumen: **Fase 1 — Analisis (belum implementasi)**
> Dibuat oleh: Kiro · Tahap: Requirements → **Design (awal)** → Tasks → Implementation → Testing
> Visi: *Fun enough for students, powerful enough for teachers, transparent enough for parents, and controllable enough for administrators.*

Dokumen ini adalah keluaran dari fase inspeksi & perencanaan. **Tidak ada fitur yang diimplementasikan pada tahap ini.** Semua keputusan di sini bersifat rekomendasi yang perlu disepakati sebelum masuk ke fase Tasks/Implementation.

---

## 1–7. Hasil Inspeksi Repository

Repository di-inspeksi pada tahap ini dan ditemukan **kosong total (greenfield)**:

| Aspek | Temuan |
|---|---|
| **Teknologi existing** | Tidak ada. Tidak ada `package.json`, tidak ada framework, tidak ada file sumber. |
| **Struktur folder** | Tidak ada. Hanya direktori `.git`. |
| **Database** | Tidak ada skema, migrasi, atau konfigurasi DB. |
| **Authentication** | Tidak ada sistem auth. |
| **Komponen UI** | Tidak ada. |
| **Git history** | 0 commit, hanya branch `main` lokal tanpa isi. |
| **Masalah arsitektur existing** | Tidak relevan — belum ada kode. Tidak ada hutang teknis warisan. |

**Implikasi:** Kita punya keleluasaan penuh untuk mendesain arsitektur yang bersih. Tidak ada teknologi existing yang perlu dipertahankan atau diganti, sehingga aturan "jangan ganti teknologi existing tanpa alasan kuat" secara praktis tidak mengikat di sini — namun kita tetap memilih stack secara konservatif dan matang.

---

## 8. Rekomendasi Arsitektur

### 8.1. Prinsip Desain

- **Modular monolith dulu, microservices belakangan.** Untuk platform sebesar ini, membangun microservices dari awal adalah *over-engineering* dan sumber risiko. Mulai dari modular monolith dengan batas modul yang tegas (module boundaries), lalu ekstrak service saat benar-benar dibutuhkan (contoh: real-time game engine).
- **Domain-driven module boundaries.** Setiap domain besar (auth, classroom, quiz, gamification, analytics) menjadi modul terisolasi dengan kontrak yang jelas.
- **Real-time diperlakukan sebagai concern terpisah.** Live quiz / real-time game (ala Kahoot/Gimkit) butuh WebSocket persisten dan tidak cocok dijalankan di atas serverless request/response biasa.
- **Security & RBAC sebagai lapisan lintas-modul (cross-cutting).**

### 8.2. Rekomendasi Stack (untuk disepakati — lihat bagian 12)

| Layer | Rekomendasi | Alasan |
|---|---|---|
| **Bahasa** | TypeScript (end-to-end) | Type-safety lintas frontend/backend, satu bahasa untuk seluruh tim, ekosistem matang. Node 22 tersedia di environment. |
| **Frontend** | Next.js (App Router) + React | SSR/SSG untuk SEO & accessibility, responsive, ekosistem besar, cocok untuk dashboard multi-role. |
| **Styling/UI** | Tailwind CSS + komponen headless (mis. Radix UI) | Cepat, konsisten, accessible by default, mudah di-maintain. Bangun design system sendiri (jangan menyalin brand mana pun). |
| **Backend API** | Next.js Route Handlers untuk CRUD + service layer terpisah | Kurangi boilerplate untuk operasi standar. Logika domain tetap di service layer agar testable & portable. |
| **Real-time service** | Node.js + Socket.IO **terpisah** dari app utama | Live quiz, leaderboard real-time, presence. WebSocket persisten butuh proses long-running. |
| **Database utama** | PostgreSQL | Relasional kuat untuk RBAC, relasi parent-student-class, integritas data, analytics query. |
| **ORM** | Prisma | Type-safe, migrasi terkelola, DX bagus dengan TypeScript. |
| **Cache / Real-time state** | Redis | Sorted sets sempurna untuk **leaderboard/XP**, session store, pub/sub untuk scale-out Socket.IO, rate limiting. |
| **Auth** | Auth.js (NextAuth) atau Lucia + lapisan RBAC custom | Session/OAuth matang; RBAC 4-role + relasi parent-anak dibangun sebagai lapisan otorisasi sendiri. |
| **Validation** | Zod | Skema validasi shared antara client & server (single source of truth). |
| **Background jobs** | BullMQ (di atas Redis) | AI question generation, pengiriman notifikasi, agregasi analytics, laporan. |
| **AI layer** | Abstraksi provider (adapter pattern) | Jangan kunci ke satu vendor LLM. Definisikan interface `QuestionGenerator`. |
| **Monorepo** | pnpm workspaces + Turborepo | Berbagi tipe/skema antara `web`, `realtime`, dan `packages/*`. |
| **Testing** | Vitest (unit), Playwright (e2e), Testing Library | Cepat, modern, terintegrasi baik dengan TS. |

### 8.3. Struktur Folder yang Diusulkan (target, bukan sekarang)

```
belajargratis/
├── apps/
│   ├── web/              # Next.js (frontend + API route handlers)
│   └── realtime/         # Socket.IO server untuk live quiz/game
├── packages/
│   ├── db/               # Prisma schema, migrasi, client
│   ├── auth/             # Logika auth + RBAC + policy
│   ├── core/             # Domain services (quiz, gamification, dll.)
│   ├── ui/               # Design system (komponen React)
│   ├── validation/       # Skema Zod bersama
│   └── config/           # ESLint, TS config, env schema
├── docs/                 # Dokumen arsitektur, ADR, roadmap
└── ...
```

### 8.4. Model RBAC (ringkas)

- Role: `ADMIN`, `TEACHER`, `STUDENT`, `PARENT`.
- Otorisasi berbasis **policy + resource ownership**, bukan sekadar cek role. Contoh: seorang `PARENT` hanya boleh melihat data anak yang tertaut dengannya; `TEACHER` hanya kelas yang ia ampu.
- Tabel relasi kunci: `User`, `Role`, `School`, `Class`, `ClassMembership`, `ParentStudentLink`, `AuditLog`, `FeatureFlag`.

---

## 9. Roadmap Pembangunan (Bertahap)

Setiap milestone harus menghasilkan sistem yang **dapat dijalankan** dan sebuah fitur dianggap selesai hanya jika UI + backend + database + validation + authorization + error handling + responsive + testing relevan sudah berfungsi.

### Milestone 0 — Fondasi (Foundation)
- Setup monorepo, TypeScript, linting, CI dasar.
- Skema DB inti (User, Role, School, Class) + Prisma migrasi.
- Health check, env schema, error handling baseline.
- **Deliverable:** aplikasi kosong yang bisa di-boot + DB terkoneksi.

### Milestone 1 — Authentication & RBAC
- Registrasi/login, session, reset password.
- 4 role + lapisan otorisasi berbasis policy.
- Audit log dasar.
- **Deliverable:** user bisa login dengan role berbeda dan melihat dashboard sesuai role.

### Milestone 2 — School / Class / User Management
- CRUD sekolah, kelas, keanggotaan.
- Manajemen teacher, student, parent + relasi parent-anak.
- **Deliverable:** admin & teacher dapat mengelola kelas dan anggota.

### Milestone 3 — Lesson & Question Bank & Quiz Builder
- Sistem lesson, resource library.
- Question bank + quiz builder (tanpa real-time dulu).
- Assignment (asinkron).
- **Deliverable:** teacher membuat kuis & tugas; student mengerjakan secara asinkron.

### Milestone 4 — Real-time / Live Quiz & Game
- Socket.IO service, room, presence.
- Live quiz, real-time scoring, leaderboard (Redis).
- **Deliverable:** teacher menjalankan live quiz, student ikut real-time.

### Milestone 5 — Gamification
- XP, Level, Badge, Achievement, Rewards.
- Leaderboard persisten.
- **Deliverable:** student mendapat XP/badge dari aktivitas.

### Milestone 6 — Engagement & Komunikasi
- Attendance, Discussion, Calendar, Notifications.

### Milestone 7 — Analytics, Reports & Parent Transparency
- Dashboard analytics untuk teacher/admin.
- Laporan & progress untuk parent.

### Milestone 8 — AI & Personalisasi
- AI question generation, personalized learning, recommendation engine.

### Milestone 9 — Admin CMS & Governance
- Admin CMS, feature flags, audit log lengkap, hardening.

> Urutan milestone dapat disesuaikan; auth + RBAC + data model **wajib** lebih dulu karena semua fitur bergantung padanya.

---

## 10. Daftar Dependencies yang Diperlukan (indikatif)

> Versi final ditentukan saat setup. Environment: Node 22, PostgreSQL, Redis.

**Runtime inti**
- `next`, `react`, `react-dom`, `typescript`
- `@prisma/client`, `prisma` (dev)
- `zod`
- `next-auth` (Auth.js) **atau** `lucia` + adapter
- `tailwindcss`, `@radix-ui/*` (atau shadcn/ui sebagai basis komponen)

**Real-time & jobs**
- `socket.io`, `socket.io-client`, `@socket.io/redis-adapter`
- `ioredis`
- `bullmq`

**Tooling & kualitas**
- `eslint`, `prettier`, `@typescript-eslint/*`
- `vitest`, `@testing-library/react`, `playwright`
- `turbo`, `pnpm` (package manager)

**Infra pendukung (deploy/runtime)**
- PostgreSQL 15+
- Redis 7+
- (Opsional) Docker Compose untuk dev lokal

**AI (di-abstraksi)**
- SDK provider LLM apa pun di belakang interface internal — **jangan** kunci vendor.

---

## 11. Daftar Risiko Teknis

| # | Risiko | Dampak | Mitigasi |
|---|---|---|---|
| R1 | **Real-time skala besar** (ribuan siswa serentak di live quiz) | Tinggi | Service Socket.IO terpisah + Redis adapter; uji beban lebih awal; batasi ukuran room. |
| R2 | **Kompleksitas RBAC** (parent-anak, teacher-kelas, multi-sekolah) | Tinggi | Otorisasi berbasis policy + ownership, bukan cek role sederhana; test otorisasi menyeluruh. |
| R3 | **Scope creep** — 30+ fitur besar | Tinggi | Disiplin milestone; jangan bangun paralel; definisi "selesai" ketat. |
| R4 | **Integritas & privasi data anak (minor)** | Tinggi | Kepatuhan privasi anak, data minimization, enkripsi, akses parent yang ketat, audit log. |
| R5 | **Konsistensi skor real-time vs persisten** | Sedang | Sumber kebenaran tunggal; rekonsiliasi async dari Redis ke Postgres. |
| R6 | **Biaya & keandalan AI generation** | Sedang | Abstraksi provider, caching, antrean job, fallback manual. |
| R7 | **Cheating pada live game** | Sedang | Validasi jawaban di server, timestamp server-side, rate limiting. |
| R8 | **Accessibility & responsive lintas device** (sekolah, HP murah) | Sedang | Komponen accessible-by-default, uji di perangkat low-end, progressive enhancement. |
| R9 | **Network mode sandbox `INTEGRATIONS_ONLY`** | Rendah–Sedang | Instalasi paket eksternal terbatas di sandbox; perlu verifikasi ketersediaan mirror/registry sebelum setup. |
| R10 | **Migrasi skema seiring fitur bertambah** | Sedang | Migrasi Prisma versioned; hindari breaking change tanpa rencana. |

---

## 12. Keputusan Arsitektur yang Perlu Disepakati (Open Decisions)

Sebelum masuk fase Tasks/Implementation, mohon konfirmasi keputusan berikut:

1. **Bahasa & stack utama:** Setuju TypeScript end-to-end + Next.js + PostgreSQL + Prisma? Atau ada preferensi lain (mis. backend Nest.js/Go/Python, DB lain)?
2. **Arsitektur awal:** Modular monolith dulu (rekomendasi) vs microservices dari awal?
3. **Monorepo vs multi-repo:** Setuju monorepo (pnpm + Turborepo)?
4. **Strategi auth:** Auth.js (NextAuth) vs Lucia vs auth provider pihak ketiga (mis. layanan identity eksternal)?
5. **Real-time:** Socket.IO service terpisah (rekomendasi) vs solusi lain / managed service?
6. **Design system:** Bangun sendiri di atas Tailwind + Radix/shadcn — setuju? Ada panduan brand/warna untuk "BelajarGratis"?
7. **AI provider:** Vendor LLM mana yang ditargetkan (untuk merancang abstraksi), dan apakah AI adalah prioritas awal atau belakangan?
8. **Target deployment:** Di mana akan di-deploy (VPS, cloud, container/K8s, serverless)? Ini memengaruhi desain real-time & jobs.
9. **Kepatuhan privasi:** Yurisdiksi & regulasi privasi data anak yang harus dipatuhi?
10. **Prioritas milestone:** Apakah urutan roadmap di atas sesuai, atau ada fitur yang ingin didahulukan?

---

## Langkah Berikutnya

Sesuai instruksi, **saya berhenti di sini** — analisis dan roadmap selesai, tanpa implementasi besar. Setelah keputusan di bagian 12 disepakati, langkah berikutnya adalah menyusun **dokumen Requirements & Design terperinci** untuk **Milestone 0 (Fondasi)**, lalu memecahnya menjadi Tasks.
