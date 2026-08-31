# Phase 7 — Real-time Live Quiz

## Scope

Phase ini membangun **live quiz** ala Kahoot: seorang guru menjadi _host_ sebuah sesi langsung untuk quiz miliknya, siswa bergabung dengan **game PIN** + nickname, guru menjalankan pertanyaan satu per satu, dan skor dihitung **real-time** di server dengan **timer yang otoritatif di server**. Setelah selesai, sistem menghasilkan skor final, ranking, podium (top 3), dan ringkasan hasil.

Sesuai arsitektur yang direncanakan di `docs/00-ARCHITECTURE-ANALYSIS.md`, real-time **tidak** ditempatkan di route serverless Next. Ia adalah layanan Socket.IO yang berdiri sendiri (`apps/realtime`) di atas paket logika murni (`packages/live-quiz`), dan me-reuse scoring dari `@belajargratis/quiz-engine` (Phase 6).

Phase ini **tidak** menambah game mode lain (hanya live quiz klasik), tidak menambah AI, dan tidak menambah gamifikasi di luar leaderboard/podium/score yang inheren pada live quiz.

## Arsitektur real-time

Tiga lapisan yang terpisah tegas — logika murni, adapter transport, dan persistence:

| Lapisan            | Lokasi               | Tanggung jawab                                                                                                         | Dependensi                                             |
| ------------------ | -------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| **Logika murni**   | `packages/live-quiz` | State machine sesi, timer server-authoritative (via clock yang di-inject), scoring live, leaderboard/podium, reconnect | `@belajargratis/quiz-engine` saja (tanpa IO/DB)        |
| **Adapter Socket** | `apps/realtime`      | Server Socket.IO tipis: validasi payload, autentikasi host, broadcast 8 event, jadwal timer wall-clock                 | `socket.io`, `live-quiz`, `database`, `auth`, `config` |
| **Persistence**    | `packages/database`  | Model `LiveQuizSession` + `LiveQuizParticipant`; menyimpan scoreboard FINAL saat sesi berakhir                         | Prisma                                                 |

Prinsipnya: **state live yang otoritatif hidup di memori** di dalam proses `apps/realtime` (peta PIN → sesi). Database hanya menyimpan hasil akhir. Karena semua rule ada di paket murni, ia diuji tanpa socket, tanpa DB, tanpa sleep nyata.

### Paket murni `@belajargratis/live-quiz`

- `session.ts` — kelas `LiveSession`: lobby/join, start, `nextQuestion`, `submitAnswer`, `endQuestion`, `finish`, `getLeaderboard`, `getPlayerView`, `disconnectPlayer`, `reconnect`.
- `clock.ts` — interface `Clock` + `SystemClock` (produksi) + `ManualClock` (test). Waktu **selalu** diambil dari clock ini, tidak pernah dari `Date.now()` langsung dan tidak pernah dari klien.
- `scoring.ts` — `scoreLiveAnswer` memanggil `scoreAnswer` engine untuk kebenaran, lalu menerapkan **speed bonus** yang dihitung server.
- `leaderboard.ts` — `buildLeaderboard` (competition ranking "1224", tie-break deterministik by nickname) + `buildPodium` (top-3).
- `pin.ts` — `generateUniquePin` dengan sumber acak + predikat `isTaken` yang di-inject.
- `events.ts` — **satu-satunya sumber kebenaran** nama event + bentuk payload, dipakai server dan browser client.
- `errors.ts` — `LiveQuizError` (framework-agnostic), dipetakan adapter menjadi error ack.

## Protokol event

Dua arah. Delapan event **SERVER → CLIENT** (broadcast ke room ber-key PIN) adalah yang wajib; command **CLIENT → SERVER** menggerakkan sesi dan **tidak membawa otoritas apa pun** (server memvalidasi semuanya).

### SERVER → CLIENT (8 event wajib)

| Event                 | Arah          | Payload (ringkas)                                        | Kapan                                       |
| --------------------- | ------------- | -------------------------------------------------------- | ------------------------------------------- |
| `PLAYER_JOINED`       | server → room | `{ playerId, nickname, playerCount }`                    | Peserta baru masuk lobby                    |
| `PLAYER_LEFT`         | server → room | `{ playerId, nickname, playerCount }`                    | Socket peserta terputus                     |
| `SESSION_STARTED`     | server → room | `{ sessionId, questionCount }`                           | Host memulai permainan                      |
| `QUESTION_STARTED`    | server → room | `{ question (SAFE), startedAt, deadline }`               | Host membuka pertanyaan                     |
| `ANSWER_SUBMITTED`    | server → room | `{ playerId, questionId, answeredCount, totalPlayers }`  | Ada jawaban masuk (tanpa benar/salah/score) |
| `QUESTION_ENDED`      | server → room | `{ questionId, result (reveal) }`                        | Pertanyaan ditutup                          |
| `LEADERBOARD_UPDATED` | server → room | `{ leaderboard: [{ playerId, nickname, rank, score }] }` | Setelah tiap pertanyaan & saat finish       |
| `SESSION_FINISHED`    | server → room | `{ results: { leaderboard, podium, summaries, ... } }`   | Host mengakhiri sesi                        |

`question` pada `QUESTION_STARTED` adalah **student-safe**: hanya `id, prompt, type, points, options|imageOptions, index, total, timeLimitSeconds`. Ia **tidak pernah** membawa `definition`/kunci jawaban (pola DTO-safety Phase 6). Kunci jawaban hanya muncul di `QUESTION_ENDED.result.correctAnswer`, dan hanya bila quiz mengaktifkan `showCorrectAnswer` (`revealAnswers`).

`ANSWER_SUBMITTED` sengaja hanya membawa **penghitung progress** — bukan benar/salah, bukan skor — sehingga tidak ada kebocoran saat pertanyaan masih berjalan.

### CLIENT → SERVER (command, dengan ack)

| Command              | Pengirim | Payload                  | Ack (sukses)                                                                |
| -------------------- | -------- | ------------------------ | --------------------------------------------------------------------------- |
| `host:create`        | Guru     | `{ quizId, token }`      | `{ pin, sessionId, questionCount, quizTitle }`                              |
| `host:rejoin`        | Guru     | `{ pin, token }`         | `{ pin, sessionId, questionCount, quizTitle, phase, connectedPlayerCount }` |
| `host:start`         | Guru     | —                        | `{ sessionId, questionCount }`                                              |
| `host:next-question` | Guru     | —                        | `{ question, startedAt, deadline }`                                         |
| `host:end-question`  | Guru     | —                        | `{ hasNextQuestion }`                                                       |
| `host:finish`        | Guru     | —                        | `FinalResults`                                                              |
| `player:join`        | Siswa    | `{ pin, nickname }`      | `{ playerId, rejoinToken, playerCount }`                                    |
| `player:rejoin`      | Siswa    | `{ pin, rejoinToken }`   | `PlayerView` (fase, pertanyaan, deadline, skor)                             |
| `player:answer`      | Siswa    | `{ questionId, answer }` | `{ outcome: { correct, pointsAwarded, totalScore } }`                       |

Setiap ack memakai envelope `AckResponse<T> = { ok: true, data } | { ok: false, error: { code, message } }`.

## Timer server-authoritative

Server adalah **satu-satunya otoritas** atas waktu:

1. Saat host membuka pertanyaan (`nextQuestion`), `LiveSession` mencatat `startedAt = clock.now()` dan `deadline = startedAt + timeLimitSeconds * 1000` dari **clock yang di-inject** (server clock).

**Sumber `timeLimitSeconds`.** Durasi per-pertanyaan **di-reuse dari setting quiz Phase 6** (`Quiz.timeLimitSeconds`) — bukan kolom schema baru. `toLiveQuestions(...)` menerapkan nilai itu ke **setiap** pertanyaan live; bila quiz tidak menyetel batas waktu (null / ≤ 0), sistem jatuh ke default **20 detik** (`DEFAULT_QUESTION_SECONDS`). Di attempt Phase 6 nilai ini adalah batas total attempt; di live quiz ia diinterpretasikan sebagai batas per-pertanyaan. Nilai ini tetap **hanya untuk countdown klien** — server clock yang menentukan lateness (`resolveQuestionTimeLimit`). 2. `QUESTION_STARTED` mengirim `deadline` **hanya untuk ditampilkan** klien (countdown). Klien tidak pernah menentukan timing. 3. `submitAnswer` menolak jawaban bila `clock.now() > deadline` dengan `LiveQuizError("DEADLINE_PASSED")` — jawaban telat **tidak** mendapat poin (ditolak, bukan di-nol-kan diam-diam). Elapsed time untuk speed bonus juga dihitung dari server clock. 4. Adapter menjadwalkan `setTimeout(deadline - now)` sebagai **backstop** untuk auto-menutup pertanyaan; selain itu pertanyaan juga auto-tutup begitu **semua peserta terhubung** sudah menjawab (`allConnectedAnswered`).

Karena timing hidup di paket murni dengan clock yang di-inject, semua skenario waktu diuji **deterministik** dengan `ManualClock` — tanpa `setTimeout` nyata, tanpa sleep, tanpa flakiness. Test integrasi bahkan membuktikan "server clock menang": `ManualClock` di-advance melewati deadline lalu jawaban klien ditolak `DEADLINE_PASSED`, walau timer wall-clock belum berbunyi.

## Scoring + aturan "jangan percaya client"

- **Kebenaran** di-reuse penuh dari `@belajargratis/quiz-engine` (`scoreAnswer(type, rawAnswer, definition)`) — tidak ada implementasi kedua yang berbeda. Engine mengembalikan fraksi kebenaran; live layer menskalakan ke `question.points`.
- **Speed bonus** dihitung server: `speedFactor = speedFloor + (1 - speedFloor) * (1 - elapsed/limit)` (default `speedFloor = 0.5`, artinya jawaban instan = poin penuh, jawaban tepat di deadline = separuh). `pointsAwarded = round(points * fraction * speedFactor)`. Bisa dimatikan (`speedBonus: false`).
- **Input klien hanya `answer` mentah** — tidak ada field score. Bahkan bila klien menyelundupkan angka skor, ia diabaikan; server menghitung sendiri. Jawaban malformed di-skor 0 (tidak melempar), sehingga satu payload buruk tidak merusak ronde.
- **Identitas juga tidak dipercaya**: siswa join anonim (server yang menetapkan `playerId` + `rejoinToken`); guru dibuktikan via token sesi platform (lihat Authorization).

## Dukungan tipe pertanyaan live (matrix)

Proyeksi student-safe (`toLiveQuestions` di `apps/realtime/src/repository.ts`) adalah **satu-satunya** jalur definisi menuju pemain. Ia menyalin `definition` penuh untuk **scoring server-only** tetapi hanya mengekspos proyeksi yang bisa dirender **tanpa kunci jawaban**, per tipe:

| Tipe pertanyaan     | Bisa dimainkan live | Field publik yang dirender                                 | Kunci jawaban yang ditahan  |
| ------------------- | ------------------- | ---------------------------------------------------------- | --------------------------- |
| `MULTIPLE_CHOICE`   | ✅                  | `options` (optionIds)                                      | `correctOptionId`           |
| `MULTIPLE_SELECT`   | ✅                  | `options` (optionIds)                                      | `correctOptionIds`          |
| `TRUE_FALSE`        | ✅                  | `options` (optionIds)                                      | `correctValue`              |
| `IMAGE_CHOICE`      | ✅                  | `imageOptions` (`{id,imageUrl}`)                           | `correctOptionId`           |
| `POLL`              | ✅ (ungraded)       | `options` (optionIds)                                      | — (tidak ada jawaban benar) |
| `SHORT_ANSWER`      | ✅                  | `prompt` (input teks bebas)                                | `acceptableAnswers`         |
| `FILL_IN_THE_BLANK` | ✅                  | `prompt` (input teks bebas)                                | `acceptableAnswers`         |
| `NUMERIC`           | ✅                  | `prompt` (input angka)                                     | `value`/`tolerance`         |
| `MATCHING`          | ✅                  | `matching.leftIds` + `matching.rightIds` (pool di-shuffle) | pemetaan `correctPairs`     |
| `ORDERING`          | ✅                  | `orderingItems` (di-shuffle)                               | urutan `correctOrder`       |
| `RATING`            | ✅ (ungraded)       | `rating.min`/`rating.max`                                  | — (tidak ada nilai benar)   |

Detail yang menjaga kunci tetap server-only:

- **MATCHING** — `matching.leftIds` adalah prompt kiri; `matching.rightIds` adalah **pool pilihan kanan yang di-dedup + di-shuffle**. Yang diekspos hanya _kumpulan_ id (kunci = keys/values `correctPairs`), **bukan pemetaannya**; posisi kolom kanan diacak sehingga tidak membocorkan pasangan benar.
- **ORDERING** — `orderingItems` adalah **himpunan item yang di-shuffle**; urutan benar (`correctOrder`) tidak pernah dikirim, dan pengacakan menjamin urutan tampil tidak membawa informasi.
- **RATING** — ungraded, jadi `min`/`max` bukan kunci — hanya skala untuk dirender.
- Scoring untuk **semua** tipe tetap berjalan **server-side** via `@belajargratis/quiz-engine` (`scoreLiveAnswer` → `scoreAnswer`), berapa pun proyeksi publiknya. Payload jawaban malformed di-skor 0, tidak melempar.

## Reconnect / rejoin

Setiap peserta menerima **`rejoinToken` yang stabil** saat join. Bila socket terputus:

- `disconnectPlayer` menandai peserta _disconnected_ tetapi **mempertahankan** skor dan jawaban untuk pertanyaan berjalan; `PLAYER_LEFT` di-broadcast.
- `player:rejoin` dengan `{ pin, rejoinToken }` memanggil `reconnect`, yang mengembalikan **`PlayerView`** lengkap untuk mengecat ulang layar: fase saat ini, pertanyaan aktif (student-safe) + deadline, leaderboard, skor, dan **`submittedCurrentQuestion`** (apakah peserta sudah menjawab pertanyaan berjalan).
- Jawaban yang **sudah** dikirim untuk pertanyaan berjalan **tidak hilang**: submit ulang setelah reconnect bersifat **idempotent** — jawaban pertama yang berlaku, submit kedua mengembalikan outcome yang sama tanpa mengubah skor.

### Host rejoin + pembersihan sesi terlantar (TTL)

Guru sebagai host juga bisa terputus. Sistem menanganinya tanpa menjatuhkan permainan:

- **Host drop tidak menghancurkan game.** Saat socket host terputus, `SessionManager.markHostDisconnected` menandai host tidak hadir dan memulai _grace window_ — **siswa tetap bermain**. Timer pertanyaan tidak dibatalkan.
- **`host:rejoin { pin, token }`** me-_re-bind_ host yang terhubung kembali ke sesinya, di-otorisasi dengan **check yang SAMA seperti `host:create`**: token sesi platform di-hash (`resolveHost` → permission `live-quiz:host:own`), kepemilikan sesi (`managed.hostId === identity.userId`), dan kepemilikan quiz (`loadQuizForHost(quizId, hostId)`). Identitas dari klien **tidak pernah dipercaya**. Ack mengembalikan fase saat ini + jumlah peserta terhubung, sehingga UI host dapat mengecat ulang dan langsung melanjutkan (`host:next-question`/`host:finish`).
- **TTL sweeper** (`SessionManager.sweep`, dijadwalkan `sweepIntervalMs`, default 60 dtk) mereklamasi sesi **terlantar** dan **membersihkan timer-nya**: (a) host terputus melewati `hostGraceMs` (default 2 mnt), atau (b) sesi idle tanpa aktivitas apa pun melewati `idleTimeoutMs` (default 30 mnt) — kondisi (b) sekaligus menutup kebocoran **lobby yang dibuat lalu ditinggalkan**. Waktu diambil dari **clock yang di-inject**, jadi sweeper diuji deterministik tanpa `setTimeout` nyata. Aktivitas host/pemain memanggil `touch()` untuk menahan sweeper. Interval sweeper di-`unref` dan dibersihkan saat `close()`.

## Hasil akhir (finish)

`finish()` menutup pertanyaan yang masih terbuka lalu menghitung `FinalResults`:

- **`leaderboard`** — seluruh peserta ter-ranking (competition ranking, tie-break by nickname deterministik).
- **`podium`** — top-3 (rank ≤ 3; seri boleh memperlebar podium, dan itu jujur).
- **`summaries`** — per peserta: `score`, `rank`, `correctCount`, `averageResponseMs` (null bila tak menjawab apa pun).
- **`playerCount`**, **`questionCount`**, **`sessionId`**.

`SESSION_FINISHED` mem-broadcast hasil ini; adapter juga mem-broadcast `LEADERBOARD_UPDATED` final, lalu **mem-persist** scoreboard ke DB. Broadcast + ack ke klien tidak pernah dibatalkan oleh kegagalan persistence, **tetapi persistence bukan lagi "best-effort yang membuang sesi"**: sesi in-memory **hanya dihapus setelah persistence SUKSES**. Jika persistence gagal, sesi yang sudah `finished` **tetap disimpan di memori** (bukan hilang diam-diam) sehingga dapat di-_retry_ (`host:finish` bersifat idempoten) dan pada akhirnya direklamasi oleh TTL sweeper bila tetap terlantar.

## Model PIN / sesi

- **PIN** = string numerik 6 digit, unik di antara sesi **aktif** (dijamin peta in-memory `SessionManager`). `generateUniquePin` mencoba ulang sampai menemukan PIN bebas, dan melempar bila ruang PIN habis (sinyal nyata, bukan loop tak berujung).
- **Peta PIN → sesi** hidup di memori proses `apps/realtime`. Ini cukup untuk demo dengan **puluhan peserta** (~50+ per sesi; test mensimulasikan 50 klien socket nyata dalam proses).
- Sesi yang selesai dihapus dari peta **setelah** hasil berhasil di-persist.
- **PIN pada tabel persistence TIDAK `@unique`.** Uniqueness hanya bermakna di antara sesi **aktif** (dijamin `SessionManager`); PIN **didaur ulang** lintas sesi yang sudah selesai. Bila `LiveQuizSession.pin` `@unique`, penulisan hasil final untuk PIN yang pernah dipakai akhirnya akan melanggar constraint dan **membuang scoreboard secara diam-diam**. Karena itu `pin` disimpan sebagai kolom biasa dengan **index non-unik** (`@@index([pin])`) untuk lookup historis, bukan unique key.

## Authorization

RBAC ditambah dua permission (teralfabet di `packages/shared-types/src/auth.ts` + diberikan di `packages/auth/src/rbac.ts`):

| Permission           | TEACHER | ADMIN | STUDENT |
| -------------------- | ------- | ----- | ------- |
| `live-quiz:host:own` | ya      | ya    | —       |
| `live-quiz:join`     | —       | ya    | ya      |

- **Host (guru)** membuktikan diri dengan **token sesi platform yang sama** (opaque, dari cookie httpOnly). Server realtime memvalidasinya persis seperti Next app: hash token → cari di tabel `sessions` → tolak bila kadaluarsa/akun tak aktif → cek permission `live-quiz:host:own` (`apps/realtime/src/auth.ts`). Satu model sesi, bukan dua.
- **Ownership** ditegakkan di lapisan sesi, bukan sekadar role: `loadQuizForHost(quizId, hostId)` hanya mengembalikan quiz bila `quiz.teacherId === hostId`. Guru hanya bisa meng-host quiz miliknya.
- **`host:rejoin` memakai check otorisasi yang identik** dengan `host:create`: hash token → permission `live-quiz:host:own`, lalu kepemilikan sesi (`hostId` sesi harus sama dengan user token) **dan** kepemilikan quiz (`loadQuizForHost`). Tidak ada jalan pintas berbasis identitas kiriman klien untuk mengambil alih sesi.
- **Siswa** join **anonim** dengan PIN + nickname (UX live-quiz standar; tanpa akun). Server menetapkan `playerId` + `rejoinToken`, sehingga identitas selalu ditentukan server. Ini konsisten dengan prinsip "jangan percaya identitas/score dari klien".

## Persistence + migration tanpa live DB

Model Phase 7 mengikuti konvensi Phase 3/5/6 (ID uuid, `@@map` snake_case, index eksplisit, Cascade untuk anak yang dimiliki, SetNull untuk referensi opsional, `createdAt`/`updatedAt`):

- `enum LiveSessionStatus { LOBBY, ACTIVE, FINISHED }`
- `LiveQuizSession` — `quizId` (Cascade), `hostId` (Cascade), `pin` **(index non-unik, bukan `@unique`)**, `status`, `startedAt?`/`endedAt?`.
- `LiveQuizParticipant` — `sessionId` (Cascade), `userId?` (SetNull; **null = peserta anonim**), `nickname`, `finalScore`, `finalRank?`.

**Keputusan `userId` (linkage peserta).** Join siswa **anonim by design** (PIN + nickname, tanpa token platform — lihat Authorization), jadi tidak ada user terautentikasi untuk ditautkan: `persistFinalResults` menuliskan `userId: null` secara eksplisit untuk setiap peserta. Kolom `userId` sengaja **dipertahankan opsional (`String?`, `onDelete: SetNull`)** sehingga mode _authenticated join_ di masa depan dapat mengisinya **tanpa migration baru**. Ini konsisten dengan prinsip "server tidak pernah memercayai identitas dari klien".

`User` memperoleh inverse `hostedLiveSessions` + `liveQuizParticipations`; `Quiz` memperoleh `liveSessions`. Nilai enum diekspor sebagai **value** dan tipe model sebagai **type** dari barrel `@belajargratis/database` (deep-import ke direktori Prisma yang di-generate dilarang oleh `isolatedModules`).

Migration dibuat **tanpa koneksi DB** dengan diff schema-ke-schema (resep sama seperti Phase 5/6):

1. Snapshot state pra-Phase-7 (`git show HEAD:.../schema.prisma`) ke file sementara di dalam package.
2. `DATABASE_URL=postgresql://placeholder... npx prisma migrate diff --from-schema <snapshot> --to-schema prisma/schema.prisma --script > prisma/migrations/20260903000000_phase7_live_quiz/migration.sql` (Prisma 7 memakai `--from-schema`/`--to-schema`, bukan `--from-schema-datamodel`).
3. Hapus snapshot. Output hanya berisi 2 `CREATE TABLE` + 1 `CREATE TYPE` (nol tabel lama), dengan `pin` sebagai **index biasa** (`CREATE INDEX "live_quiz_sessions_pin_idx"`), **bukan** `CREATE UNIQUE INDEX`. `migration_lock.toml` provider `postgresql` dipertahankan; `db:generate` diverifikasi berhasil.

## Konfigurasi & environment

Server realtime membaca env lewat `@belajargratis/config` (`getRealtimeEnv`, pola zod fail-fast yang sama): `REALTIME_HOST` (default `0.0.0.0`), `REALTIME_PORT` (default `4001`), `REALTIME_CORS_ORIGIN`, plus `APP_URL` dan `DATABASE_URL`. Browser membaca `NEXT_PUBLIC_REALTIME_URL`. Semua entri ada di `.env.example`.

**CORS fail-closed (bukan `*` default).** `resolveCorsOrigin(config)` menurunkan origin yang diizinkan Socket.IO:

- `REALTIME_CORS_ORIGIN` kosong (default) → **hanya `APP_URL`** yang diizinkan. Sistem **tidak pernah** diam-diam jatuh ke `*`.
- daftar origin dipisah koma → allow-list eksak tersebut (ekspektasi produksi: setel ini ke origin app, mis. `https://app.example.com`).
- literal `*` → semua origin, **hanya** sebagai opt-in eksplisit yang disengaja (didokumentasikan tidak aman untuk produksi).

Bila tidak ada origin eksplisit diberikan ke server, Socket.IO dikonfigurasi **fail-closed** (`origin: false`) alih-alih `*`. Test boot server tanpa Origin (klien Node), jadi CORS tidak memengaruhinya; test unit `resolveCorsOrigin` membuktikan perilaku default → `APP_URL`, allow-list, dan opt-in `*`.

## Client browser tipis

`apps/web/src/services/live-quiz/` menyediakan client tipis yang **demonstrable, bukan UI game elaborate**:

- `client.ts` — `LiveQuizClient` membungkus `socket.io-client` dengan protokol bersama: metode host (`hostCreate/hostStart/hostNextQuestion/hostEndQuestion/hostFinish`) dan pemain (`playerJoin/playerRejoin/playerAnswer`), plus `on(event, handler)` bertipe untuk 8 broadcast. Server tetap otoritatif; client hanya mengirim jawaban mentah + command.
- `use-live-quiz.ts` — hook React minimal yang mengelola koneksi + state view live.

## Testing (skenario wajib)

Semua test berjalan **tanpa database dan tanpa jaringan eksternal**. Total suite naik menjadi **29 file / 273 test** (0 regresi). Perbaikan hardening Phase 7 menambah cakupan:

- `apps/realtime/src/repository.test.ts` (11) — threading batas waktu quiz (issue 3) + proyeksi student-safe per tipe termasuk MATCHING/ORDERING/RATING tanpa bocor kunci (issue 6).
- `apps/realtime/src/session-manager.test.ts` (4) — TTL sweeper: reklamasi host-terlantar (timer dibersihkan), reklamasi lobby idle, dan tidak mereklamasi sesi aktif (issue 2).
- `apps/realtime/src/config.test.ts` (4) — `resolveCorsOrigin` fail-closed → `APP_URL`, allow-list, opt-in `*` (issue 5).
- Tambahan di `server.test.ts` — host drop → `host:rejoin` memulihkan kontrol + rejoin tak sah ditolak (issue 2), PIN daur ulang di-persist tanpa pelanggaran unique (issue 1), kegagalan persistence menahan sesi (issue 1), MATCHING dirender + di-skor live tanpa bocor kunci (issue 6), dan batas waktu quiz dihormati di deadline server (issue 3).

**Unit murni** (`packages/live-quiz`, clock di-inject, deterministik):

- `session.test.ts` (15) — lobby/join banyak siswa, broadcast student-safe, submit + timing server-authoritative (jawaban telat ditolak, skor 0), idempotent resubmit, leaderboard, reveal on/off, finish (ranking/podium/summary), **reconnect mempertahankan jawaban**.
- `scoring.test.ts` (6), `leaderboard.test.ts` (5), `pin.test.ts` (3).

**Integrasi** (`apps/realtime/src/server.test.ts`, boot server in-process + multi `socket.io-client`, repo/auth di-inject):

| #   | Skenario wajib          | Diliput oleh                                                                                           |
| --- | ----------------------- | ------------------------------------------------------------------------------------------------------ |
| 1   | teacher creates session | `host:create` → menerima PIN 6 digit + questionCount                                                   |
| 2   | multiple students join  | 2–3 klien `player:join`; host menerima `PLAYER_JOINED`; `getConnectedCount` benar                      |
| 3   | question broadcast      | `host:next-question` → klien menerima `QUESTION_STARTED` student-safe (tanpa `definition`/kunci)       |
| 4   | answer submission       | `player:answer` di-skor server; + test terpisah: jawaban lewat deadline ditolak `DEADLINE_PASSED`      |
| 5   | leaderboard update      | Setelah semua menjawab → auto `QUESTION_ENDED` + `LEADERBOARD_UPDATED`, top scorer benar               |
| 6   | session finish          | `host:finish` → `SESSION_FINISHED` (podium/ranking/summary) + persistence dipanggil                    |
| +   | reconnect               | Peserta drop lalu `player:rejoin`, `PlayerView` memulihkan skor + jawaban (`submittedCurrentQuestion`) |
| +   | dozens of participants  | 50 klien socket join → jawab → di-ranking; leaderboard 50 entri, podium rank ≤ 3                       |

## Deployment (Vercel split)

Vercel serverless **tidak dapat** meng-host server Socket.IO yang persisten. Karena itu:

- **`apps/web` tetap Vercel-deployable** — build Next tidak pernah butuh DB live atau server socket berjalan; socket server tidak pernah dipaksa masuk route/serverless function.
- **`apps/realtime` di-deploy terpisah** pada host Node long-running (Render/Railway/Fly/VM). Ia adalah proses `tsx src/main.ts` yang listen di `REALTIME_PORT`.
- Browser menemukan server realtime lewat `NEXT_PUBLIC_REALTIME_URL`; CORS diatur via `REALTIME_CORS_ORIGIN`. Keduanya berbagi `DATABASE_URL` yang sama.

## Boundary

Hanya **satu game mode** (live quiz klasik) — tidak ada mode tambahan. Tidak ada AI, tidak ada gamifikasi selain leaderboard/podium/score bawaan. UI game live yang kaya sengaja tidak dibangun; fokus phase ini adalah arsitektur real-time, server + logika murni, persistence, reconnect, hasil, dan test wajib.
