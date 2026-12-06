import { Target } from "lucide-react";
import type { ExamDomain } from "./examDomains";
import type { Flashcard } from "./gh300Deck";
import {
  getDomainReadiness,
  getExamReadiness,
  getNextDomain,
} from "./readiness";
import type { ReviewState } from "./studySession";

export type ReadinessSummaryProps = {
  readonly cards: readonly Flashcard[];
  readonly domains: readonly ExamDomain[];
  readonly review: ReviewState;
  readonly onStartQuiz: (domainId: string) => void;
};

export function ReadinessSummary({
  cards,
  domains,
  review,
  onStartQuiz,
}: ReadinessSummaryProps) {
  const domainReadiness = getDomainReadiness(cards, domains, review);
  const { percent, covered, total } = getExamReadiness(
    cards,
    domainReadiness,
    review,
  );
  const nextDomain = getNextDomain(domainReadiness);
  const domainsWithCards = domainReadiness.filter(({ total }) => total > 0);
  const allLearned =
    domainsWithCards.length > 0 &&
    domainsWithCards.every(({ score }) => score === 1);

  return (
    <section
      className="mx-auto mb-10 max-w-[1100px] rounded-[22px] border border-line bg-paper p-6 shadow-[0_4px_24px_#0000000a] max-[720px]:p-4"
      aria-labelledby="readiness-summary-heading"
    >
      <h2
        id="readiness-summary-heading"
        className="text-[22px] font-bold tracking-[-0.02em]"
      >
        Exam readiness
      </h2>
      <div className="mt-4 flex flex-wrap items-end gap-x-10 gap-y-5">
        <div>
          <p className="text-[56px] font-bold leading-none tracking-[-0.03em] tabular-nums max-[720px]:text-[44px]">
            {percent}%
          </p>
          <p className="mt-2 text-[15px] text-muted">
            Estimated exam readiness
          </p>
        </div>
        <dl className="grid min-w-0 flex-1 gap-3 text-[15px] min-[721px]:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-[13px] text-muted">Coverage</dt>
            <dd className="mt-0.5 font-medium tabular-nums">
              {covered} of {total} cards covered
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[13px] text-muted">Next best focus</dt>
            <dd className="mt-0.5 font-medium">
              {nextDomain ? (
                <>
                  {nextDomain.domain.name}{" "}
                  <span className="whitespace-nowrap text-coral-dark tabular-nums">
                    · {Math.round(nextDomain.score * 100)}% learned
                  </span>
                </>
              ) : allLearned ? (
                <span className="text-success">All domains learned</span>
              ) : (
                <span className="text-muted">
                  {domainsWithCards.length > 0
                    ? "No weighted focus available"
                    : "No domain cards yet"}
                </span>
              )}
            </dd>
          </div>
        </dl>
      </div>
      {nextDomain && (
        <button
          className="mt-5 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-0 bg-green-soft px-4 py-2 text-left text-[13px] font-semibold text-green-dark hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
          type="button"
          onClick={() => onStartQuiz(nextDomain.domain.id)}
        >
          <Target className="size-4 shrink-0" aria-hidden="true" />
          Practice {nextDomain.domain.name}
        </button>
      )}
      <p className="mt-4 text-[13px] text-muted">
        Weighted by exam-domain weights. Only cards marked learned count;
        unseen, skipped and revisit cards count as not ready.
      </p>
    </section>
  );
}
