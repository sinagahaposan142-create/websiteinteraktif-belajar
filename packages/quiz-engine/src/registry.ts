/**
 * Question-type registry (strategy pattern).
 *
 * The registry maps each {@link QuestionType} to a {@link QuestionTypeHandler}.
 * The scoring driver dispatches purely through this registry — it never switches
 * on the type inline. Consequently, adding a NEW question type requires only:
 *   1. implementing a handler that conforms to QuestionTypeHandler, and
 *   2. registering it via {@link registerHandler} (or seeding it below).
 * No edit to the scoring driver is ever needed.
 */
import { EngineError } from "./errors";
import {
  fillInTheBlankHandler,
  imageChoiceHandler,
  matchingHandler,
  multipleChoiceHandler,
  multipleSelectHandler,
  numericHandler,
  orderingHandler,
  pollHandler,
  ratingHandler,
  shortAnswerHandler,
  trueFalseHandler,
} from "./handlers";
import type { QuestionType, QuestionTypeHandler } from "./types";

const registry = new Map<QuestionType, QuestionTypeHandler>();

/** Registers (or replaces) the handler for a question type. */
export function registerHandler(handler: QuestionTypeHandler): void {
  registry.set(handler.type, handler);
}

/**
 * Returns the handler for a question type, or throws EngineError with code
 * UNKNOWN_QUESTION_TYPE if none is registered.
 */
export function getHandler(type: QuestionType): QuestionTypeHandler {
  const handler = registry.get(type);
  if (handler === undefined) {
    throw new EngineError("UNKNOWN_QUESTION_TYPE", `No handler registered for type: ${type}.`);
  }
  return handler;
}

/** Returns true if a handler is registered for the given type. */
export function hasHandler(type: QuestionType): boolean {
  return registry.has(type);
}

// Seed the registry with all 11 built-in handlers.
registerHandler(multipleChoiceHandler);
registerHandler(multipleSelectHandler);
registerHandler(trueFalseHandler);
registerHandler(shortAnswerHandler);
registerHandler(fillInTheBlankHandler);
registerHandler(matchingHandler);
registerHandler(orderingHandler);
registerHandler(numericHandler);
registerHandler(imageChoiceHandler);
registerHandler(pollHandler);
registerHandler(ratingHandler);
