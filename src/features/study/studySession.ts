import { flashcards, type Flashcard } from "./gh300Deck";

export type ReviewState = Record<string, "learned" | "practice">;
export type StudyMode = "flashcards" | "quiz";
export type Attempt = {
  id: string;
  correct: boolean;
  at: number;
  mode: StudyMode;
};
export type SavedStudy = {
  currentIndex: number;
  review: ReviewState;
  skipped: string[];
  mode: StudyMode;
  attempts: Attempt[];
};

/** Upper bound on stored attempts per deck; only the newest are kept. */
export const MAX_ATTEMPTS = 1000;

export const STORAGE_KEY = "fieldnotes-study-session";

export function getQuestionTopic(card: Flashcard): string | undefined {
  return card.question.match(/^([A-Z]\d+)Q\d+\./)?.[1];
}

export function isAnswerCorrect(
  card: Flashcard,
  selections: readonly string[],
): boolean {
  return (
    selections.length === card.answers.length &&
    card.answers.every((answer) => selections.includes(answer))
  );
}

export function appendAttempt(
  attempts: readonly Attempt[],
  attempt: Attempt,
): Attempt[] {
  return [...attempts, attempt].slice(-MAX_ATTEMPTS);
}

function parseAttempts(value: unknown, cards: readonly Flashcard[]): Attempt[] {
  if (!Array.isArray(value)) return [];
  const cardIds = new Set(cards.map((card) => card.id));
  const attempts: Attempt[] = [];
  for (const entry of value as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const { id, correct, at, mode } = entry as Record<string, unknown>;
    if (
      typeof id === "string" &&
      cardIds.has(id) &&
      typeof correct === "boolean" &&
      typeof at === "number" &&
      Number.isFinite(at) &&
      (mode === "flashcards" || mode === "quiz")
    ) {
      attempts.push({ id, correct, at, mode });
    }
  }
  return attempts.slice(-MAX_ATTEMPTS);
}

export function shuffle<T>(items: readonly T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex],
      shuffled[index],
    ];
  }
  return shuffled;
}

export function readSavedStudy(
  cards: readonly Flashcard[] = flashcards,
  storageKey = STORAGE_KEY,
): SavedStudy {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<SavedStudy>;
      const review = Object.fromEntries(
        Object.entries(parsed.review ?? {}).filter(
          ([id, status]) =>
            cards.some((card) => card.id === id) &&
            (status === "learned" || status === "practice"),
        ),
      ) as ReviewState;
      const skipped = Array.isArray(parsed.skipped)
        ? [
            ...new Set(
              parsed.skipped.filter(
                (id) =>
                  typeof id === "string" &&
                  cards.some((card) => card.id === id) &&
                  review[id] === undefined,
              ),
            ),
          ]
        : [];
      const currentIndex =
        typeof parsed.currentIndex === "number" &&
        Number.isInteger(parsed.currentIndex)
          ? Math.max(0, Math.min(parsed.currentIndex, cards.length - 1))
          : 0;
      return {
        currentIndex,
        review,
        skipped,
        mode: parsed.mode === "quiz" ? "quiz" : "flashcards",
        attempts: parseAttempts(parsed.attempts, cards),
      };
    }
  } catch {
    // Start with a fresh session if saved browser data is unavailable.
  }
  return {
    currentIndex: 0,
    review: {},
    skipped: [],
    mode: "flashcards",
    attempts: [],
  };
}
