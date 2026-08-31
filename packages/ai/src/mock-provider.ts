import type { QuestionType } from "@belajargratis/quiz-engine";

import type {
  AiProvider,
  GenerateQuestionsRequest,
  GenerateQuestionsResult,
  GeneratedQuestion,
  Recommendation,
  RecommendationResult,
  RecommendationSignals,
} from "./types";
import { AI_GENERATABLE_TYPES } from "./types";

/**
 * Deterministic mock AI provider used in development/tests when no real provider
 * is configured. It implements the SAME {@link AiProvider} interface as a real
 * provider, so callers never change. Output is structurally valid and passes
 * {@link validateGeneratedQuestion} + engine authoring validation, which makes
 * the whole generate -> validate -> review pipeline testable offline.
 */
export class MockAiProvider implements AiProvider {
  readonly name = "mock";

  async generateQuestions(request: GenerateQuestionsRequest): Promise<GenerateQuestionsResult> {
    const requestedTypes = request.questionTypes.filter((type) =>
      AI_GENERATABLE_TYPES.includes(type),
    );
    const types =
      requestedTypes.length > 0 ? requestedTypes : (["MULTIPLE_CHOICE"] as QuestionType[]);

    const questions: GeneratedQuestion[] = [];
    for (let index = 0; index < request.numberOfQuestions; index += 1) {
      const type = types[index % types.length] as QuestionType;
      questions.push(this.buildQuestion(type, request, index));
    }

    return { provider: this.name, questions };
  }

  async recommend(signals: RecommendationSignals): Promise<RecommendationResult> {
    const recommendations: Recommendation[] = [];

    for (const topic of signals.weakTopics.slice(0, 2)) {
      recommendations.push({
        detail: `Skormu pada topik "${topic.topicName}" baru ${topic.accuracy}%. Ulangi materinya sebelum lanjut.`,
        kind: "TOPIC_REVIEW",
        target: topic.topicName,
        title: `Tinjau ulang: ${topic.topicName}`,
      });
      recommendations.push({
        detail: `Latih soal tambahan untuk "${topic.topicName}" agar pemahamanmu lebih kuat.`,
        kind: "PRACTICE_QUESTIONS",
        target: topic.topicName,
        title: `Latihan soal: ${topic.topicName}`,
      });
    }

    if (signals.lessonCompletionRate < 60) {
      recommendations.push({
        detail: `Penyelesaian lesson-mu ${signals.lessonCompletionRate}%. Selesaikan lesson yang tertunda untuk menutup celah.`,
        kind: "LESSON",
        title: "Selesaikan lesson yang tertunda",
      });
    }

    recommendations.push({
      detail:
        signals.accuracy >= 80
          ? "Akurasimu tinggi — coba tingkatkan ke tingkat kesulitan yang lebih menantang."
          : signals.accuracy < 50
            ? "Mulai dari soal tingkat mudah untuk membangun fondasi, lalu naik bertahap."
            : "Pertahankan tingkat kesulitan saat ini sambil memperkuat topik yang lemah.",
      kind: "DIFFICULTY",
      title: "Rekomendasi tingkat kesulitan",
    });

    return { provider: this.name, recommendations };
  }

  private buildQuestion(
    type: QuestionType,
    request: GenerateQuestionsRequest,
    index: number,
  ): GeneratedQuestion {
    const base = {
      difficulty: request.difficulty,
      explanation: `Pembahasan contoh untuk ${request.topic} (soal ${index + 1}).`,
      learningObjective: request.learningObjective,
      points: 1,
    } as const;
    const prompt = `[${request.subject} · ${request.topic} · kelas ${request.grade}] Soal contoh ${index + 1}?`;

    switch (type) {
      case "MULTIPLE_SELECT":
        return {
          ...base,
          correctOptionIds: ["a", "c"],
          options: [
            { id: "a", text: "Pilihan benar A" },
            { id: "b", text: "Pilihan salah B" },
            { id: "c", text: "Pilihan benar C" },
            { id: "d", text: "Pilihan salah D" },
          ],
          prompt,
          type,
        };
      case "TRUE_FALSE":
        return { ...base, correctOptionIds: ["true"], prompt, type };
      case "SHORT_ANSWER":
        return { ...base, acceptedAnswers: [request.topic], prompt, type };
      case "NUMERIC":
        return { ...base, acceptedAnswers: [String(index + 1)], prompt, type };
      case "MULTIPLE_CHOICE":
      default:
        return {
          ...base,
          correctOptionIds: ["a"],
          options: [
            { id: "a", text: "Jawaban benar" },
            { id: "b", text: "Pengecoh 1" },
            { id: "c", text: "Pengecoh 2" },
            { id: "d", text: "Pengecoh 3" },
          ],
          prompt,
          type: "MULTIPLE_CHOICE",
        };
    }
  }
}
