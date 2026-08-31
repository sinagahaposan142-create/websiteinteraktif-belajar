# Phase 5 — Core Learning System

## Scope

Phase ini membangun backend inti pembelajaran: **Class + Membership**, **Subject/Topic/Category taxonomy**, **Lesson** (dengan section dan resource), progress siswa, serta **Assignment + Submission**. Semua implementasi bersifat backend murni: Prisma model, migration, repository, service, dan API route `v1`, plus test Vitest.

Phase ini **tidak** membangun quiz engine, AI, atau gamification. Batasan tersebut dijelaskan eksplisit di bagian [Boundary: quiz, AI, gamification](#boundary-quiz-ai-gamification). Wiring UI untuk domain-domain ini adalah langkah phase berikutnya; dashboard Phase 4 tetap menampilkan state "belum tersedia" sampai UI dihubungkan.

## Data model

Semua model memakai konvensi Phase 3: ID `String @default(uuid())`, tabel `@@map("snake_case_plural")`, `createdAt`/`updatedAt`, index eksplisit pada FK dan kolom query umum, `onDelete: Cascade` untuk anak yang dimiliki dan `onDelete: SetNull` untuk referensi opsional.

### Enum

- `ClassStatus { ACTIVE, ARCHIVED }`
- `ClassMembershipStatus { ACTIVE, REMOVED, LEFT }` — `REMOVED` = dikeluarkan guru, `LEFT` = keluar sendiri.
- `LessonSectionType { TEXT, IMAGE, VIDEO, AUDIO, PDF, QUIZ, RESOURCE }`
- `ResourceType { IMAGE, VIDEO, AUDIO, PDF, LINK, QUIZ }`
- `AssignmentStatus { DRAFT, SCHEDULED, PUBLISHED }`
- `SubmissionStatus { SUBMITTED, GRADED, RETURNED }` — hanya `SUBMITTED` yang dipakai Phase 5; sisanya menyisakan ruang untuk grading di phase mendatang.

Nilai enum diekspor sebagai **value** dan tipe model diekspor sebagai **type** dari barrel `@belajargratis/database`. Konsumen tidak pernah melakukan deep-import ke direktori Prisma yang di-generate (dilarang oleh `isolatedModules`).

### Model dan relasi

| Model             | Field ownership / kunci                                                                  | Relasi                                                               |
| ----------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `Class`           | `teacherId` (pemilik), `joinCode` unik, `status`, `allowSelfLeave`                       | `teacher` (User), `memberships`, `lessons`, `assignments`            |
| `ClassMembership` | `classId` + `studentId` (`@@unique`), `status`, `joinedAt`                               | `class`, `student` (User)                                            |
| `Subject`         | `name` unik global                                                                       | `topics`                                                             |
| `Topic`           | `subjectId`, `@@unique([subjectId, name])`                                               | `subject`, `categories`                                              |
| `Category`        | `topicId`, `@@unique([topicId, name])`                                                   | `topic`, `lessons`                                                   |
| `Lesson`          | `classId` (kelas pemilik), `teacherId` (author), `categoryId?`                           | `class`, `teacher`, `category?`, `sections`, `resources`, `progress` |
| `LessonSection`   | `lessonId`, `type`, `position`                                                           | `lesson`, `resources`                                                |
| `Resource`        | `sectionId?` **atau** `lessonId?`, `type`, `url?`                                        | `section?`, `lesson?`                                                |
| `LessonProgress`  | `lessonId` + `studentId` (`@@unique`), `completed`, `completedAt?`, `lastViewedAt`       | `lesson`, `student` (User)                                           |
| `Assignment`      | `classId`, `teacherId` (pemilik), `status`, `scheduledAt?`, `dueAt?`                     | `class`, `teacher`, `submissions`                                    |
| `Submission`      | `assignmentId` + `studentId` (`@@unique`), `status`, `content?`, `grade?`, `submittedAt` | `assignment`, `student` (User)                                       |

`User` memperoleh relasi inverse: `taughtClasses`, `classMemberships`, `authoredLessons`, `lessonProgress`, `authoredAssignments`, `submissions`.

## API surface

Semua endpoint berada di bawah `/api/v1`, memakai `createApiHandler` (envelope `{ success, data, meta }`), `export const dynamic = "force-dynamic"`, dan `requirePermission` sebagai gerbang kasar. Otorisasi halus (ownership/membership) ditegakkan di **service layer**, bukan RBAC saja.

### CLASS

| Method | Path                           | Siapa yang boleh                                            |
| ------ | ------------------------------ | ----------------------------------------------------------- |
| POST   | `/classes`                     | Teacher/Admin (`class:manage:own`) — create class           |
| GET    | `/classes`                     | Teacher/Admin — list kelas miliknya                         |
| PATCH  | `/classes/[id]`                | Teacher pemilik — edit nama/deskripsi/allowSelfLeave        |
| POST   | `/classes/[id]/archive`        | Teacher pemilik — set `ARCHIVED`                            |
| POST   | `/classes/[id]/join-code`      | Teacher pemilik — regenerate join code                      |
| GET    | `/classes/[id]/qr`             | Teacher pemilik — QR join (SVG) berisi join URL             |
| GET    | `/classes/[id]/members`        | Teacher pemilik atau member aktif — lihat anggota           |
| POST   | `/classes/[id]/members`        | Teacher pemilik — tambah siswa by email                     |
| POST   | `/classes/[id]/members/remove` | Teacher pemilik — keluarkan siswa (`REMOVED`)               |
| POST   | `/classes/join`                | Student (`enrollment:join`) — join by code                  |
| POST   | `/classes/[id]/leave`          | Student member — keluar bila `allowSelfLeave` true (`LEFT`) |

### SUBJECT (taxonomy)

| Method | Path                   | Siapa yang boleh                                      |
| ------ | ---------------------- | ----------------------------------------------------- |
| POST   | `/subjects`            | Teacher/Admin (`subject:manage:any`) — create subject |
| GET    | `/subjects`            | Semua user terautentikasi (`subject:read:any`)        |
| POST   | `/topics`              | Teacher/Admin — create topic (`subjectId` di body)    |
| GET    | `/topics?subjectId=`   | Semua user terautentikasi                             |
| POST   | `/categories`          | Teacher/Admin — create category (`topicId` di body)   |
| GET    | `/categories?topicId=` | Semua user terautentikasi                             |

Nama duplikat dalam scope (subject global, topic per subject, category per topic) ditolak dengan `CONFLICT`.

### LESSON

| Method | Path                      | Siapa yang boleh                                                               |
| ------ | ------------------------- | ------------------------------------------------------------------------------ |
| POST   | `/lessons`                | Teacher pemilik kelas (`lesson:manage:own`) — create dengan sections/resources |
| GET    | `/lessons?classId=`       | Teacher pemilik atau member aktif (`lesson:read:member`)                       |
| GET    | `/lessons/[id]`           | Teacher pemilik atau member aktif                                              |
| POST   | `/lessons/[id]/sections`  | Teacher pemilik — tambah section                                               |
| POST   | `/lessons/[id]/resources` | Teacher pemilik — tambah resource                                              |
| POST   | `/lessons/[id]/progress`  | Student member (`lesson:progress:self`) — tandai progress/completion           |

Saat student membuka lesson, `LessonProgress.lastViewedAt` disentuh dan `viewerProgress` dikembalikan. `recordProgress` menyetel `completedAt = now` pada saat lesson **pertama** ditandai `completed = true`. Completion bersifat _sticky_: menandai kembali `completed = false` membalik flag tetapi **mempertahankan** `completedAt` asli (timestamp pencapaian tidak dibuang diam-diam). `createLesson` juga memvalidasi `categoryId` opsional lebih dulu (seperti pola taxonomy) sehingga id kategori yang tidak ada menghasilkan `BAD_REQUEST`, bukan error foreign-key Prisma yang tidak jelas. Lesson hanya bisa **dibuat** (sesuai requirement "membuat lesson"); tidak ada endpoint edit lesson.

### ASSIGNMENT

| Method | Path                            | Siapa yang boleh                                                          |
| ------ | ------------------------------- | ------------------------------------------------------------------------- |
| POST   | `/assignments`                  | Teacher pemilik kelas (`assignment:manage:own`) — create                  |
| GET    | `/assignments?classId=`         | Teacher pemilik (semua) atau member aktif (hanya `SCHEDULED`/`PUBLISHED`) |
| GET    | `/assignments/[id]`             | Teacher pemilik atau member aktif (student tidak melihat `DRAFT`)         |
| PATCH  | `/assignments/[id]`             | Teacher pemilik — edit termasuk set deadline via `dueAt`                  |
| POST   | `/assignments/[id]/schedule`    | Teacher pemilik — set `scheduledAt` + status `SCHEDULED`                  |
| POST   | `/assignments/[id]/publish`     | Teacher pemilik — status `PUBLISHED`                                      |
| POST   | `/assignments/[id]/submissions` | Student member (`submission:create:self`) — submit                        |
| GET    | `/assignments/[id]/submissions` | Teacher pemilik: semua submission; student member: hanya miliknya         |

**"Assign to class" bersifat inheren melalui `classId` saat create.** Assignment terikat ke kelas sejak awal, sehingga mengassign == membuat (dan kemudian mempublish) di dalam kelas milik guru tersebut. Tidak ada langkah "assign" terpisah.

## Authorization & ownership rules

RBAC (`packages/auth/src/rbac.ts`) hanya menjadi gerbang kasar per-capability. Aturan halus ditegakkan di service:

- **Teacher-owns** — mutasi class/lesson/assignment memuat resource lalu membandingkan `teacherId` dengan `actor.id`; bukan pemilik → `FORBIDDEN` (403). Untuk lesson/assignment, kepemilikan kelas juga diperiksa via `class.teacherId`.
- **Student-is-member** — akses baca/submit siswa mensyaratkan `ClassMembership` berstatus `ACTIVE`; selain itu `FORBIDDEN`.
- **Archive = soft freeze (write, bukan read)** — mengarsipkan kelas (`ClassStatus.ARCHIVED`) menghentikan _tulisan_ siswa: `submitAssignment` dan `recordProgress` menolak dengan `FORBIDDEN` bila kelas terarsip. Akses _baca_ sengaja dipertahankan (siswa masih bisa melihat lesson dan assignment kelas terarsip untuk mereview materi), dan `joinClass` tetap menolak kode kelas non-`ACTIVE`. Keputusan ini disengaja: arsip membekukan aktivitas baru tanpa menghapus akses historis.
- **allowSelfLeave** — `leaveClass` hanya diizinkan bila `class.allowSelfLeave` true, jika tidak `FORBIDDEN` dengan pesan jelas.
- **Visibility assignment** — student tidak pernah melihat `DRAFT` (baik lewat list maupun `GET /assignments/[id]`); list student difilter ke `SCHEDULED`/`PUBLISHED`.
- **Submission window** — submit hanya untuk assignment yang terbuka (`PUBLISHED`, atau `SCHEDULED` yang `scheduledAt`-nya sudah lewat); melewati `dueAt` → `BAD_REQUEST` "deadline passed"; submission kedua → `CONFLICT` (satu submission per siswa via `@@unique([assignmentId, studentId])`).

Kode error hanya memakai `ErrorCode` yang sudah ada: `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `BAD_REQUEST` (400), `VALIDATION_ERROR` (422). Mutasi bermakna dicatat via `recordAuditLog` (mis. `assignment.create`, `assignment.schedule`, `assignment.publish`, `assignment.submit`).

DTO mapping eksplisit: `ClassDto`, `ClassMemberDto`, `SubjectDto`/`TopicDto`/`CategoryDto`, `LessonDto`/`SectionDto`/`ResourceDto`, `AssignmentDto`, `SubmissionDto`. DTO tidak pernah membocorkan `passwordHash` atau field User yang tidak relevan.

## Boundary: quiz, AI, gamification

Batasan ini disengaja dan dijaga di kode:

- **Quiz** disimpan sebagai **placeholder** saja: `LessonSectionType.QUIZ` dan `ResourceType.QUIZ` diterima dan dipersist verbatim, tetapi **tidak ada quiz engine** — service tidak pernah mengeksekusi, menyajikan, atau menilai quiz. Komentar di `lesson.service.ts` menandai engine quiz ditunda (Phase 6+).
- **AI** — tidak ada fitur AI apa pun di phase ini.
- **Gamification** — XP, level, badge, streak, achievement tidak diimplementasikan; model gamification belum ada.

`SubmissionStatus` menyisakan `GRADED`/`RETURNED` untuk grading masa depan, tetapi Phase 5 hanya memakai `SUBMITTED`.

## Migration tanpa live database

Sandbox tidak menjalankan Postgres dan `prisma.config.ts` bersifat fail-closed (hanya `generate` yang jalan tanpa `DATABASE_URL`). Migration Phase 5 dibuat tanpa koneksi DB dengan pendekatan diff schema-ke-schema:

1. Buat schema sementara berisi state Phase 3 saja di dalam package (path harus relatif ke direktori package karena Prisma me-resolve `--from-schema` terhadap direktori schema).
2. Jalankan `prisma migrate diff` dengan `DATABASE_URL` throwaway (tidak membuka koneksi karena memakai `--from-schema`/`--to-schema`):

   ```bash
   DATABASE_URL=postgresql://placeholder:placeholder@localhost:5432/placeholder?schema=public \
     npx prisma migrate diff \
     --from-schema <phase3-only-schema.prisma> \
     --to-schema prisma/schema.prisma \
     --script > prisma/migrations/20260901000000_phase5_core_learning_system/migration.sql
   ```

3. Hapus schema sementara. Output hanya berisi tabel/enum Phase 5 baru (11 `CREATE TABLE` + 6 `CREATE TYPE`, nol tabel Phase 3).

> Catatan versi: pada Prisma 7 flag `--to-schema-datamodel` diganti `--to-schema`, dan `--from-migrations` membutuhkan `shadowDatabaseUrl` (live DB) sehingga tidak dipakai. Migration final ada di `packages/database/prisma/migrations/20260901000000_phase5_core_learning_system/migration.sql` dengan `migration_lock.toml` provider `postgresql`.

## Testing

Semua test Vitest berjalan **tanpa database**: repository di-mock via `vi.mock`. Cakupan untuk domain assignment (`apps/web/src/server/assignment/assignment.service.test.ts`) memverifikasi create (tolak non-owner, sukses+audit owner), schedule (SCHEDULED + scheduledAt, owner-only), set deadline via update, publish (PUBLISHED), list (DRAFT tersembunyi dari student, penuh untuk owner), submit (sukses member pada PUBLISHED, tolak non-member `FORBIDDEN`, tolak lewat deadline `BAD_REQUEST`, tolak duplikat `CONFLICT`), dan submission status (semua untuk owner, milik sendiri untuk student). Domain class, subject, dan lesson memiliki test service serupa. Test lesson juga menutup validasi `categoryId` (tolak id tidak ada `BAD_REQUEST`), _sticky_ completion (mempertahankan `completedAt` saat di-un-complete), dan penolakan tulisan progress pada kelas terarsip; test assignment menutup penolakan submit pada kelas terarsip.

## Catatan UI

Wiring frontend untuk class/subject/lesson/assignment adalah langkah phase berikutnya. Sampai UI dihubungkan ke endpoint ini, dashboard Phase 4 sengaja menampilkan state "belum tersedia" alih-alih data contoh.
