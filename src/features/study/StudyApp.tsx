import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Layers,
  ListChecks,
  RotateCcw,
} from "lucide-react";
import { ThemeToggle } from "../theme/ThemeToggle";
import { CategoryProgress } from "./CategoryProgress";
import { ai103Cards } from "./ai103Deck";
import {
  cardBelongsToDomain,
  getExamBlueprint,
  type ExamId,
} from "./examDomains";
import { flashcards as gh300Cards, type Flashcard } from "./gh300Deck";
import { gh600CardIdsAddedAfterIndexSaves, gh600Cards } from "./gh600Deck";
import { QuizQuestion } from "./QuizQuestion";
import { ReadinessSummary } from "./ReadinessSummary";
import {
  appendAttempt,
  isAnswerCorrect,
  readSavedStudy,
  writeSavedStudy,
  shuffle,
  STORAGE_KEY,
  type SavedStudy,
  type StudyMode,
} from "./studySession";

const AI103_STORAGE_KEY = `${STORAGE_KEY}-ai-103-v2`;
const LEGACY_AI103_STORAGE_KEY = `${STORAGE_KEY}-ai-103`;

type DeckId = "gh-300" | "ai-103" | "gh-600";

const decks: Record<
  DeckId,
  {
    examId: ExamId;
    cards: Flashcard[];
    storageKey: string;
    cardIdsAddedAfterIndexSaves?: readonly string[];
  }
> = {
  "gh-300": { examId: "GH-300", cards: gh300Cards, storageKey: STORAGE_KEY },
  "ai-103": {
    examId: "AI-103",
    cards: ai103Cards,
    storageKey: AI103_STORAGE_KEY,
  },
  "gh-600": {
    examId: "GH-600",
    cards: gh600Cards,
    storageKey: `${STORAGE_KEY}-gh-600`,
    cardIdsAddedAfterIndexSaves: gh600CardIdsAddedAfterIndexSaves,
  },
};

function isDeckId(value: string | null): value is DeckId {
  // Own keys only: `in` would also accept inherited names like "constructor".
  return value !== null && Object.prototype.hasOwnProperty.call(decks, value);
}

function hasLegacyAI103Progress() {
  try {
    return localStorage.getItem(LEGACY_AI103_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export default function App() {
  const [selectedDeckId, setSelectedDeckId] = useState<DeckId>(() => {
    try {
      const saved = localStorage.getItem("fieldnotes-selected-deck");
      return isDeckId(saved) ? saved : "gh-300";
    } catch {
      return "gh-300";
    }
  });
  const {
    cards: flashcards,
    storageKey: studyStorageKey,
    examId: examLabel,
    cardIdsAddedAfterIndexSaves,
  } = decks[selectedDeckId];
  const examBlueprint = getExamBlueprint(examLabel);
  const studyDomains = examBlueprint.domains;
  const [study, setStudy] = useState(() =>
    readSavedStudy(flashcards, studyStorageKey, cardIdsAddedAfterIndexSaves),
  );
  const [hasPreviousAI103Progress, setHasPreviousAI103Progress] = useState(
    () => selectedDeckId === "ai-103" && hasLegacyAI103Progress(),
  );
  const studyByDeck = useRef<Partial<Record<DeckId, SavedStudy>>>({});
  const { currentIndex, review, skipped, mode } = study;
  const [quizSelections, setQuizSelections] = useState<string[]>([]);
  const [isRevealed, setIsRevealed] = useState(false);
  const [isRevisitListOpen, setIsRevisitListOpen] = useState(false);
  const [isRevisitMode, setIsRevisitMode] = useState(false);
  const [revisitCardIds, setRevisitCardIds] = useState<string[]>([]);
  const [quizCategory, setQuizCategory] = useState<string | null>(null);
  const quizDomain = studyDomains.find((domain) => domain.id === quizCategory);
  const [quizOrderIds, setQuizOrderIds] = useState<string[]>(() => {
    if (study.mode !== "quiz") return [];
    const shuffledIds = shuffle(flashcards.map((card) => card.id));
    const currentId = flashcards[study.currentIndex]?.id;
    const currentPosition = shuffledIds.indexOf(currentId);
    return currentPosition > 0
      ? [
          ...shuffledIds.slice(currentPosition),
          ...shuffledIds.slice(0, currentPosition),
        ]
      : shuffledIds;
  });
  const [quizChoiceOrders, setQuizChoiceOrders] = useState<
    Record<string, string[]>
  >(() =>
    study.mode === "quiz"
      ? Object.fromEntries(
          flashcards.map((card) => [card.id, shuffle(card.choices)]),
        )
      : {},
  );
  const [quizResults, setQuizResults] = useState<Record<string, boolean>>({});
  const [quizSkippedIds, setQuizSkippedIds] = useState<string[]>([]);
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [isQuizComplete, setIsQuizComplete] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const pointerStart = useRef<number | null>(null);
  const suppressCardClick = useRef(false);
  const studyHeadingRef = useRef<HTMLHeadingElement>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const activeCard = flashcards[currentIndex];
  const studyDeck = useMemo(
    () =>
      isRevisitMode
        ? revisitCardIds.flatMap((id) => {
            const card = flashcards.find((item) => item.id === id);
            return card ? [card] : [];
          })
        : mode === "quiz" && quizOrderIds.length > 0
          ? quizOrderIds.flatMap((id) => {
              const card = flashcards.find((item) => item.id === id);
              return card ? [card] : [];
            })
          : quizCategory
            ? flashcards.filter(
                (card) =>
                  quizDomain !== undefined &&
                  cardBelongsToDomain(card, quizDomain),
              )
            : flashcards,
    [
      flashcards,
      isRevisitMode,
      mode,
      quizCategory,
      quizDomain,
      quizOrderIds,
      revisitCardIds,
    ],
  );
  const deckPosition = studyDeck.findIndex((card) => card.id === activeCard.id);
  useEffect(() => {
    if (focusRequest > 0) studyHeadingRef.current?.focus();
  }, [focusRequest]);
  useEffect(() => {
    try {
      writeSavedStudy(study, flashcards, studyStorageKey);
    } catch {
      // Keep studying in memory if browser storage is unavailable.
    }
  }, [study, flashcards, studyStorageKey]);

  const learnedCount = Object.values(review).filter(
    (status) => status === "learned",
  ).length;
  const practiceCount = Object.values(review).filter(
    (status) => status === "practice",
  ).length;
  const reviewedCount = Object.keys(review).length;
  const progress = ((reviewedCount + skipped.length) / flashcards.length) * 100;
  const quizAnsweredCount = Object.keys(quizResults).length;
  const quizAttemptedCount = quizAnsweredCount + quizSkippedIds.length;
  const quizRemainingCount = Math.max(0, studyDeck.length - quizAttemptedCount);
  const quizCorrectCount = Object.values(quizResults).filter(Boolean).length;
  const activeQuizChoices =
    quizChoiceOrders[activeCard.id] ?? activeCard.choices;

  const advanceCard = useCallback(() => {
    if (studyDeck.length === 0) return;
    if (mode === "quiz" && deckPosition === studyDeck.length - 1) {
      setIsQuizComplete(true);
      return;
    }
    const nextCard = studyDeck[(deckPosition + 1) % studyDeck.length];
    setStudy((current) => ({
      ...current,
      currentIndex: flashcards.findIndex((card) => card.id === nextCard.id),
    }));
    setQuizSelections([]);
    setQuizSubmitted(false);
    setIsRevealed(false);
    setDragOffset(0);
  }, [deckPosition, flashcards, mode, studyDeck]);

  const moveCard = useCallback(
    (direction: "learned" | "practice") => {
      const at = Date.now();
      setStudy((current) => ({
        ...current,
        review: { ...current.review, [activeCard.id]: direction },
        skipped: current.skipped.filter((id) => id !== activeCard.id),
        attempts: appendAttempt(current.attempts, {
          id: activeCard.id,
          correct: direction === "learned",
          at,
          mode: "flashcards",
        }),
      }));
      advanceCard();
    },
    [activeCard.id, advanceCard],
  );

  function changeMode(nextMode: StudyMode) {
    if (nextMode === "quiz") {
      startQuiz(flashcards, null);
      return;
    }
    setStudy((current) => ({ ...current, mode: nextMode }));
    setQuizCategory(null);
    setQuizOrderIds([]);
    setQuizResults({});
    setQuizSkippedIds([]);
    setIsQuizComplete(false);
    setQuizSelections([]);
    setIsRevealed(false);
  }

  function changeDeck(nextDeckId: DeckId) {
    if (nextDeckId === selectedDeckId) return;
    studyByDeck.current[selectedDeckId] = study;
    const {
      cards: nextCards,
      storageKey: nextStorageKey,
      cardIdsAddedAfterIndexSaves: nextAddedCardIds,
    } = decks[nextDeckId];
    const nextStudy =
      studyByDeck.current[nextDeckId] ??
      readSavedStudy(nextCards, nextStorageKey, nextAddedCardIds);
    const nextQuizOrder =
      nextStudy.mode === "quiz"
        ? (() => {
            const shuffledIds = shuffle(nextCards.map((card) => card.id));
            const currentId = nextCards[nextStudy.currentIndex]?.id;
            const currentPosition = shuffledIds.indexOf(currentId);
            return currentPosition > 0
              ? [
                  ...shuffledIds.slice(currentPosition),
                  ...shuffledIds.slice(0, currentPosition),
                ]
              : shuffledIds;
          })()
        : [];
    setSelectedDeckId(nextDeckId);
    setHasPreviousAI103Progress(
      nextDeckId === "ai-103" && hasLegacyAI103Progress(),
    );
    try {
      localStorage.setItem("fieldnotes-selected-deck", nextDeckId);
    } catch {
      // Keep switching decks if the preference cannot be saved.
    }
    setStudy(nextStudy);
    setQuizOrderIds(nextQuizOrder);
    setQuizChoiceOrders(
      nextStudy.mode === "quiz"
        ? Object.fromEntries(
            nextCards.map((card) => [card.id, shuffle(card.choices)]),
          )
        : {},
    );
    setQuizCategory(null);
    setQuizResults({});
    setQuizSkippedIds([]);
    setQuizSubmitted(false);
    setIsQuizComplete(false);
    setQuizSelections([]);
    setIsRevealed(false);
    setIsRevisitMode(false);
    setRevisitCardIds([]);
    setDragOffset(0);
  }

  function resetQuizSession() {
    setQuizResults({});
    setQuizSkippedIds([]);
    setIsQuizComplete(false);
  }

  function viewRevisitCard(index: number) {
    const ids = flashcards
      .filter((card) => review[card.id] === "practice")
      .map((card) => card.id);
    setRevisitCardIds(ids);
    setIsRevisitMode(true);
    resetQuizSession();
    setStudy((current) => ({
      ...current,
      currentIndex: index,
      mode: "flashcards",
    }));
    setFocusRequest((request) => request + 1);
    setQuizSelections([]);
    setQuizSubmitted(false);
    setIsRevealed(false);
    setDragOffset(0);
    setIsRevisitListOpen(false);
  }

  function viewStudyCard(index: number) {
    setIsRevisitMode(false);
    setRevisitCardIds([]);
    setQuizCategory(null);
    setQuizOrderIds([]);
    resetQuizSession();
    setStudy((current) => ({
      ...current,
      currentIndex: index,
      mode: "flashcards",
    }));
    setFocusRequest((request) => request + 1);
    setQuizSelections([]);
    setQuizSubmitted(false);
    setIsRevealed(false);
    setDragOffset(0);
    document
      .getElementById("study")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function startQuiz(cards: typeof flashcards, category: string | null) {
    if (cards.length === 0) return;
    const shuffledCards = shuffle(cards);
    const choiceOrders = Object.fromEntries(
      shuffledCards.map((card) => [card.id, shuffle(card.choices)]),
    );
    setIsRevisitMode(false);
    setRevisitCardIds([]);
    setQuizCategory(category);
    setQuizOrderIds(shuffledCards.map((card) => card.id));
    setQuizChoiceOrders(choiceOrders);
    setQuizResults({});
    setQuizSkippedIds([]);
    setQuizSubmitted(false);
    setIsQuizComplete(false);
    setStudy((current) => ({
      ...current,
      currentIndex: flashcards.findIndex(
        (card) => card.id === shuffledCards[0].id,
      ),
      mode: "quiz",
    }));
    setQuizSelections([]);
    setIsRevealed(false);
    setDragOffset(0);
    document
      .getElementById("study")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function startCategoryQuiz(domainId: string) {
    const domain = studyDomains.find((item) => item.id === domainId);
    if (!domain) return;
    const domainCards = flashcards.filter((card) =>
      cardBelongsToDomain(card, domain),
    );
    startQuiz(domainCards, domain.id);
  }

  function submitQuizAnswer(selections: string[]) {
    const isCorrect = isAnswerCorrect(activeCard, selections);
    setQuizSelections(selections);
    setQuizSubmitted(true);
    setQuizResults((current) => ({ ...current, [activeCard.id]: isCorrect }));
    const at = Date.now();
    setStudy((current) => ({
      ...current,
      review: {
        ...current.review,
        [activeCard.id]: isCorrect ? "learned" : "practice",
      },
      skipped: current.skipped.filter((id) => id !== activeCard.id),
      attempts: appendAttempt(current.attempts, {
        id: activeCard.id,
        correct: isCorrect,
        at,
        mode: "quiz",
      }),
    }));
  }

  function skipQuizQuestion() {
    setQuizSkippedIds((current) =>
      current.includes(activeCard.id) ? current : [...current, activeCard.id],
    );
    setStudy((current) => ({
      ...current,
      review: Object.fromEntries(
        Object.entries(current.review).filter(([id]) => id !== activeCard.id),
      ),
      skipped: current.skipped.includes(activeCard.id)
        ? current.skipped
        : [...current.skipped, activeCard.id],
    }));
    advanceCard();
  }

  function selectQuizChoice(choice: string) {
    if (quizSubmitted) return;
    if (activeCard.answers.length === 1) {
      submitQuizAnswer([choice]);
      return;
    }
    const nextSelections = quizSelections.includes(choice)
      ? quizSelections.filter((selected) => selected !== choice)
      : [...quizSelections, choice];
    setQuizSelections(nextSelections);
  }

  function resetSession() {
    setStudy((current) => ({
      currentIndex: 0,
      review: {},
      skipped: [],
      mode: current.mode,
      attempts: [],
    }));
    setIsRevisitMode(false);
    setRevisitCardIds([]);
    setQuizCategory(null);
    setIsRevisitListOpen(false);
    setQuizSelections([]);
    setQuizSubmitted(false);
    setQuizResults({});
    setQuizSkippedIds([]);
    setIsQuizComplete(false);
    setIsRevealed(false);
    if (mode === "quiz") {
      startQuiz(flashcards, null);
    } else {
      setQuizOrderIds([]);
      setQuizChoiceOrders({});
    }
  }

  function toggleFlashcard(
    event: React.MouseEvent<HTMLElement> | React.KeyboardEvent<HTMLElement>,
  ) {
    if (mode !== "flashcards") return;
    if ("key" in event) {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
    } else if (suppressCardClick.current) {
      suppressCardClick.current = false;
      return;
    }
    setIsRevealed((current) => !current);
  }

  function onPointerDown(event: React.PointerEvent<HTMLElement>) {
    suppressCardClick.current = false;
    if (!isRevealed || mode !== "flashcards") return;
    if (event.target instanceof HTMLElement && event.target.closest("button"))
      return;
    pointerStart.current = event.clientX;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: React.PointerEvent<HTMLElement>) {
    if (pointerStart.current === null) return;
    if (Math.abs(event.clientX - pointerStart.current) > 10)
      suppressCardClick.current = true;
    setDragOffset(
      Math.max(-150, Math.min(150, event.clientX - pointerStart.current)),
    );
  }

  function onPointerUp() {
    if (pointerStart.current === null) return;
    if (dragOffset > 85) moveCard("learned");
    else if (dragOffset < -85) moveCard("practice");
    else setDragOffset(0);
    pointerStart.current = null;
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat) return;
      if (mode === "flashcards" && event.key === "ArrowRight" && isRevealed)
        moveCard("learned");
      if (mode === "flashcards" && event.key === "ArrowLeft")
        moveCard("practice");
      if (event.key === "Escape") setIsRevealed(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isRevealed, mode, moveCard]);

  const activeStatus = review[activeCard.id];
  const tape =
    mode === "flashcards" && dragOffset > 24
      ? "learned"
      : mode === "flashcards" && dragOffset < -24
        ? "revisit"
        : activeStatus === "learned"
          ? "learned"
          : activeStatus === "practice"
            ? "revisit"
            : null;
  const sessionSegments = [
    { key: "learned", count: learnedCount, className: "bg-accent" },
    { key: "revisit", count: practiceCount, className: "bg-flag" },
    { key: "skipped", count: skipped.length, className: "bg-line-strong" },
  ];

  return (
    <main className="relative mx-auto min-h-screen max-w-[1180px] px-10 max-[960px]:px-6 max-[720px]:px-4">
      <header className="sticky top-0 z-20 -mx-10 flex h-16 items-center justify-between gap-3 glass-bar px-10 max-[960px]:-mx-6 max-[960px]:px-6 max-[720px]:-mx-4 max-[720px]:h-14 max-[720px]:px-4">
        <a
          className="min-w-0 font-display text-[22px] font-bold leading-none tracking-[-0.02em] text-ink no-underline [overflow-wrap:anywhere] max-[720px]:text-[17px]"
          href="#study"
        >
          Certificate
          <wbr />
          Studys
        </a>
        <div className="flex shrink-0 items-center gap-3 max-[720px]:gap-2">
          <label className="sr-only" htmlFor="exam-deck">
            Certification exam
          </label>
          <select
            id="exam-deck"
            className="glass min-h-10 cursor-pointer rounded-[10px] px-3 text-[15px] font-semibold text-ink"
            value={selectedDeckId}
            onChange={(event) => changeDeck(event.target.value as DeckId)}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft" || event.key === "ArrowRight")
                event.stopPropagation();
            }}
          >
            <option value="gh-300">GH-300</option>
            <option value="ai-103">AI-103</option>
            <option value="gh-600">GH-600</option>
          </select>
          <ThemeToggle />
          <button
            className="icon-action"
            onClick={resetSession}
            aria-label="Reset study session"
            title="Reset session"
          >
            <RotateCcw size={17} strokeWidth={1.8} />
          </button>
        </div>
      </header>

      {selectedDeckId === "ai-103" && hasPreviousAI103Progress && (
        <p
          className="mt-4 rounded-2xl border border-accent-line bg-accent-soft px-4 py-3 text-[15px] leading-relaxed text-ink"
          role="status"
        >
          The AI-103 question set has changed. Your previous saved session
          remains stored, but this updated set starts fresh.
        </p>
      )}

      <section
        className="my-12 grid scroll-mt-[72px] grid-cols-[250px_minmax(0,1fr)] items-start gap-14 max-[960px]:grid-cols-[210px_minmax(0,1fr)] max-[960px]:gap-8 max-[720px]:my-6 max-[720px]:flex max-[720px]:scroll-mt-16 max-[720px]:flex-col max-[720px]:gap-6"
        id="study"
      >
        <aside
          className="pt-2 max-[720px]:w-full max-[720px]:pt-0"
          aria-label="Study progress"
        >
          <h1 className="text-[56px] font-extrabold leading-none tracking-[-0.035em] max-[960px]:text-[44px] max-[720px]:text-[36px]">
            {examLabel}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            Practice questions for the {examLabel} certification exam.
          </p>

          <div className="mt-8 border-t border-line pt-5 max-[720px]:mt-4 max-[720px]:pt-4">
            <p className="flex items-baseline justify-between text-[15px]">
              <span className="font-semibold">Session progress</span>
              <span className="tabular-nums text-muted">
                {reviewedCount + skipped.length} of {flashcards.length}
              </span>
            </p>
            <div
              className="mt-3 flex h-3 overflow-hidden rounded-sm bg-track"
              role="progressbar"
              aria-label="Session progress"
              aria-valuenow={Math.round(progress)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              {sessionSegments.map(
                ({ key, count, className }) =>
                  count > 0 && (
                    <span
                      key={key}
                      className={`block h-full transition-[width] duration-300 ${className}`}
                      style={{ width: `${(count / flashcards.length) * 100}%` }}
                    />
                  ),
              )}
            </div>
            <ul className="mt-4 flex list-none flex-col gap-1 p-0 text-[15px] max-[720px]:flex-row max-[720px]:flex-wrap max-[720px]:gap-x-5">
              <li className="flex min-h-11 items-center gap-2">
                <span
                  className="size-3 rounded-sm bg-accent"
                  aria-hidden="true"
                />
                {learnedCount} learned
              </li>
              <li>
                <button
                  className="flex min-h-11 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left text-ink hover:underline"
                  type="button"
                  aria-expanded={isRevisitListOpen}
                  aria-controls="revisit-card-list"
                  onClick={() => setIsRevisitListOpen((open) => !open)}
                >
                  <span
                    className="size-3 rounded-sm bg-flag"
                    aria-hidden="true"
                  />
                  {practiceCount} to revisit
                  <ChevronDown
                    className={`text-muted transition-transform ${isRevisitListOpen ? "rotate-180" : ""}`}
                    size={14}
                    aria-hidden="true"
                  />
                </button>
              </li>
              {skipped.length > 0 && (
                <li className="flex min-h-11 items-center gap-2 text-muted">
                  <span
                    className="size-3 rounded-sm bg-line-strong"
                    aria-hidden="true"
                  />
                  {skipped.length} skipped
                </li>
              )}
            </ul>
            {isRevisitListOpen && (
              <div
                id="revisit-card-list"
                className="mt-2 max-h-[240px] overflow-y-auto border-y border-line"
                aria-label="Cards to revisit"
              >
                {practiceCount === 0 ? (
                  <p className="my-3 text-[14px] text-muted">
                    No cards to revisit yet. Swipe a card left to flag it.
                  </p>
                ) : (
                  flashcards.map(
                    (card, index) =>
                      review[card.id] === "practice" && (
                        <button
                          className="flex w-full cursor-pointer flex-col items-start gap-1 border-0 border-b border-line bg-transparent px-1 py-3 text-left last:border-b-0 hover:bg-hover"
                          key={card.id}
                          type="button"
                          onClick={() => viewRevisitCard(index)}
                        >
                          <span className="text-[13px] font-semibold text-flag-ink">
                            {card.subject}
                          </span>
                          <span className="text-[14px] leading-snug text-ink">
                            {card.question}
                          </span>
                        </button>
                      ),
                  )
                )}
              </div>
            )}
          </div>
        </aside>

        <section className="w-full min-w-0" aria-label="Flashcard study area">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div
              className="glass flex w-fit rounded-[14px] p-1"
              role="tablist"
              aria-label="Study mode"
            >
              <button
                role="tab"
                aria-selected={mode === "flashcards"}
                className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-[10px] border-0 px-4 text-[15px] font-semibold transition-colors ${mode === "flashcards" ? "bg-ink text-paper" : "bg-transparent text-muted hover:text-ink"}`}
                onClick={() => changeMode("flashcards")}
              >
                <Layers size={16} aria-hidden="true" /> Flashcards
              </button>
              <button
                role="tab"
                aria-selected={mode === "quiz"}
                className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-[10px] border-0 px-4 text-[15px] font-semibold transition-colors ${mode === "quiz" ? "bg-ink text-paper" : "bg-transparent text-muted hover:text-ink"}`}
                onClick={() => changeMode("quiz")}
              >
                <ListChecks size={16} aria-hidden="true" /> Quiz
              </button>
            </div>
            {(isRevisitMode || quizCategory) && (
              <button
                className="secondary-action"
                type="button"
                onClick={() => {
                  if (quizCategory && !isRevisitMode) {
                    startQuiz(flashcards, null);
                    return;
                  }
                  setIsRevisitMode(false);
                  setRevisitCardIds([]);
                  setQuizCategory(null);
                  setQuizOrderIds([]);
                  setQuizResults({});
                  setQuizSkippedIds([]);
                  setQuizSubmitted(false);
                  setIsQuizComplete(false);
                  setQuizSelections([]);
                  setIsRevealed(false);
                }}
              >
                Back to all cards
              </button>
            )}
          </div>
          <h2
            ref={studyHeadingRef}
            tabIndex={-1}
            className="mb-5 flex flex-wrap items-baseline gap-x-3 text-[26px] font-bold tracking-[-0.02em] max-[720px]:mb-4 max-[720px]:text-[22px]"
          >
            {isRevisitMode
              ? "Revisit"
              : quizCategory
                ? `${quizDomain?.name ?? "Domain"} quiz`
                : mode === "quiz"
                  ? "Quick quiz"
                  : "Quick study"}
            <span className="font-sans text-[15px] font-normal tracking-normal text-muted tabular-nums">
              Card {deckPosition + 1} of {studyDeck.length}
            </span>
          </h2>

          {mode === "quiz" && !isQuizComplete && (
            <div className="mb-5" aria-label="Quiz progress">
              <div className="mb-2 flex justify-between text-[14px] tabular-nums text-muted">
                <span>{quizAttemptedCount} answered</span>
                <span>{quizRemainingCount} remaining</span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-sm bg-track"
                role="progressbar"
                aria-label="Quiz progress"
                aria-valuenow={Math.round(
                  (quizAttemptedCount / studyDeck.length) * 100,
                )}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <span
                  className="block h-full bg-ink transition-[width] duration-300"
                  style={{
                    width: `${(quizAttemptedCount / studyDeck.length) * 100}%`,
                  }}
                />
              </div>
            </div>
          )}

          <div
            className={`relative min-h-[405px] ${mode === "quiz" && isQuizComplete ? "hidden" : ""}`}
          >
            <article
              className={`glass-slab relative flex min-h-[405px] select-none flex-col p-8 transition-transform duration-200 max-[720px]:p-5 ${mode === "flashcards" ? "cursor-pointer" : ""}`}
              style={{
                transform: `translateX(${dragOffset}px) rotate(${dragOffset / 24}deg)`,
              }}
              onClick={toggleFlashcard}
              onKeyDown={(event) => {
                if (event.target === event.currentTarget)
                  toggleFlashcard(event);
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => {
                pointerStart.current = null;
                setDragOffset(0);
              }}
              role={mode === "flashcards" && !isRevealed ? "button" : undefined}
              tabIndex={mode === "flashcards" && !isRevealed ? 0 : undefined}
              aria-label={
                mode === "flashcards" && !isRevealed
                  ? "Reveal answer"
                  : undefined
              }
              aria-describedby={
                mode === "flashcards" && isRevealed
                  ? "revealed-answer-description"
                  : undefined
              }
              aria-live="polite"
            >
              {tape && (
                <span
                  key={tape}
                  className={`tape ${tape === "learned" ? "tape-learned" : "tape-revisit"}`}
                  aria-hidden="true"
                >
                  {tape === "learned" ? (
                    <>
                      <Check size={15} strokeWidth={2.5} /> Learned
                    </>
                  ) : (
                    <>
                      <RotateCcw size={14} strokeWidth={2.5} /> Revisit
                    </>
                  )}
                </span>
              )}
              <p className="pr-28 text-[14px] font-semibold text-muted max-[720px]:pr-24">
                {activeCard.subject}
                {(activeStatus === "learned" ||
                  activeStatus === "practice") && (
                  <span className="sr-only">
                    , marked{" "}
                    {activeStatus === "learned" ? "learned" : "to revisit"}
                  </span>
                )}
              </p>
              {mode === "quiz" ? (
                <QuizQuestion
                  card={activeCard}
                  choices={activeQuizChoices}
                  selections={quizSelections}
                  submitted={quizSubmitted}
                  onSelectChoice={selectQuizChoice}
                  onSubmit={() => submitQuizAnswer(quizSelections)}
                />
              ) : !isRevealed ? (
                <div className="flex flex-1 flex-col">
                  <h3 className="mb-4 mt-3 max-w-[64ch] text-[24px] font-semibold leading-[1.35] tracking-[-0.015em] max-[720px]:text-[20px]">
                    {activeCard.question}
                  </h3>
                  {activeCard.answers.length > 1 && (
                    <p className="mb-4 text-[15px] text-muted">
                      More than one answer is correct.
                    </p>
                  )}
                  <div
                    className="grid grid-cols-1 gap-2.5"
                    role="group"
                    aria-label="Answer choices"
                  >
                    {activeCard.choices.map((choice, index) => (
                      <div className="answer-choice" key={choice}>
                        <span className="choice-letter">
                          {String.fromCharCode(65 + index)}
                        </span>
                        <span>{choice}</span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-auto pt-5 text-[15px] text-muted">
                    Tap the card to see the answer.
                  </p>
                </div>
              ) : (
                <div className="flex flex-1 flex-col">
                  <div id="revealed-answer-description">
                    <p className="mb-3 mt-3 font-display text-[18px] font-semibold">
                      {activeCard.answers.length > 1
                        ? "Correct answers"
                        : "Correct answer"}
                    </p>
                    <div className="flex flex-col gap-2.5">
                      {activeCard.answers.map((answer) => (
                        <div
                          className="flex items-start gap-3 rounded-xl border border-accent-line bg-accent-soft p-4"
                          key={answer}
                        >
                          <span className="choice-letter border-ink text-ink">
                            {String.fromCharCode(
                              65 + activeCard.choices.indexOf(answer),
                            )}
                          </span>
                          <h3 className="pt-0.5 font-sans text-[18px] font-semibold leading-relaxed">
                            {answer}
                          </h3>
                        </div>
                      ))}
                    </div>
                    {activeCard.explanation && (
                      <p className="mt-4 max-w-[64ch] text-[15px] leading-[1.65] text-muted">
                        {activeCard.explanation}
                      </p>
                    )}
                  </div>
                  <button
                    className="mt-4 flex min-h-11 w-fit cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-[15px] font-semibold text-ink hover:underline"
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setIsRevealed(false);
                    }}
                  >
                    <ArrowLeft size={15} aria-hidden="true" /> Back to question
                  </button>
                  <p className="mt-auto border-t border-line pt-4 text-[15px] text-muted">
                    How well did it stick? Swipe right if you knew it, left to
                    revisit it later.
                  </p>
                </div>
              )}
            </article>
          </div>

          {mode === "quiz" && isQuizComplete && (
            <article
              className="glass-slab flex min-h-[300px] flex-col items-start justify-center px-8 py-10 max-[720px]:px-5"
              aria-live="polite"
            >
              <h3 className="text-[34px] font-bold tracking-[-0.02em]">
                Quiz complete
              </h3>
              <p className="mt-2 text-[18px] leading-relaxed">
                You got{" "}
                <strong className="font-semibold">
                  {quizCorrectCount} of {studyDeck.length}
                </strong>{" "}
                right ({Math.round((quizCorrectCount / studyDeck.length) * 100)}
                %).
              </p>
              <p className="mb-6 mt-1 text-[15px] tabular-nums text-muted">
                {quizAnsweredCount - quizCorrectCount} wrong,{" "}
                {quizSkippedIds.length} skipped
              </p>
              <button
                className="primary-action"
                type="button"
                onClick={() =>
                  startQuiz(
                    quizCategory
                      ? flashcards.filter(
                          (card) =>
                            quizDomain !== undefined &&
                            cardBelongsToDomain(card, quizDomain),
                        )
                      : flashcards,
                    quizCategory,
                  )
                }
              >
                <RotateCcw size={16} aria-hidden="true" /> Quiz again
              </button>
            </article>
          )}

          {mode === "flashcards" ? (
            <>
              <div className="mt-6 flex items-center gap-3 max-[720px]:mt-5">
                <button
                  className="secondary-action min-h-12 flex-1 whitespace-nowrap max-[720px]:px-3 border-flag-line text-flag-ink hover:bg-flag-soft"
                  onClick={() => moveCard("practice")}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  Needs practice
                </button>
                <button
                  className="primary-action flex-1"
                  onClick={() => moveCard("learned")}
                  disabled={!isRevealed}
                >
                  <Check size={17} aria-hidden="true" />
                  Got it
                </button>
              </div>
              <p className="mt-3 text-center text-[14px] text-muted">
                Check the answer first, then sort the card with a swipe or the
                arrow keys.
              </p>
            </>
          ) : (
            !isQuizComplete && (
              <div className="mt-6 flex items-center gap-3 max-[720px]:mt-5">
                <button
                  className="primary-action max-[720px]:flex-1"
                  disabled={!quizSubmitted}
                  onClick={advanceCard}
                >
                  {deckPosition === studyDeck.length - 1
                    ? "See results"
                    : "Next question"}
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
                <button
                  className="min-h-11 cursor-pointer rounded-xl border-0 bg-transparent px-4 text-[15px] font-semibold text-muted hover:bg-track disabled:cursor-default disabled:opacity-50"
                  disabled={quizSubmitted}
                  onClick={skipQuizQuestion}
                >
                  Skip
                </button>
              </div>
            )
          )}
        </section>
      </section>

      <ReadinessSummary
        cards={flashcards}
        domains={studyDomains}
        review={review}
        onStartQuiz={startCategoryQuiz}
      />

      <CategoryProgress
        key={selectedDeckId}
        cards={flashcards}
        domains={studyDomains}
        measuredAsOf={examBlueprint.measuredAsOf}
        review={review}
        skipped={skipped}
        onViewCard={viewStudyCard}
        onStartQuiz={startCategoryQuiz}
      />

      <footer className="flex min-h-14 items-center border-t border-line text-[14px] text-muted">
        One card at a time.
      </footer>
    </main>
  );
}
