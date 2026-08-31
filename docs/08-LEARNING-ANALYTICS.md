# Phase 9 — Learning Analytics

## Scope

Phase ini membangun analytics per-role (TEACHER, STUDENT, PARENT, ADMIN) yang **bersumber dari data database/event nyata** (quiz attempts, quiz answers, submissions, lesson progress, XP ledger). Tidak ada dummy data: setiap angka dihitung dari baris database melalui query yang efisien dan berindeks. Otorisasi ketat memastikan **data student tidak pernah terekspos ke user tanpa permission**.

## Arsitektur

Mengikuti pola engine-murni + adapter yang konsisten dengan phase sebelumnya:

```
packages/analytics                 (PURE — no Prisma/Next/IO)
  └─ metrics.ts   average/percentage/accuracy, response time, question &
                  topic accuracy, difficult questions, topic mastery,
                  strengths/weaknesses, improvement, students-needing-
                  attention, dailyTrend (bucketing)

apps/web/src/server/analytics      (adapter + persistence + AUTHZ)
  ├─ analytics.repository.ts  query DB berindeks, narrow select, scoped
  └─ analytics.service.ts     otorisasi per-role + shaping DTO (pakai engine)

packages/ui/src/charts.tsx         BarChart + LineChart (SVG, tanpa deps)
```

Math agregasi murni (deterministik, unit-tested tanpa DB). Repository hanya mengambil baris yang dibutuhkan; service memutuskan otorisasi dan membentuk DTO. Chart bersifat presentational dan menerima data nyata dari endpoint — punya empty-state eksplisit sehingga **tidak pernah** merender angka palsu.

## Metrik per role

### Teacher (per kelas yang dimiliki)

average score, completion rate, student engagement, quiz performance (trend harian), question accuracy, difficult questions, difficult topics, most improved students, students needing attention. Semua dibatasi ke kelas milik guru tersebut (admin boleh melihat kelas mana pun).

### Student (dirinya sendiri)

score history (trend harian), accuracy, response time (dari `submittedAt - startedAt`), topic mastery, strengths, weaknesses, learning activity + XP progress (kumulatif dari XP ledger).

### Parent (anak tertaut)

child progress, subject performance, assignment completion, quiz performance, attendance, learning trend. **Batasan jujur:** belum ada model `ParentStudentLink`, jadi endpoint mengembalikan `noLinkedChildren: true` dan **tidak** menampilkan data student mana pun — bukan data palsu. **Attendance** juga belum punya model, sehingga ditandai `attendanceAvailable: false`.

### Admin (agregat platform, tanpa PII)

active users (sesi aktif), quizzes (published), classes, engagement (aktivitas per hari), platform activity, performance trends (rata-rata skor per hari). Semua agregat; tidak ada data per-student.

## Otorisasi (kunci: jangan bocorkan data student)

RBAC menambah permission: `analytics:read:admin`, `analytics:read:class`, `analytics:read:child`, `analytics:read:self`. Distribusi: ADMIN (semua), TEACHER (class + self), STUDENT (self), PARENT (child + self). `requirePermission` hanya gerbang kasar; aturan halus ditegakkan di **service**:

- **Teacher** hanya kelas yang `teacherId`-nya = dirinya (ADMIN boleh semua).
- **Student** hanya `studentId` = dirinya; melihat student lain → `FORBIDDEN`.
- **Teacher melihat student tertentu** hanya bila student itu anggota `ACTIVE` salah satu kelasnya.
- **Parent** hanya anak tertaut (saat ini kosong → `FORBIDDEN` untuk student mana pun).
- **Admin analytics** menolak non-admin.

DTO tidak pernah memuat identitas mentah selain yang diperlukan (nama untuk daftar teacher), tidak pernah membocorkan jawaban benar/PII.

## Query & indexes

Query memakai agregasi berindeks dan narrow select. Index baru (migration `20260905000000_phase9_analytics_indexes`, index-only):

- `quiz_attempts (quizId, status)`, `(studentId, status)`, `(submittedAt)` — filter attempt graded per kelas/student dan trend berdasar waktu submit.
- `submissions (submittedAt)` — trend penyelesaian assignment.
- `lesson_progress (studentId, completed)` — completion rate per student.

Dibuat tanpa live DB via schema-to-schema diff (resep di docs/04). `npm run db:generate` terverifikasi.

## Charts

`BarChart` dan `LineChart` di `@belajargratis/ui`: SVG murni tanpa dependency, dengan empty-state. Bar untuk question accuracy / difficult items; line/area untuk score history, XP progress, performance & activity trends. Reduced-motion dihormati.

## Testing

- **Engine murni** (`packages/analytics`): 14 tes — percentage/score, average hanya attempt scorable, response time (≥0, null saat belum submit), accuracy (hanya scored), question difficulty (urutan + min-attempts floor), topic mastery/strengths/weaknesses, improvement (early vs late), students-needing-attention (worst-first), dailyTrend (bucket UTC + urutan).
- **Service** (`apps/web/src/server/analytics`): 12 tes berfokus **otorisasi** — teacher non-owner ditolak, class hilang → 404, metrik nyata untuk kelas milik, admin boleh kelas mana pun; student tidak boleh lihat student lain, boleh lihat diri; teacher hanya student di kelasnya; parent non-linked ditolak; parent honest empty state; admin-only aggregate.

Total suite: 34 → 36 file, 314 → **340** tes (+26), tanpa regresi.

## Catatan UI

Endpoint dan chart primitives sudah tersedia; menghubungkan panel analytics ke halaman dashboard adalah langkah phase berikutnya (dashboard Phase 4 tetap menampilkan state sampai di-wire). Batasan attendance dan parent-child link akan hilang saat model terkait dibangun.
