-- CreateIndex
CREATE INDEX "lesson_progress_studentId_completed_idx" ON "lesson_progress"("studentId", "completed");

-- CreateIndex
CREATE INDEX "submissions_submittedAt_idx" ON "submissions"("submittedAt");

-- CreateIndex
CREATE INDEX "quiz_attempts_quizId_status_idx" ON "quiz_attempts"("quizId", "status");

-- CreateIndex
CREATE INDEX "quiz_attempts_studentId_status_idx" ON "quiz_attempts"("studentId", "status");

-- CreateIndex
CREATE INDEX "quiz_attempts_submittedAt_idx" ON "quiz_attempts"("submittedAt");

