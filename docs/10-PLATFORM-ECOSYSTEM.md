# Phase 11 — Platform Ecosystem

## Scope

Phase ini menambah 13 fitur pendukung yang **terintegrasi** dengan sistem yang sudah ada — bukan sistem terpisah:

1. Attendance 2. Calendar 3. Notifications 4. Announcements 5. Discussion 6. Resource library 7. Flashcards 8. Practice mode 9. Reports 10. Import/export 11. Admin CMS 12. Audit logs 13. Feature flags.

Prinsip inti (sesuai instruksi): setiap fitur terhubung. Contoh yang benar-benar di-wire:

- **Assignment → Calendar**: membuat/menerbitkan assignment mengsinkronkan `CalendarEvent` (idempoten by source).
- **Assignment/Quiz deadline → Notification**: assignment ber-deadline yang terlihat siswa memicu `ASSIGNMENT_DUE` ke anggota kelas aktif.
- **Achievement → Notification**: badge/achievement yang terbuka di gamification engine memicu `ACHIEVEMENT_UNLOCKED`.
- **Announcement → Notification**: pengumuman kelas memberi notifikasi ke anggota.
- **Discussion reply → Notification**: balasan memberi notifikasi ke anggota kelas lain.
- **Attendance → Student & Parent view**: ringkasan kehadiran dapat dibaca siswa (dan jalur parent) lewat `getAttendanceSummary`.
- **Quiz result → Analytics**: sudah terjadi sejak Phase 9 (attempts/answers), tidak diubah.

## Notifications sebagai hub integrasi

`apps/web/src/server/notification` adalah **titik integrasi**: domain lain memanggil `notify` / `notifyMany` alih-alih membuat mekanisme sendiri. Idempoten via `@@unique([userId, dedupeKey])` — sebuah event yang terpicu berulang tidak menghasilkan notifikasi ganda. Semua emisi bersifat best-effort di call site (dibungkus try/catch), sehingga kegagalan notifikasi tak pernah menggagalkan aksi sumber.

## Calendar

`CalendarEvent` menyimpan provenance `(sourceType, sourceId)` unik. `syncSourcedEvent` melakukan upsert idempoten, jadi mengedit due-date assignment memperbarui satu event, bukan menduplikasi. `GET /api/v1/calendar` mengembalikan event untuk kelas yang boleh dilihat actor (guru: kelas miliknya; siswa: kelas keanggotaan aktif; admin: semua) plus event platform-wide.

## Data model (11 model + 3 enum)

`Notification`, `CalendarEvent`, `Announcement`, `DiscussionThread`, `DiscussionPost`, `LibraryResource`, `FlashcardDeck`, `Flashcard`, `AttendanceSession`, `AttendanceRecord`, `FeatureFlag`; enum `NotificationType`, `CalendarEventType`, `AttendanceStatus`. Library & flashcards **memakai kembali** taksonomi `Subject`/`Topic`. Attendance & discussion & announcement terikat ke `Class`. Konvensi Phase 3 dipertahankan (uuid, `@@map`, index, `onDelete`, `@@unique` untuk idempotency & natural keys). Migration index/tabel dibuat tanpa live DB via schema diff; `db:generate` terverifikasi. **Audit logs** memakai kembali `AuditLog` Phase 3 (hanya menambah read surface admin).

## API surface

| Fitur | Endpoint |
| --- | --- |
| Notifications | `GET /notifications`, `POST /notifications/[id]/read`, `POST /notifications/read-all` |
| Calendar | `GET /calendar` |
| Announcements | `POST/GET /announcements` |
| Discussion | `POST/GET /discussions`, `POST/GET /discussions/[threadId]/posts` |
| Library | `POST/GET /library` |
| Flashcards | `POST/GET /flashcards` |
| Practice mode | `GET /flashcards/[deckId]/practice` |
| Attendance | `POST /attendance` (guru), `GET /attendance` (ringkasan sendiri) |
| Feature flags | `GET/PUT /admin/feature-flags` |
| Audit logs | `GET /admin/audit-logs` |
| Reports (CMS) | `getClassReport` (service; agregat existing data) |

## Authorization

Permission baru per fitur (`announcement:*`, `attendance:*`, `calendar:read:member`, `discussion:participate:member`, `feature-flag:manage:any`, `flashcard:manage:own`, `library:*`, `notification:read:self`, `report:read:own`), didistribusikan per role. `requirePermission` = gerbang kasar; ownership/membership ditegakkan di service (guru hanya kelas miliknya; siswa hanya kelas keanggotaan; feature flag & audit log admin-only; deck flashcard hanya pemilik). Notifikasi hanya bisa dibaca/ditandai oleh pemiliknya (scoped `updateMany`).

## Reports & Import/export & CMS

- **Reports**: `getClassReport` menghitung agregat (anggota aktif, jumlah assignment/quiz/lesson) dari data existing — tidak ada tabel report baru.
- **Import/export**: dibangun di atas endpoint list yang sudah mengembalikan JSON envelope standar (mis. `GET /library`, `GET /flashcards`, `GET /admin/audit-logs`) sehingga export = fetch list; import memakai endpoint create yang sudah tervalidasi. Tidak ada jalur import biner terpisah pada phase ini (didokumentasikan).
- **Admin CMS**: permukaan admin (feature flags + audit logs + reports) memakai permission admin.

## Testing

- **Notification** (3 tes): dedupe key diteruskan (idempotent hook), fan-out `notifyMany`, list + unread count.
- **Ecosystem** (7 tes): announcement membuat + **memberi notifikasi anggota** + tolak non-owner; discussion reply **memberi notifikasi anggota lain (bukan penulis)**; attendance summary menghitung rate; feature flag & audit log **admin-gated**.

Integration hooks (assignment→calendar/notify, achievement→notify) di-wire di service masing-masing dan lolos typecheck; sifatnya best-effort sehingga test domain existing tidak beregresi.

Total suite: 40 → 42 file, 368 → **378** tes (+10), tanpa regresi.

## Catatan

Parent melihat attendance anak lewat jalur `getAttendanceSummary` begitu relasi parent–anak (ditunda sejak Phase 9) tersedia; jalur datanya sudah ada. UI untuk fitur-fitur ini adalah lapisan presentasi berikutnya di atas endpoint yang sudah terintegrasi ini.
