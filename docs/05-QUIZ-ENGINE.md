# Phase 6 — Quiz Engine

## Scope

Phase ini membangun **quiz engine** sebagai sistem modular yang terpisah total dari UI. Logika quiz tidak dicampur dengan presentation layer: engine adalah paket TypeScript murni, sedangkan persistence, otorisasi, dan HTTP berada di server domain dan API route `v1`.

Yang dibangun:

- **Engine murni** `@belajargratis/quiz-engine` (`packages/quiz-engine`): registry/strategy untuk 11 tipe soal, normalisasi jawaban, dan scoring. Tanpa dependensi Prisma/Next, sepenuhnya unit-testable.
- **Persistence** — model Prisma `Quiz`, `BankQuestion`, `QuizQuestion`, `QuizAttempt`, `QuizAnswer` + enum, plus migration yang dibuat tanpa live DB.
- **Server domain** `apps/web/src/server/quiz/` — repository + service + barrel + test: quiz creation/editing/publishing, question management, question bank CRUD/search/filter, attempt lifecycle, submission, scoring server-side, dan result retrieval.
- **API route** `v1` untuk quizzes, question-bank, dan attempts.
- **RBAC** — lima permission baru.

Phase ini **tidak** membangun: live quiz (tidak ada polling/real-time), UI quiz-taking baru (dashboard Phase 4 tetap menampilkan state "belum tersedia"), AI, atau gamification. Batasan ini dijelaskan di [Boundary](#boundary-live-quiz-ui-ai-gamification).

## Arsitektur engine

Engine (`packages/quiz-engine/src`) adalah **TypeScript murni**: nol dependensi runtime (tanpa Prisma, tanpa Next, tanpa shared-types). Ini memenuhi requirement eksplisit bahwa quiz logic terpisah dari UI dan dapat diuji secara terisolasi.

### Interface handler

Setiap tipe soal mengimplementasikan satu interface umum `QuestionTypeHandler<TAuthoring, TAnswer>` (`src/types.ts`):

| Anggota                                  | Peran                                                                                                                        |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `type: QuestionType`                     | Diskriminan yang mengidentifikasi tipe yang dilayani.                                                                        |
| `graded: boolean`                        | `false` untuk tipe tak-dinilai (POLL, RATING).                                                                               |
| `validateAuthoring(payload)`             | Validasi + normalisasi payload authoring guru menjadi definisi kanonik; lempar `EngineError` `INVALID_AUTHORING` bila cacat. |
| `normalizeAnswer(rawAnswer, definition)` | Validasi + normalisasi jawaban mentah siswa; lempar `EngineError` `INVALID_ANSWER` bila cacat.                               |
| `score(answer, definition, options?)`    | Hitung `ScoreResult { isCorrect, pointsAwarded, pointsPossible, scored }` dari definisi (bukan dari input klien).            |

`EngineError` (`src/errors.ts`) memiliki `EngineErrorCode` = `INVALID_ANSWER | INVALID_AUTHORING | UNKNOWN_QUESTION_TYPE`. Engine sengaja **tidak** memakai `AppError` platform agar tetap framework-agnostic; service layer memetakan `EngineError` ke `AppError` (lihat [Server-side scoring](#serverside-scoring--result)).

### Registry (strategy pattern)

`src/registry.ts` menyimpan `Map<QuestionType, QuestionTypeHandler>` dengan helper `registerHandler`, `getHandler`, dan `hasHandler`. `getHandler(type)` melempar `EngineError` `UNKNOWN_QUESTION_TYPE` bila tidak ada handler. Registry di-seed dengan 11 handler bawaan.

Driver scoring di `src/scoring.ts` (`scoreAnswer`, `scoreAttempt`) **melakukan dispatch murni lewat `getHandler`** — tidak ada `switch (type)` inline di core. `scoreAnswer(questionType, rawAnswer, rawDefinition, options?)` mengambil handler, memanggil `validateAuthoring` lalu `normalizeAnswer`, kemudian `score`. `scoreAttempt` mengagregasi `pointsAwarded`/`pointsPossible` hanya untuk soal `scored=true`, sehingga soal tak-dinilai tidak memengaruhi total.

### Menambah tipe soal baru

Karena dispatch didorong registry, **menambah tipe baru cukup dua langkah dan tidak menyentuh core engine**:

1. Implementasikan sebuah handler yang mematuhi `QuestionTypeHandler`.
2. Daftarkan lewat `registerHandler(handler)` (atau seed di registry).

Driver `scoreAnswer`/`scoreAttempt` **tidak pernah** perlu diubah. Test engine membuktikan ini dengan mendaftarkan tipe dummy dinamis dan menilainya tanpa perubahan driver.

## Tipe soal dan semantik scoring

11 tipe didefinisikan dalam urutan tetap di `QuestionType` (`src/types.ts`) dan identik dengan enum Prisma `QuestionType` (FEAT-003), agar engine dan DB selaras. Poin per soal (`points`) diambil dari definisi.

| #   | Tipe                | Dinilai | Kebijakan scoring                                                                                                       |
| --- | ------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1   | `MULTIPLE_CHOICE`   | ya      | Satu opsi benar; **all-or-nothing** (penuh jika `selectedOptionId == correctOptionId`).                                 |
| 2   | `MULTIPLE_SELECT`   | ya      | Himpunan opsi benar; **partial credit** (lihat di bawah).                                                               |
| 3   | `TRUE_FALSE`        | ya      | Boolean tunggal; all-or-nothing.                                                                                        |
| 4   | `SHORT_ANSWER`      | ya      | Teks bebas vs daftar jawaban diterima; all-or-nothing setelah **normalisasi**.                                          |
| 5   | `FILL_IN_THE_BLANK` | ya      | Satu nilai per blank; **partial credit** per blank; normalisasi per blank.                                              |
| 6   | `MATCHING`          | ya      | Peta kiri->kanan; **partial credit** per pasangan.                                                                      |
| 7   | `ORDERING`          | ya      | Urutan; **partial credit** per posisi yang benar.                                                                       |
| 8   | `NUMERIC`           | ya      | Nilai target dengan **toleransi**; all-or-nothing.                                                                      |
| 9   | `IMAGE_CHOICE`      | ya      | Sama seperti multiple choice (satu benar, all-or-nothing); tiap opsi membawa `imageUrl` yang tidak memengaruhi scoring. |
| 10  | `POLL`              | tidak   | **Tak-dinilai**: `scored=false`, 0 poin, `isCorrect=false`; jawaban dicatat untuk agregasi.                             |
| 11  | `RATING`            | tidak   | **Tak-dinilai**: `scored=false`, 0 poin; nilai integer dalam rentang `[min, max]` dicatat untuk agregasi.               |

### Kebijakan partial credit

Empat tipe mendukung partial credit ketika `options.allowPartialCredit !== false`. Bila `allowPartialCredit === false`, keempatnya jatuh ke all-or-nothing (`isCorrect` harus penuh untuk mendapat poin). `isCorrect` hanya `true` bila jawaban sepenuhnya benar.

- **`MULTIPLE_SELECT`** — `fraction = clamp((correctlySelected - incorrectlySelected) / correctCount, 0, 1)`, `pointsAwarded = points * fraction`. Pemilihan benar dihargai, pemilihan salah dihukum simetris, di-floor ke 0 sehingga memilih semua opsi tidak menghasilkan kredit. `isCorrect` benar hanya bila himpunan terpilih persis sama dengan himpunan benar.
- **`FILL_IN_THE_BLANK`** — `fraction = correctBlanks / totalBlanks`. Jumlah entri jawaban harus persis sama dengan jumlah blank (kalau tidak, `normalizeAnswer` menolak).
- **`MATCHING`** — `fraction = correctPairs / totalLeftItems`. Jawaban boleh menghilangkan sebagian item kiri (dianggap salah) tetapi tidak boleh mereferensikan id kiri yang tidak dikenal.
- **`ORDERING`** — `fraction = correctlyPlaced / total` (item pada posisi yang benar). Jawaban harus permutasi dari set id yang sama persis (panjang dan anggota sama), tanpa duplikat.

### Normalisasi teks

`SHORT_ANSWER` dan `FILL_IN_THE_BLANK` memakai `normalizeText` (trim + collapse whitespace + lower-case) pada teks siswa **dan** pada setiap jawaban yang diterima, sehingga casing dan whitespace insidental tidak berpengaruh. Jawaban diterima disimpan pra-normalisasi untuk perbandingan langsung; entri kosong dibuang saat authoring.

### Toleransi NUMERIC

`NUMERIC` memakai `tolerance` (default 0) dan `toleranceType` (`ABSOLUTE` default, atau `RELATIVE`):

- `ABSOLUTE` — benar bila `|value - target| <= tolerance`.
- `RELATIVE` — jendela = `tolerance * |target|` (mis. `0.05` untuk 5%), benar bila `|value - target| <= tolerance * |target|`.

Perbandingan memakai `<=`, jadi batas toleransi dihitung benar.

### POLL dan RATING (tak-dinilai)

`POLL` dan `RATING` memiliki `graded=false`. Method `score` **tidak pernah melempar** dan selalu mengembalikan `{ isCorrect: false, pointsAwarded: 0, pointsPossible: 0, scored: false }`. Keduanya tetap memvalidasi bentuk jawaban lewat `normalizeAnswer` (opsi poll harus opsi dikenal; rating harus integer dalam `[min, max]`). Karena `scored=false`, `scoreAttempt` tidak memasukkan keduanya ke total, sehingga kontrak scoring tetap konsisten pada quiz campuran.

## Data model

Model Phase 6 mengikuti konvensi Phase 3/Phase 5: ID `String @default(uuid())`, tabel `@@map("snake_case_plural")`, `createdAt`/`updatedAt`, index eksplisit pada FK dan kolom query, `onDelete: Cascade` untuk anak yang dimiliki dan `onDelete: SetNull` untuk referensi opsional. Model dan perilaku Phase 5 **tidak diubah**.

### Enum

- `QuestionType { MULTIPLE_CHOICE, MULTIPLE_SELECT, TRUE_FALSE, SHORT_ANSWER, FILL_IN_THE_BLANK, MATCHING, ORDERING, NUMERIC, IMAGE_CHOICE, POLL, RATING }` — 11 nilai dalam urutan yang identik dengan union `QuestionType` engine.
- `QuizStatus { DRAFT, PUBLISHED, ARCHIVED }`
- `QuestionDifficulty { EASY, MEDIUM, HARD }`
- `QuizAttemptStatus { IN_PROGRESS, SUBMITTED, EXPIRED }`

Nilai enum diekspor sebagai **value** dan tipe model sebagai **type** dari barrel `@belajargratis/database` (deep-import ke direktori Prisma yang di-generate dilarang oleh `isolatedModules`).

### Model dan relasi

| Model          | Field ownership / kunci                                                                                                                                                                                                                           | Relasi                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `Quiz`         | `teacherId` (pemilik, `@relation("QuizAuthor")`), `classId?` (SetNull), `status`, plus seluruh field setting (lihat di bawah)                                                                                                                     | `teacher`, `class?`, `questions`, `attempts`     |
| `BankQuestion` | `teacherId` (pemilik, `@relation("BankQuestionAuthor")`), `type`, `prompt`, `difficulty?`, `subjectId?`/`topicId?` (SetNull), `tags String[]`, `points` default 1, `definition Json`, `archived` default false                                    | `teacher`, `subject?`, `topic?`, `quizQuestions` |
| `QuizQuestion` | `quizId` (Cascade), `sourceBankQuestionId?` (SetNull), `type`, `prompt`, `points`, `definition Json`, `position`                                                                                                                                  | `quiz`, `sourceBank?`, `answers`                 |
| `QuizAttempt`  | `quizId` (Cascade), `studentId` (`@relation("QuizAttemptStudent")`), `status`, `attemptNumber`, `startedAt`/`submittedAt?`/`expiresAt?`, `score?`/`maxScore?`/`passed?`, `questionOrder String[]`, `@@unique([quizId, studentId, attemptNumber])` | `quiz`, `student`, `answers`                     |
| `QuizAnswer`   | `attemptId` (Cascade), `quizQuestionId` (Cascade), `response Json`, `pointsAwarded?`/`pointsPossible?`/`isCorrect?`, `scored` default true, `@@unique([attemptId, quizQuestionId])`                                                               | `attempt`, `quizQuestion`                        |

`User` memperoleh relasi inverse `authoredQuizzes`, `authoredBankQuestions`, `quizAttempts`; `Class` memperoleh `quizzes`; `Subject`/`Topic` memperoleh `bankQuestions`.

`definition` (di `BankQuestion` dan `QuizQuestion`) adalah payload authoring per-tipe berisi **kunci jawaban** dan hanya untuk server; ia tidak pernah dikirim utuh ke siswa.

### Question bank

`BankQuestion` adalah item bank soal milik seorang guru. Guru dapat: **create, edit, delete, archive, search, filter** berdasarkan `tag`, `difficulty`, `subject`, dan `topic`. `listBankQuestions` menerima `search` (teks pada prompt), `subjectId`, `topicId`, `difficulty`, `tag`, dan `includeArchived`, dan selalu di-scope ke bank milik guru pemanggil. Guru mengambil soal dari bank untuk menyusun quiz (lihat di bawah).

### Linkage quiz vs bank: copy snapshot

Saat guru menambahkan soal dari bank ke quiz, service **menyalin (copy)** `type`/`prompt`/`definition`/`points` ke sebuah `QuizQuestion` lokal quiz, dan menyimpan `sourceBankQuestionId` untuk provenance (SetNull bila bank question kelak dihapus).

Keputusan **copy snapshot, bukan reference**, disengaja: mengedit atau menghapus sebuah bank question **tidak boleh** memutasi quiz yang sudah dipublish atau attempt yang sudah dinilai. Snapshot menjaga integritas historis — quiz yang dikerjakan siswa tetap konsisten walau bank berubah. `sourceBankQuestionId` tetap menyimpan asal-usul untuk pelacakan tanpa mengikat quiz ke keadaan bank saat ini.

### Reorder & transisi status

`reorderQuizQuestions` memvalidasi bahwa set id yang dikirim persis cocok dengan soal quiz, lalu menulis ulang `position` semua soal **dalam satu `$transaction`** (repository `reorderQuizQuestions`) sehingga kegagalan di tengah tidak pernah meninggalkan urutan yang tercampur.

Transisi `QuizStatus` (DRAFT -> PUBLISHED -> ARCHIVED) **tidak** dilakukan lewat `updateQuiz`; ia hanya mengubah title/description + settings. Perubahan status memiliki endpoint khusus dengan aturan eksplisit (`publishQuiz` butuh >= 1 soal, `archiveQuiz`). Karena itu `updateQuizSchema` **tidak** menerima field `status` (menghindari kontrak API yang mengiklankan no-op).

## Quiz settings dan titik penegakan

Field setting berada di model `Quiz`. Tabel di bawah menunjukkan **di tahap mana** setiap setting ditegakkan dalam attempt lifecycle: **start** (`startAttempt`), **serve** (DTO yang disajikan saat start), atau **submit** (`submitAttempt`) / **result** (`getAttemptResult`).

| Setting             | Field                            | Ditegakkan di                 | Perilaku                                                                                                                                                                                                           |
| ------------------- | -------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Time limit          | `timeLimitSeconds Int?`          | start (hitung) + submit (cek) | Saat start, `expiresAt = now + timeLimitSeconds`. Saat submit, bila `now > expiresAt` attempt ditandai `EXPIRED` dan ditolak.                                                                                      |
| Max attempts        | `maxAttempts Int?`               | start                         | Bila jumlah attempt sebelumnya `>= maxAttempts`, start ditolak `FORBIDDEN`.                                                                                                                                        |
| Passing score       | `passingScore Int?`              | submit                        | **Persen** dari maksimum yang dinilai (dari skor tak-dibulatkan); `passed = scorePercent >= passingScore` (null bila tak ada nilai/tak ada soal dinilai). Soal ungraded tak masuk denominator, dijawab atau tidak. |
| Randomize questions | `randomizeQuestions Boolean`     | serve (start)                 | Urutan **tampilan** soal di-shuffle (Fisher-Yates); bila false, soal disajikan urut `position`. Independen dari pool.                                                                                              |
| Randomize answers   | `randomizeAnswers Boolean`       | serve (start)                 | Urutan opsi publik (`optionIds` maupun `imageOptions`) di-shuffle saat menyusun DTO; kunci jawaban tidak pernah disertakan.                                                                                        |
| Show explanation    | `showExplanation Boolean`        | result                        | Penjelasan hanya dibuka ke siswa setelah submit bila diaktifkan (guru selalu melihat).                                                                                                                             |
| Show correct answer | `showCorrectAnswer Boolean`      | result                        | Kunci jawaban (definisi) hanya dibuka ke siswa setelah submit bila diaktifkan (guru selalu melihat).                                                                                                               |
| Question pool       | `questionPoolSize Int?`          | serve (start)                 | Bila set & < jumlah soal, ambil **subset acak** berukuran N (null = pakai semua); pilihan di-snapshot ke `questionOrder`.                                                                                          |
| Availability window | `availableFrom`/`availableUntil` | start                         | Sebelum `availableFrom` atau sesudah `availableUntil` -> start ditolak `FORBIDDEN`.                                                                                                                                |

Urutan penyajian: `startAttempt` mengambil semua soal quiz, lalu menyelesaikan **dua hal independen**: (1) **pool** — bila `questionPoolSize` di-set dan lebih kecil dari jumlah soal, engine menarik **subset acak** berukuran N (bukan prefix tetap), sehingga pool tetap acak untuk setiap siswa **walau `randomizeQuestions=false`**; (2) **urutan tampilan** — bila `randomizeQuestions` aktif, subset di-shuffle, jika tidak diurut berdasarkan `position`. Id hasil di-snapshot ke `QuizAttempt.questionOrder` agar **soal yang sama** dinilai saat submit.

## Attempt / answer / result lifecycle

### Serving (student-safe DTO)

`startAttempt` mengembalikan `ServedQuizDto` yang **tidak pernah** membawa `definition`, kunci jawaban, atau penjelasan. Hanya bagian publik definisi yang diekspos, lewat dua fungsi yang sengaja tidak pernah membaca field kunci jawaban:

- `publicOptions` — mengekspos `optionIds` datar (MULTIPLE_CHOICE / MULTIPLE_SELECT / TRUE_FALSE) via `ServedQuestionDto.options`.
- `publicImageOptions` — untuk `IMAGE_CHOICE`, mengekspos pasangan `{ id, imageUrl }` via `ServedQuestionDto.imageOptions` agar siswa dapat merender gambar; `correctOptionId` tetap ditahan.

Tipe lain (`MATCHING`, `ORDERING`, `FILL_IN_THE_BLANK`, `NUMERIC`, `SHORT_ANSWER`) sengaja mengembalikan `options`/`imageOptions` = `null`: data renderable mereka bukan daftar opsi datar, dan mengekspos field definisinya akan membocorkan kunci; konten renderable mereka dibawa oleh `prompt`. Ini satu-satunya jalur definisi menuju siswa.

Catatan urutan opsi (`randomizeAnswers`): urutan hasil shuffle **tidak** di-snapshot ke attempt. Ini aman karena jawaban di-key oleh **id opsi** (bukan posisi), sehingga scoring tidak tergantung urutan, dan sebuah attempt disajikan **tepat sekali** (`startAttempt` adalah satu-satunya jalur serve; belum ada route re-fetch attempt live). Bila live-quiz re-fetch kelak ditambahkan, urutan yang disajikan harus di-snapshot di titik itu.

### Server-side scoring

Scoring **selalu di backend**, di `submitAttempt`, lewat engine. Ini menegakkan requirement bahwa **score dari frontend tidak pernah dipercaya**:

- Input submit (`submitAttemptSchema`) hanya `{ answers: Record<quizQuestionId, unknown> }` — **tidak ada field score klien**. Bahkan bila field asing diselundupkan, ia diabaikan.
- Hanya soal yang di-snapshot di `questionOrder` yang dinilai (menghormati pool). Untuk tiap soal, service memanggil `scoreAnswer(type, rawAnswer, definition)` dari engine.
- **Soal tak-terjawab** dicatat sebagai jawaban response kosong. Kontribusinya ke `maxScore` mengikuti **graded-ness tipe** (`getHandler(type).graded`, bukan nama tipe yang di-hardcode): tipe **graded** dicatat `scored=true` dengan `pointsAwarded=0`/`pointsPossible=kolom` dan menambah `maxScore`; tipe **ungraded** (POLL/RATING) dicatat `scored=false`/`pointsPossible=null` dan **tidak** menambah `maxScore`. Ini mencerminkan jalur answered — sehingga menyekip soal ungraded **tidak** menggeser denominator passing-score dibanding menjawabnya.
- **Otoritas poin: kolom `QuizQuestion.points`** adalah satu-satunya sumber kebenaran bobot soal. Kolom inilah yang dilihat siswa di DTO tersaji dan yang dipakai untuk soal tak-terjawab, jadi soal terjawab pun harus memakainya. Engine menghitung **fraksi kebenaran** dari `definition.points`; service **menskalakan** fraksi itu ke nilai kolom (`kolom * fraksi`) dengan `pointsPossible=kolom`.
- **Partial credit dipertahankan.** Untuk MULTIPLE_SELECT / MATCHING / ORDERING / FILL_IN_THE_BLANK fraksinya genuinely pecahan, jadi `kolom * fraksi` **tidak** dibulatkan per soal — pembulatan per soal akan meruntuhkan setiap skor parsial menjadi 0/1 pada kolom default 1-poin (dan `Math.round(0.5)===1` memberi nilai penuh untuk jawaban setengah benar). Service menjaga award **tak-dibulatkan** di total berjalan (`rawScore`) dan **membulatkan hanya total attempt akhir** (`score = round(rawScore)`). `QuizAnswer.pointsAwarded` adalah kolom integer sehingga nilai per-jawaban yang **dipersist** dibulatkan untuk tampilan, tetapi `score` attempt dan `scorePercent`/`passed` diturunkan dari jumlah tak-dibulatkan agar partial credit tetap utuh.
- `score`/`maxScore`/`passed` dihitung server (`scorePercent = rawScore / maxScore * 100`, `passed = scorePercent >= passingScore`), lalu `QuizAnswer` dipersist bersama finalisasi attempt (`SUBMITTED`) dalam satu `$transaction`.
- `EngineError` dipetakan ke `AppError`: `UNKNOWN_QUESTION_TYPE` -> `BAD_REQUEST` (400), `INVALID_ANSWER`/`INVALID_AUTHORING` -> `VALIDATION_ERROR` (422).

Guard submit: attempt harus milik siswa (`FORBIDDEN` bila bukan), berstatus `IN_PROGRESS` (submit kedua -> `CONFLICT`), dan belum lewat `expiresAt` (bila lewat -> ditandai `EXPIRED` dan `FORBIDDEN`).

### Result

`getAttemptResult` mengembalikan skor, dan per-soal correct/incorrect. `correctAnswer` (definisi) dan `explanation` **hanya dibuka** ketika:

- attempt sudah disubmit (bukan `IN_PROGRESS`), **dan**
- setting quiz mengizinkan (`showCorrectAnswer` / `showExplanation`), **atau** pemanggil adalah guru pemilik quiz (guru selalu melihat kunci).

Hanya siswa pemilik attempt atau guru pemilik quiz yang boleh membaca result; selain itu `FORBIDDEN`.

Attempt `EXPIRED` (kadaluarsa sebelum submit) tidak pernah dinilai: ia tidak punya `QuizAnswer`, sehingga `questions` kosong dan `score`/`maxScore`/`passed` bernilai `null`. Agar dapat dibedakan dari submission bernilai nol yang sah, `AttemptResultDto` membawa flag `expired: boolean` (true saat `status === "EXPIRED"`) di samping `status`.

Deep validation authoring didelegasikan sepenuhnya ke engine (`validateDefinition` memanggil `getHandler(type).validateAuthoring`) sebagai satu-satunya sumber kebenaran — service tidak menduplikasi aturan.

## API surface

Semua endpoint di bawah `/api/v1`, memakai `createApiHandler` (envelope `{ success, data, meta }`), `export const dynamic = "force-dynamic"`, dan `requirePermission` sebagai gerbang kasar. Otorisasi halus (ownership/membership) ditegakkan di **service layer**.

### QUIZ

| Method | Path                                   | Siapa yang boleh                                                    |
| ------ | -------------------------------------- | ------------------------------------------------------------------- |
| POST   | `/quizzes`                             | Teacher/Admin (`quiz:manage:own`) — create DRAFT                    |
| GET    | `/quizzes`                             | Teacher pemilik (semua) atau student member (PUBLISHED di kelasnya) |
| GET    | `/quizzes/[id]`                        | Teacher pemilik atau student yang berhak (PUBLISHED + member)       |
| PATCH  | `/quizzes/[id]`                        | Teacher pemilik — edit title/description + settings                 |
| POST   | `/quizzes/[id]/publish`                | Teacher pemilik — DRAFT -> PUBLISHED (butuh >=1 soal)               |
| POST   | `/quizzes/[id]/archive`                | Teacher pemilik — set ARCHIVED                                      |
| POST   | `/quizzes/[id]/questions`              | Teacher pemilik — tambah soal (inline atau pull-from-bank)          |
| GET    | `/quizzes/[id]/questions`              | Teacher pemilik — list soal (menyertakan definisi)                  |
| PATCH  | `/quizzes/[id]/questions`              | Teacher pemilik — reorder soal                                      |
| DELETE | `/quizzes/[id]/questions/[questionId]` | Teacher pemilik — hapus soal                                        |
| POST   | `/quizzes/[id]/attempts`               | Student (`attempt:create:self`) — mulai attempt (serve DTO aman)    |

### QUESTION BANK

| Method | Path                          | Siapa yang boleh                                         |
| ------ | ----------------------------- | -------------------------------------------------------- |
| POST   | `/question-bank`              | Teacher/Admin (`question-bank:manage:own`) — create      |
| GET    | `/question-bank`              | Teacher — list + search/filter (scoped ke bank miliknya) |
| PATCH  | `/question-bank/[id]`         | Teacher pemilik — edit                                   |
| DELETE | `/question-bank/[id]`         | Teacher pemilik — delete                                 |
| POST   | `/question-bank/[id]/archive` | Teacher pemilik — archive                                |

### ATTEMPT

| Method | Path                    | Siapa yang boleh                                                       |
| ------ | ----------------------- | ---------------------------------------------------------------------- |
| POST   | `/attempts/[id]/submit` | Student pemilik (`attempt:create:self`) — submit + scoring server-side |
| GET    | `/attempts/[id]`        | Student pemilik atau guru pemilik quiz (`attempt:read:self`) — result  |

## Authorization & ownership rules

RBAC (`packages/auth/src/rbac.ts`) hanya gerbang kasar per-capability. Aturan halus ditegakkan di service:

- **Teacher-owns** — mutasi quiz/bank question memuat resource lalu membandingkan `teacherId` dengan `actor.id`; bukan pemilik -> `FORBIDDEN` (403). Pull-from-bank mensyaratkan bank question juga milik guru yang sama.
- **Student-is-member / accessible-quiz** — siswa hanya mencapai quiz `PUBLISHED`; bila quiz ber-`classId`, siswa harus punya `ClassMembership` berstatus `ACTIVE`, selain itu `FORBIDDEN`.
- **Attempt ownership** — submit dan (untuk siswa) baca result mensyaratkan attempt milik siswa; guru pemilik quiz juga boleh membaca result.
- Kode error hanya memakai `ErrorCode` yang ada: `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `BAD_REQUEST` (400), `VALIDATION_ERROR` (422). Mutasi bermakna dicatat via `recordAuditLog` (`quiz.create`, `quiz.publish`, `bank-question.create`, `attempt.start`, `attempt.submit`, dan lainnya).

### Permission baru

Ditambahkan ke `PERMISSIONS` (`packages/shared-types/src/auth.ts`, teralfabet) dan diberikan di `ROLE_PERMISSIONS`:

| Permission                 | TEACHER | ADMIN | STUDENT |
| -------------------------- | ------- | ----- | ------- |
| `quiz:manage:own`          | ya      | ya    | -       |
| `quiz:read:member`         | ya      | ya    | ya      |
| `question-bank:manage:own` | ya      | ya    | -       |
| `attempt:create:self`      | -       | -     | ya      |
| `attempt:read:self`        | ya      | ya    | ya      |

Guru/Admin mengelola quiz dan bank soal serta membaca attempt (untuk review); siswa membaca quiz kelasnya, memulai attempt, dan membaca hasilnya sendiri.

## Validation

Schema Zod ada di `packages/validation/src/quiz.ts`, diekspor teralfabet lewat barrel: `createQuizSchema`, `updateQuizSchema` (refine minimal satu field), `createBankQuestionSchema`, `updateBankQuestionSchema`, `addQuizQuestionSchema` (XOR: `sourceBankQuestionId` vs authoring inline `type`+`prompt`+`definition`), `reorderQuizQuestionsSchema`, `listBankQuestionsQuerySchema`, `startAttemptSchema`, `submitAttemptSchema`.

Keputusan: `definition` per-tipe diterima sebagai JSON permisif di layer validasi; **deep validation didelegasikan ke `validateAuthoring` engine di service**, sehingga aturan authoring punya satu sumber kebenaran. `submitAttemptSchema` adalah `{ answers: Record<uuid, unknown> }` **tanpa field score klien**. Availability window divalidasi lewat cross-field refine.

## Migration tanpa live database

Sandbox tidak menjalankan Postgres dan `prisma.config.ts` bersifat fail-closed (hanya `generate` yang jalan tanpa `DATABASE_URL`). Migration Phase 6 dibuat tanpa koneksi DB dengan diff schema-ke-schema, mengikuti pendekatan yang sama seperti Phase 5:

1. Snapshot state pra-Phase-6 (`schema.prisma` saat ini) ke file sementara di dalam package, mis. `packages/database/prisma/_phase5_snapshot.prisma` (path relatif ke direktori package karena Prisma me-resolve `--from-schema` terhadap direktori schema).
2. Jalankan `prisma migrate diff` dengan `DATABASE_URL` throwaway (tidak membuka koneksi karena memakai `--from-schema`/`--to-schema`):

   ```bash
   DATABASE_URL=postgresql://placeholder:placeholder@localhost:5432/placeholder?schema=public \
     npx prisma migrate diff \
     --from-schema prisma/_phase5_snapshot.prisma \
     --to-schema prisma/schema.prisma \
     --script > prisma/migrations/20260902000000_phase6_quiz_engine/migration.sql
   ```

3. Hapus file snapshot sementara. Output hanya berisi objek Phase 6 baru (4 `CREATE TYPE` + 5 `CREATE TABLE` + index + FK), nol drop tabel Phase 5.

> Catatan versi: pada Prisma 7 flag `--to-schema-datamodel` diganti `--to-schema`, dan `--from-migrations` membutuhkan `shadowDatabaseUrl` (live DB) sehingga tidak dipakai. Migration final ada di `packages/database/prisma/migrations/20260902000000_phase6_quiz_engine/migration.sql` dengan `migration_lock.toml` provider `postgresql` (tidak diubah).

## Testing

Semua test Vitest berjalan **tanpa database**.

- **Engine** (`packages/quiz-engine/src/scoring.test.ts`) — test scoring murni tanpa mock: setiap dari 11 tipe (kasus benar dan salah), partial credit untuk MULTIPLE_SELECT/FILL_IN_THE_BLANK/MATCHING/ORDERING, toleransi NUMERIC (dalam/luar + relatif), normalisasi SHORT_ANSWER/FILL_IN_THE_BLANK, jawaban kosong/malformed ditolak, POLL+RATING `scored=false`/0 poin tanpa melempar, lookup registry (11 terdaftar, unknown-type melempar, `registerHandler` dinamis membuktikan tipe baru tidak butuh perubahan driver), dan agregasi `scoreAttempt` lintas soal dinilai + tak-dinilai.
- **Service** (`apps/web/src/server/quiz/quiz.service.test.ts`) — repository di-mock via `vi.mock`, fixture teacher/otherTeacher/student. Menutup: update non-owner ditolak vs owner+audit; publish transisi + menolak quiz kosong; authoring bank question divalidasi via engine (malformed -> 422) + create+audit; `listBankQuestions` owner-scoped; addQuizQuestion pull-from-bank menyalin snapshot + menolak bank milik guru lain; startAttempt menolak sebelum/sesudah availability window + di `maxAttempts` + menyajikan DTO tanpa kunci jawaban/penjelasan; submitAttempt scoring server-side yang **mengabaikan** score klien yang diselundupkan, set `passed` per `passingScore`, menolak submit kedua (`CONFLICT`)/expired (`FORBIDDEN`, tandai `EXPIRED`)/attempt siswa lain; getAttemptResult menyembunyikan vs membuka kunci+penjelasan sesuai setting + menolak non-owner.

## Boundary: live quiz, UI, AI, gamification

Batasan ini disengaja dan dijaga di kode:

- **Live quiz** — tidak ada mode real-time/polling; attempt bersifat request/response biasa (start, submit, result).
- **UI quiz-taking** — tidak ada UI baru di phase ini. Dashboard Phase 4 tetap menampilkan state "belum tersedia" sampai UI dihubungkan ke endpoint ini.
- **AI** — tidak ada fitur AI apa pun.
- **Gamification** — XP, level, badge, streak, achievement tidak diimplementasikan.

Linkage opsional Phase 5 -> Quiz (mis. `LessonSection.quizId`) sengaja **dilewati** untuk menghindari risiko regresi Phase 5.

## Catatan UI

Wiring frontend untuk quiz authoring dan quiz-taking adalah langkah phase berikutnya. Sampai UI dihubungkan ke endpoint ini, dashboard Phase 4 sengaja menampilkan state "belum tersedia" alih-alih data contoh.
