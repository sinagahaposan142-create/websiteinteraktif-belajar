-- CreateEnum
CREATE TYPE "LiveSessionStatus" AS ENUM ('LOBBY', 'ACTIVE', 'FINISHED');

-- CreateTable
CREATE TABLE "live_quiz_sessions" (
    "id" TEXT NOT NULL,
    "quizId" TEXT NOT NULL,
    "hostId" TEXT NOT NULL,
    "pin" TEXT NOT NULL,
    "status" "LiveSessionStatus" NOT NULL DEFAULT 'LOBBY',
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "live_quiz_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_quiz_participants" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT,
    "nickname" TEXT NOT NULL,
    "finalScore" INTEGER NOT NULL DEFAULT 0,
    "finalRank" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "live_quiz_participants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "live_quiz_sessions_quizId_idx" ON "live_quiz_sessions"("quizId");

-- CreateIndex
CREATE INDEX "live_quiz_sessions_hostId_idx" ON "live_quiz_sessions"("hostId");

-- CreateIndex
CREATE INDEX "live_quiz_sessions_status_idx" ON "live_quiz_sessions"("status");

-- CreateIndex
CREATE INDEX "live_quiz_sessions_pin_idx" ON "live_quiz_sessions"("pin");

-- CreateIndex
CREATE INDEX "live_quiz_participants_sessionId_idx" ON "live_quiz_participants"("sessionId");

-- CreateIndex
CREATE INDEX "live_quiz_participants_userId_idx" ON "live_quiz_participants"("userId");

-- AddForeignKey
ALTER TABLE "live_quiz_sessions" ADD CONSTRAINT "live_quiz_sessions_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_quiz_sessions" ADD CONSTRAINT "live_quiz_sessions_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_quiz_participants" ADD CONSTRAINT "live_quiz_participants_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "live_quiz_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_quiz_participants" ADD CONSTRAINT "live_quiz_participants_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

