import { Check, X } from "lucide-react";
import type { Flashcard } from "./gh300Deck";
import { isAnswerCorrect } from "./studySession";

interface QuizQuestionProps {
  readonly card: Flashcard;
  readonly choices: readonly string[];
  readonly selections: readonly string[];
  readonly submitted: boolean;
  readonly onSelectChoice: (choice: string) => void;
  readonly onSubmit: () => void;
}

export function QuizQuestion({
  card,
  choices,
  selections,
  submitted,
  onSelectChoice,
  onSubmit,
}: QuizQuestionProps) {
  const answerCorrect = isAnswerCorrect(card, selections);
  const hasIncorrectChoice = selections.some(
    (choice) => !card.answers.includes(choice),
  );
  const feedbackTone = answerCorrect
    ? "border-ok-line bg-ok-soft"
    : hasIncorrectChoice || card.answers.length === 1
      ? "border-flag-line bg-flag-soft"
      : "border-line-strong bg-track";
  const feedbackHeadingTone = answerCorrect
    ? "text-ok"
    : hasIncorrectChoice || card.answers.length === 1
      ? "text-flag-ink"
      : "text-ink";

  return (
    <div className="flex flex-1 flex-col">
      <h3 className="mb-3 mt-3 max-w-[64ch] text-[24px] font-semibold leading-[1.35] tracking-[-0.015em] max-[720px]:text-[20px]">
        {card.question}
      </h3>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-[15px] text-muted">
        <span>
          {card.answers.length > 1
            ? "Select all that apply"
            : "Select one answer"}
        </span>
        {card.answers.length > 1 && (
          <span className="rounded-sm bg-track px-2.5 py-0.5 text-[14px] font-semibold tabular-nums text-ink">
            {selections.length} selected
          </span>
        )}
      </div>
      <div
        className="grid grid-cols-1 gap-2.5"
        role="group"
        aria-label="Answer choices"
      >
        {choices.map((choice, index) => {
          const isSelected = selections.includes(choice);
          const isCorrectChoice = card.answers.includes(choice);
          const choiceClass = !submitted
            ? isSelected
              ? "border-ink shadow-[inset_0_0_0_1px_var(--color-ink)] hover:border-ink"
              : ""
            : isSelected
              ? isCorrectChoice
                ? "border-ok-line bg-ok-soft hover:border-ok-line hover:bg-ok-soft"
                : "border-flag-line bg-flag-soft hover:border-flag-line hover:bg-flag-soft"
              : isCorrectChoice
                ? "border-ok-line bg-ok-soft hover:border-ok-line hover:bg-ok-soft"
                : "";
          const letterClass = !submitted
            ? isSelected
              ? "border-ink bg-ink text-paper"
              : ""
            : isCorrectChoice
              ? "border-ok bg-ok text-paper"
              : isSelected
                ? "border-flag-ink bg-flag-ink text-paper"
                : "";
          return (
            <button
              className={`answer-choice cursor-pointer pr-10 transition-[border-color,background] duration-[160ms] hover:border-line-strong hover:bg-hover disabled:cursor-default ${choiceClass}`}
              key={choice}
              onClick={() => onSelectChoice(choice)}
              disabled={submitted}
              aria-pressed={isSelected}
            >
              <span className={`choice-letter ${letterClass}`}>
                {String.fromCharCode(65 + index)}
              </span>
              <span>{choice}</span>
              {submitted && isCorrectChoice && (
                <Check
                  className="absolute right-3 text-ok"
                  size={18}
                  role="img"
                  aria-label="Correct answer"
                />
              )}
              {submitted && isSelected && !isCorrectChoice && (
                <X
                  className="absolute right-3 text-flag-ink"
                  size={18}
                  role="img"
                  aria-label="Wrong answer"
                />
              )}
            </button>
          );
        })}
      </div>
      {card.answers.length > 1 && !submitted && (
        <button
          className="primary-action mt-4 w-fit max-[720px]:w-full"
          type="button"
          disabled={selections.length === 0}
          onClick={onSubmit}
        >
          Check answer
        </button>
      )}
      {submitted && (
        <div
          className={`mt-4 flex flex-col gap-1.5 rounded-md border px-4 py-3 text-[15px] leading-relaxed text-ink ${feedbackTone}`}
          aria-live="polite"
        >
          <strong
            className={`font-display text-[18px] font-semibold ${feedbackHeadingTone}`}
          >
            {answerCorrect ? "Correct" : "Not quite"}
          </strong>
          {!answerCorrect && (
            <span>Correct answer: {card.answers.join(", ")}</span>
          )}
          {card.explanation && (
            <span className="text-muted">{card.explanation}</span>
          )}
        </div>
      )}
    </div>
  );
}
