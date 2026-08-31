/**
 * Game-PIN generation.
 *
 * A PIN is a fixed-length numeric string (default 6 digits) that maps a joining
 * player to an in-memory session. Generation is pure and injectable: the caller
 * supplies both the randomness source and a predicate reporting whether a
 * candidate PIN is already in use, so uniqueness can be enforced against a live
 * session map without this module knowing anything about that map.
 */
const DEFAULT_PIN_LENGTH = 6;
const MAX_ATTEMPTS = 10_000;

export interface GeneratePinOptions {
  /** Reports whether a candidate PIN is already taken by an active session. */
  readonly isTaken: (pin: string) => boolean;
  readonly length?: number;
  /** Returns a random integer in [0, max). Defaults to a Math.random source. */
  readonly randomInt?: (max: number) => number;
}

function defaultRandomInt(max: number): number {
  return Math.floor(Math.random() * max);
}

/** Builds a single random numeric PIN of the given length (zero-padded). */
export function randomPin(length = DEFAULT_PIN_LENGTH, randomInt = defaultRandomInt): string {
  let pin = "";
  for (let i = 0; i < length; i += 1) {
    pin += String(randomInt(10));
  }
  return pin;
}

/**
 * Generates a PIN not currently taken. Throws when a free PIN cannot be found
 * within a bounded number of attempts (the session space is exhausted), which
 * is a real signal rather than an infinite loop.
 */
export function generateUniquePin(options: GeneratePinOptions): string {
  const length = options.length ?? DEFAULT_PIN_LENGTH;
  const randomInt = options.randomInt ?? defaultRandomInt;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const candidate = randomPin(length, randomInt);
    if (!options.isTaken(candidate)) {
      return candidate;
    }
  }
  throw new Error("Unable to allocate a unique game PIN; the session space is exhausted.");
}
