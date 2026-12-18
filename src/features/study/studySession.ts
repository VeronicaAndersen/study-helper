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

// Stored shape adds the current card's id so the position survives
// questions being inserted or reordered in a deck.
type StoredStudy = SavedStudy & { currentCardId?: string };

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

// Saves made before card ids were stored hold only a numeric index into the
// deck as it was then. Map that index over the deck without the cards added
// since, so the session resumes on the same card.
function resolveLegacyIndex(
  savedIndex: number,
  cards: readonly Flashcard[],
  addedCardIds: readonly string[],
): number {
  const legacyCards = cards.filter((card) => !addedCardIds.includes(card.id));
  if (legacyCards.length === 0) return 0;
  const legacyCard =
    legacyCards[Math.max(0, Math.min(savedIndex, legacyCards.length - 1))];
  return cards.indexOf(legacyCard);
}

export function readSavedStudy(
  cards: readonly Flashcard[] = flashcards,
  storageKey = STORAGE_KEY,
  cardIdsAddedAfterIndexSaves: readonly string[] = [],
): SavedStudy {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<StoredStudy>;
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
      const savedCardIndex = cards.findIndex(
        (card) => card.id === parsed.currentCardId,
      );
      const currentIndex =
        savedCardIndex >= 0
          ? savedCardIndex
          : typeof parsed.currentIndex === "number" &&
              Number.isInteger(parsed.currentIndex)
            ? resolveLegacyIndex(
                parsed.currentIndex,
                cards,
                // A save that has a card id already indexes the current deck;
                // only saves from before ids were stored need the mapping.
                parsed.currentCardId === undefined
                  ? cardIdsAddedAfterIndexSaves
                  : [],
              )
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

export function writeSavedStudy(
  study: SavedStudy,
  cards: readonly Flashcard[] = flashcards,
  storageKey = STORAGE_KEY,
): void {
  const stored: StoredStudy = {
    ...study,
    currentCardId: cards[study.currentIndex]?.id,
  };
  localStorage.setItem(storageKey, JSON.stringify(stored));
}
