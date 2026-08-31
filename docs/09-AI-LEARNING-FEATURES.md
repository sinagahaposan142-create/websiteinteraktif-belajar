# Phase 10 — AI Learning Features

## Scope

Phase ini menambahkan fitur AI secara **modular**: **AI Question Generator** dan **AI Learning Recommendation**. Kunci desain: abstraksi provider yang dapat diganti, mock provider untuk development/test, validasi ketat atas output AI, alur review guru tanpa auto-publish, API key hanya di server, plus error handling + rate limiting.

## Arsitektur

```
packages/ai                        (PURE — no Prisma/Next; dep: quiz-engine)
  ├─ types.ts          AiProvider interface + request/response contracts
  ├─ mock-provider.ts  MockAiProvider (interface identik, deterministik)
  ├─ validate-output.ts  validasi output AI -> definisi authoring engine
  ├─ rate-limiter.ts   fixed-window limiter (injectable clock)
  └─ errors.ts         AiError (PROVIDER_UNAVAILABLE/TIMEOUT, INVALID_AI_OUTPUT, RATE_LIMITED)

apps/web/src/server/ai             (adapter + AUTHZ + error mapping)
  ├─ ai.provider.ts    pemilihan provider server-only + limiter (dari config)
  └─ ai.service.ts     generate/validate/preview, recommend, map AiError->AppError
```

Provider dipilih di server dari `@belajargratis/config` (`AI_PROVIDER`, default `mock`). Semua caller berbicara ke `AiProvider` — mengganti provider tidak menyentuh caller.

## AI Question Generator

Guru memasukkan subject, topic, grade, difficulty, number of questions, question types, learning objective. AI menghasilkan question, options, correct answer, explanation, difficulty, learning objective.

Alur: `POST /api/v1/ai/questions/generate` (permission `ai:generate:own`) → provider menghasilkan → **setiap soal divalidasi** (`validateGeneratedQuestion`) → dikembalikan sebagai **preview** (definisi authoring ter-normalisasi engine). Guru dapat **preview, edit, regenerate** (panggil lagi), **accept**, atau **reject** di klien.

**AI tidak pernah mempublikasikan soal.** Endpoint generate hanya mengembalikan preview; tidak ada dependensi persistence di jalur generate. **Accept** = aksi eksplisit guru yang mengirim soal (mungkin sudah diedit) ke endpoint bank soal yang sudah ada `POST /api/v1/question-bank` — di sana soal divalidasi ulang oleh engine, disimpan sebagai milik guru, dan tetap `DRAFT`/tidak terpublikasi sampai guru memasukkannya ke quiz.

### Validasi output AI

Output AhI adalah **untrusted**. `validate-output.ts` menolak bentuk yang cacat (prompt/explanation kosong, difficulty invalid, tipe tak didukung) lalu **menjalankan ulang** melalui `validateAuthoring` milik quiz-engine. Jadi soal yang diterima terbukti dapat di-score oleh aturan yang sama persis dengan soal buatan tangan. Tipe yang didukung generator: MULTIPLE_CHOICE, MULTIPLE_SELECT, TRUE_FALSE, SHORT_ANSWER, NUMERIC.

## AI Learning Recommendation

`GET /api/v1/ai/recommendations` (permission `ai:recommend:self`). Sinyal dibangun dari **data nyata** learner (quiz answers → akurasi & topic mastery, wrong answers, lesson completion) via analytics repository, lalu provider mengembalikan rekomendasi: topic review, practice questions, lesson recommendation, difficulty recommendation. Student hanya boleh meminta untuk dirinya sendiri (ditegakkan di service).

## Provider abstraction, keys, mock

- `AiProvider` = `{ name, generateQuestions, recommend }`. Provider nyata (mis. OpenAI) cukup mengimplementasikan interface ini.
- **API key tidak pernah di frontend.** Tidak ada `NEXT_PUBLIC_*` untuk AI. Key dibaca hanya di server via `getServerEnv()` (`AI_API_KEY`), dan provider dikonstruksi di server (`ai.provider.ts`).
- **Mock provider** dipakai bila `AI_PROVIDER=mock` (default) — tidak butuh key, deterministik, dan outputnya lolos validasi + engine, sehingga pipeline generate→validate→review dapat diuji offline. Bila provider nyata dipilih tanpa key, sistem fallback ke mock (didokumentasikan) alih-alih crash.

## Error handling & rate limiting

- **Rate limiting**: fixed-window per-user (`AI_RATE_LIMIT_PER_MINUTE`, default 10/menit), key `generate:<userId>` / `recommend:<userId>`. Melebihi kuota → `AiError RATE_LIMITED` → HTTP **429** dengan hint retry-after. (Catatan: limiter in-memory per-proses; deployment multi-instance memindahkannya ke store bersama — interface tetap sama.)
- **Error mapping**: `INVALID_AI_OUTPUT` → **502**; `PROVIDER_UNAVAILABLE`/`PROVIDER_TIMEOUT` → **503**; semuanya pesan aman yang tidak membocorkan internal.

## Testing

- **`packages/ai`** (22 tes): validasi output (terima MC/TF/NUMERIC valid + normalisasi, tolak non-objek/tipe tak didukung/prompt kosong/explanation hilang/difficulty buruk/opsi benar tak ada/numeric non-angka/batch kosong), mock provider (interface, jumlah & siklus tipe, output lolos validasi, deterministik, rekomendasi), rate limiter (batas, retry-after, reset window, key independen).
- **`apps/web/src/server/ai`** (6 tes): generate mengembalikan preview & **tidak** publish, rate-limit → 429, output invalid → 502, provider outage → 503, rekomendasi dibangun dari sinyal nyata, student tak boleh minta untuk student lain.

Total suite: 36 → 40 file, 340 → **368** tes (+28), tanpa regresi.

## Catatan

Provider nyata (OpenAI dll.) sengaja belum di-wire; branch `AI_PROVIDER=openai` saat ini fallback ke mock sampai adapter HTTP ditambahkan (mudah karena interface sudah tetap). UI review guru (preview/edit/regenerate/accept/reject) adalah lapisan presentasi di atas endpoint ini dan menjadi langkah phase berikutnya.
