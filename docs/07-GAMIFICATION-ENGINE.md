# Phase 8 — Gamification Engine

## Scope

Phase ini membangun **gamification engine** yang terpisah dari quiz engine: XP, Levels, Coins, Streak, Badges, Achievements, Leaderboard, dan Rewards (Coins). Engine bersifat event-driven — ia membaca event dan menghasilkan reward. Seluruh kalkulasi XP berada di backend (engine + service); **tidak ada kalkulasi XP di React component**. Phase ini backend + database, tanpa AI dan tanpa UI baru (dashboard Phase 4 tetap menampilkan state "belum tersedia" sampai UI dihubungkan).

## Arsitektur

Mengikuti pola engine murni + adapter yang sudah dipakai quiz-engine dan live-quiz:

```
packages/gamification-engine   (PURE — no Prisma, no Next, no deps)
  ├─ registry.ts     event-type -> reward handler (strategy pattern)
  ├─ rules.ts        default XP rules + merge override admin
  ├─ level.ts        kurva level (XP <-> level), progress
  ├─ streak.ts       evaluasi streak harian (injectable clock)
  ├─ leaderboard.ts  ranking kompetisi (1224) + tie-break deterministik
  ├─ process-event.ts driver: event -> GamificationEffects (murni)
  └─ clock.ts        Clock injectable (SystemClock / ManualClock)

apps/web/src/server/gamification   (adapter + persistence)
  ├─ gamification.repository.ts  akses Prisma (ledger idempoten, profil, dst.)
  ├─ gamification.service.ts     load state+rules -> engine -> persist
  └─ index.ts
```

Engine tidak melakukan IO. Ia menerima `PlayerState` + `XpRuleSet` + event + katalog badge/achievement, lalu mengembalikan `GamificationEffects` (XP/coin delta, level sebelum/sesudah, streak, badge yang terbuka, progress achievement). Service-lah yang memuat state, menjalankan engine, dan **mempersist efek secara transaksional & idempoten**.

### Extensibility

`process-event.ts` men-dispatch murni lewat `registry` (`getRewardHandler(type)`), tidak pernah `switch` inline pada tipe event. Menambahkan event baru cukup: implement `RewardHandler` lalu `registerRewardHandler(...)` — **tanpa mengubah driver**. Ini persis pola registry quiz-engine.

## Event set awal

`ASSIGNMENT_COMPLETED`, `DAILY_LOGIN`, `LESSON_COMPLETED`, `PERFECT_SCORE`, `QUIZ_COMPLETED`. Default reward (dapat diubah admin):

| Event                | XP  | Coins |
| -------------------- | --- | ----- |
| QUIZ_COMPLETED       | 100 | 20    |
| PERFECT_SCORE        | 150 | 40    |
| ASSIGNMENT_COMPLETED | 75  | 15    |
| LESSON_COMPLETED     | 50  | 10    |
| DAILY_LOGIN          | 20  | 5     |

## Level curve

Kurva kuadratik: XP kumulatif untuk mencapai level `L` = `100 * (L-1)^2`. Level 1 = 0 XP, level 2 = 100, level 3 = 400, level 4 = 900, dst. `levelForXp` adalah invers (`1 + floor(sqrt(totalXp/100))`). `levelProgress` mengembalikan XP masuk level saat ini dan XP menuju level berikutnya, sehingga UI tidak perlu menghitung ulang formula.

## XP ledger & duplicate reward prevention

`XpLedgerEntry` bersifat **append-only**: satu baris per perubahan XP/coin, menyimpan `userId`, `eventType`, `sourceId`, `xpDelta`, `coinDelta`, `createdAt`. Ledger adalah sumber kebenaran untuk XP history dan basis pencegahan duplikat.

Duplicate prevention ditegakkan di level database dengan `@@unique([userId, eventType, sourceId])`. `applyEffects` menyisipkan baris ledger di dalam `$transaction`; jika event occurrence yang sama diproses dua kali, insert melanggar unique constraint (Prisma `P2002`), transaksi dibatalkan, dan service melaporkan `duplicate: true` **tanpa** menyentuh agregat — sehingga satu occurrence tidak pernah memberi reward dua kali. `sourceId` adalah id occurrence yang stabil (mis. id quiz attempt, id submission, id lesson, atau day-stamp untuk DAILY_LOGIN).

`GamificationProfile` adalah agregat transaksional (totalXp, coins, level, currentStreak, longestStreak, lastActivityDay) yang di-update bersamaan dengan append ledger, sehingga leaderboard all-time dan pembacaan profil tidak perlu men-sum seluruh ledger.

## Badge & achievement

- **Badge** (katalog `Badge`): terbuka bila `requiredXp` tercapai (berbasis XP kumulatif), atau `requiredStreak` tercapai, atau `requiredEventType` cocok dengan event. `UserBadge` unik per `(userId, badgeId)` sehingga badge tidak pernah terbuka dua kali.
- **Achievement** (katalog `Achievement` dengan `eventType` + `target`): setiap event yang cocok menambah progress 1; `UserAchievement` menyimpan progress + `unlockedAt`. Terbuka saat progress mencapai target. Unik per `(userId, achievementId)`.

## Leaderboard

Scope: **class**, **school**, dan periode **weekly / monthly / all-time**.

- **All-time** dibaca dari agregat `GamificationProfile` (indexed `totalXp desc`).
- **Weekly / monthly** dihitung dengan `groupBy` sum `xpDelta` pada `XpLedgerEntry` dalam window `[now-7d, now)` / `[now-30d, now)`. Window memakai injectable clock sehingga deterministik dan dapat diuji. `XpLedgerEntry` diindeks `(userId, createdAt)` dan `createdAt` agar query windowed indexable.
- **Class scope** memfilter ke anggota `ACTIVE` kelas tersebut. Leaderboard kelas **ditolak** (`FORBIDDEN`) bila guru menonaktifkannya (`Class.leaderboardEnabled = false`).
- Ranking memakai standard competition ranking ("1224"); tie di-break deterministik oleh nama (case-insensitive) lalu userId.

### Batasan scope "school"

Belum ada model `School` di skema. Scope "school" saat ini direpresentasikan sebagai **leaderboard platform-wide** (seluruh pengguna). Ini keputusan yang disengaja dan didokumentasikan; membangun domain sekolah penuh (dan keanggotaan sekolah) ditunda ke phase berikutnya agar tidak memalsukan data keanggotaan.

## Admin & teacher controls

- **Admin mengubah XP rules**: `GET/PATCH /api/v1/gamification/rules` (permission `gamification:rules:manage:any`). Override disimpan di `XpRuleConfig` (`@unique` per eventType) dan di-merge di atas default oleh engine, jadi mengubah rule mengubah reward tanpa perubahan kode.
- **Teacher enable/disable leaderboard kelas**: `PATCH /api/v1/classes/[id]/leaderboard` (permission `gamification:leaderboard:manage:own`); ownership kelas ditegakkan di service.

## API surface

| Method    | Path                               | Permission                            | Keterangan                                  |
| --------- | ---------------------------------- | ------------------------------------- | ------------------------------------------- |
| GET       | `/api/v1/gamification/me`          | `gamification:read:self`              | Profil (level/XP/coins/streak) diri sendiri |
| GET       | `/api/v1/gamification/me/history`  | `gamification:read:self`              | XP history (ledger) diri sendiri            |
| GET       | `/api/v1/gamification/leaderboard` | `gamification:read:self`              | Leaderboard (scope+period, class toggle)    |
| GET/PATCH | `/api/v1/gamification/rules`       | `gamification:rules:manage:any`       | Admin baca/ubah XP rules                    |
| PATCH     | `/api/v1/classes/[id]/leaderboard` | `gamification:leaderboard:manage:own` | Teacher toggle leaderboard kelas            |

`requirePermission` hanya gerbang kasar; ownership/scope halus (student baca miliknya, teacher toggle kelas miliknya, admin ubah rule) ditegakkan di service.

## Wiring completion point

`submitAttempt` (domain quiz) memanggil entrypoint internal `recordGamificationEvent(userId, "QUIZ_COMPLETED", attemptId, { value: scorePercent })` setelah attempt difinalisasi, dan `PERFECT_SCORE` bila persentase graded = 100. `sourceId = attemptId` menjadi idempotency key (resubmit/replay tidak menggandakan reward). Emisi bersifat **best-effort** (dibungkus try/catch): kegagalan gamification tidak boleh menggagalkan submission quiz. Wiring untuk assignment/lesson/daily-login memakai entrypoint yang sama dan dapat dipasang di completion point masing-masing pada phase lanjutan; entrypoint + API sudah tersedia dan teruji.

## Data model & migration tanpa live DB

Enum `GamificationEventType` + model `GamificationProfile`, `XpLedgerEntry`, `XpRuleConfig`, `Badge`, `UserBadge`, `Achievement`, `UserAchievement`, plus kolom `Class.leaderboardEnabled`. Konvensi Phase 3 dipertahankan (uuid id, `@@map` snake_case, index eksplisit, `onDelete` Cascade, `@@unique` untuk kunci natural/idempotency).

Sandbox tidak menjalankan Postgres dan `prisma.config.ts` fail-closed, jadi migration Phase 8 dibuat via schema-to-schema diff (sama seperti Phase 5–7): snapshot skema pre-Phase-8 ke file `.prisma` sementara, lalu `prisma migrate diff --from-schema <temp> --to-schema prisma/schema.prisma --script` dengan `DATABASE_URL` throwaway (diff tidak membuka koneksi), hasil ditulis ke `packages/database/prisma/migrations/20260904000000_phase8_gamification/migration.sql` (7 `CREATE TABLE`, 1 `CREATE TYPE`, 1 `ALTER TABLE classes`), snapshot dihapus, `migration_lock.toml` dipertahankan. `npm run db:generate` terverifikasi jalan pada clean checkout.

## Testing

Semua test Vitest berjalan tanpa database.

- **Engine murni** (`packages/gamification-engine`): level (threshold + boundary + invers), leaderboard (urutan, ranking 1224, tie-break, tidak mutasi input), streak (mulai, same-day no-op, increment berurutan, reset setelah gap), process-event (XP award, rule disabled, level-up, badge unlock/not-unlock/no-re-unlock, achievement progress+unlock, extensibility via registry).
- **Service** (`apps/web/src/server/gamification`): XP award + persist, override rule admin, **duplicate reward prevention** (occurrence yang sama diproses dua kali → reward hanya sekali), profil (derivasi level), leaderboard (all-time vs windowed, class disabled → `FORBIDDEN`, class enabled), toggle leaderboard (owner vs non-owner).

Total: 5 file test baru / 41 test baru (suite naik 29→34 file, 273→314 test), tanpa regresi.
