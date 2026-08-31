# Phase 4 — Design System & Role Dashboards

## Scope

Phase ini membangun fondasi visual dan dashboard dasar untuk empat role: `ADMIN`, `TEACHER`, `STUDENT`, dan `PARENT`. UI dirancang modern, bersih, edukatif, sedikit gamified, tetapi tetap profesional. Phase ini **tidak** menambahkan fitur domain kompleks atau memalsukan data pembelajaran yang belum ada.

## Design system

Package `@belajargratis/ui` sekarang menyediakan token visual dan komponen reusable berikut:

- Input & action: `Button`, `Input`, `Select`
- Overlay & navigation: `Modal`, `Drawer`, `Tabs`, `Tooltip`, `Dropdown`
- Content: `Card`, `Table`, `Badge`, `Avatar`
- Feedback: `Toast`, `Alert`, `Progress`, `Skeleton`
- States: `EmptyState`, `LoadingState`, `ErrorState`

Styles diekspor secara eksplisit lewat `@belajargratis/ui/styles.css` dan diimpor satu kali oleh root layout. `sideEffects` package dibatasi ke stylesheet tersebut agar CSS tidak dibuang saat production tree-shaking.

### Accessibility baseline

- Elemen native dipertahankan (`button`, `input`, `select`, `table`, `dialog`, `progressbar`).
- Fokus keyboard selalu terlihat dan target interaksi minimum sekitar 44px.
- Dialog/Drawer memiliki label, tombol tutup, dukungan Escape, backdrop, dan pengembalian fokus native.
- Tooltip dapat dipicu hover maupun keyboard.
- Table mempertahankan caption/header/scope dan container yang dapat difokuskan saat overflow horizontal.
- Toast memakai live-region role; error penting tetap ditampilkan secara persisten dengan `Alert`/`ErrorState`.
- Skeleton disembunyikan dari assistive technology dan loading state memiliki label screen-reader.
- Animasi/transisi dimatikan untuk `prefers-reduced-motion`.

Tidak ada Tailwind atau dependency UI eksternal yang ditambahkan. Implementasi memakai React dan CSS custom properties agar dependency surface tetap kecil dan sesuai fondasi saat ini.

## Authenticated routing

`/dashboard` dilindungi di server, bukan setelah hydration:

1. `current-session.ts` membaca cookie sesi `httpOnly` melalui `next/headers`.
2. Token diselesaikan lewat service Phase 3 dan dimemoisasi per request dengan React `cache`.
3. Request anonim diarahkan ke `/login?next=/dashboard`.
4. Parameter `next` hanya menerima path same-origin (`/...`, bukan `//...`) untuk mencegah open redirect.
5. Role dari sesi server yang tepercaya digunakan untuk memilih dashboard.

`/login` memanggil endpoint autentikasi Phase 3 dan mengarahkan pengguna kembali ke dashboard. Dashboard juga memiliki loading dan error boundary sendiri.

## Dashboard role

### Admin

UX bersifat padat dan operasional: hero control center, metrik platform, tabel pengguna terbaru, system overview, dan aktivitas audit.

Data real dari PostgreSQL:

- total user;
- jumlah teacher, student, dan parent;
- akun aktif dan ditangguhkan;
- sesi aktif yang belum kedaluwarsa;
- pengguna terbaru;
- aktivitas audit autentikasi terbaru.

`classes` dan `quizzes` ditampilkan sebagai **belum tersedia**, karena model tersebut belum ada.

### Teacher

UX lebih hangat dan berorientasi pekerjaan: ringkasan mengajar, area fokus, tab kelas/tugas/kuis, serta aktivitas akun. Classes, students, quizzes, assignments, dan average score ditampilkan sebagai unavailable state yang eksplisit—bukan angka contoh.

### Student

UX paling gamified: quest hero, kartu level, XP, streak, kelas aktif, misi belajar, tugas/kuis, achievement, dan progress. Semua metrik pembelajaran ditandai belum tersedia hingga model kelas, progress, quiz attempt, dan gamification dibangun. Aktivitas keamanan akun tetap berasal dari database.

### Parent

UX tenang dan family-focused: informasi relasi anak, class, progress, scores, assignments, attendance, dan tab pemantauan. Alert menjelaskan bahwa relasi parent–student belum tersedia sehingga tidak ada data anak yang boleh ditampilkan atau ditebak.

## Data architecture

UI tidak mengakses Prisma langsung:

```text
Server Component
  → dashboard.service.ts (safe role DTO)
    → dashboard.repository.ts (Prisma query)
      → @belajargratis/database
```

DTO hanya membawa field yang dibutuhkan UI. Token sesi, password hash, reset-token hash, IP, user-agent, dan metadata audit sensitif tidak dikirim ke komponen client.

## Data limitations

Schema Phase 3 hanya memiliki `User`, `Session`, `PasswordResetToken`, dan `AuditLog`. Karena itu belum ada sumber data valid untuk:

- School, Class, ClassMembership/Enrollment;
- ParentStudentLink;
- Course/Lesson;
- Assignment/Submission;
- Quiz/Attempt/Score;
- Attendance;
- Progress/Completion;
- XP, Level, Badge, Achievement, Streak.

Phase 4 sengaja memakai `EmptyState` dan label “Belum tersedia” untuk semua area tersebut. Menambahkan angka hard-coded akan menyesatkan pengguna dan melanggar requirement data real. Implementasi data domain memerlukan requirements, migration, ownership policy, repository, dan authorization yang terpisah pada phase berikutnya.

## Responsive behavior

- Desktop: sidebar persistent + workspace lebar.
- Tablet/mobile: sidebar berubah menjadi Drawer; grid menjadi dua lalu satu kolom.
- Tabel admin scroll horizontal tanpa merusak semantic table.
- Hero illustration disederhanakan pada layar kecil.
- Seluruh layout memakai fluid sizing, `minmax`, `clamp`, dan `100svh` tanpa fixed content width yang menyebabkan overflow.
