import { Target } from "lucide-react";
import type { ExamDomain } from "./examDomains";
import type { Flashcard } from "./gh300Deck";
import {
  getDomainReadiness,
  getExamReadiness,
  getNextDomain,
  parseWeight,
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
      className="mb-12 border-t-2 border-ink pt-6"
      aria-labelledby="readiness-summary-heading"
    >
      <h2
        id="readiness-summary-heading"
        className="text-[26px] font-bold tracking-[-0.02em]"
      >
        Exam readiness
      </h2>
      <div className="mt-5 flex flex-wrap items-end gap-x-12 gap-y-5">
        <p className="flex items-baseline gap-3">
          <span className="font-display text-[72px] font-extrabold leading-[0.9] tracking-[-0.04em] tabular-nums max-[720px]:text-[56px]">
            {percent}%
          </span>
          <span className="max-w-[16ch] text-[15px] leading-snug text-muted">
            estimated, weighted by the exam blueprint
          </span>
        </p>
        <dl className="grid min-w-0 flex-1 basis-[280px] gap-4 text-[16px] min-[721px]:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-[14px] text-muted">Coverage</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">
              {covered} of {total} cards reviewed
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[14px] text-muted">Study next</dt>
            <dd className="mt-0.5 font-semibold">
              {nextDomain ? (
                <>
                  {nextDomain.domain.name}{" "}
                  <span className="whitespace-nowrap font-normal text-flag-ink tabular-nums">
                    ({Math.round(nextDomain.score * 100)}% learned)
                  </span>
                </>
              ) : allLearned ? (
                <span className="text-ok">Every domain is learned</span>
              ) : (
                <span className="font-normal text-muted">
                  {domainsWithCards.length > 0
                    ? "No weighted focus available"
                    : "No domain cards yet"}
                </span>
              )}
            </dd>
          </div>
        </dl>
      </div>

      {/* Each segment's width is the domain's exam weight; its fill is the
          share learned. The list below carries the same data as text. */}
      <div className="mt-7 flex h-6 gap-[3px]" aria-hidden="true">
        {domainReadiness.map(({ domain, score, total }) => (
          <div
            key={domain.id}
            className={`relative overflow-hidden rounded-[3px] ${total > 0 ? "bg-track" : "bg-hover"} ${nextDomain?.domain.id === domain.id ? "outline-2 outline-offset-1 outline-flag outline-dashed" : ""}`}
            style={{ flex: `${parseWeight(domain.weight) || 1} 1 0` }}
            title={`${domain.name}: ${Math.round(score * 100)}% learned`}
          >
            <span
              className="absolute inset-y-0 left-0 bg-accent transition-[width] duration-300"
              style={{ width: `${score * 100}%` }}
            />
          </div>
        ))}
      </div>
      <ul className="mt-4 grid list-none gap-x-10 gap-y-2 p-0 text-[15px] min-[721px]:grid-cols-2">
        {domainReadiness.map(({ domain, score, total }) => (
          <li
            key={domain.id}
            className="flex items-baseline justify-between gap-4 border-b border-line py-2"
          >
            <span className="min-w-0">
              {domain.name}{" "}
              <span className="whitespace-nowrap text-[14px] text-muted">
                {domain.weight} of exam
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">
              {total > 0 ? `${Math.round(score * 100)}%` : "No cards"}
            </span>
          </li>
        ))}
      </ul>

      {nextDomain && (
        <button
          className="secondary-action mt-6"
          type="button"
          onClick={() => onStartQuiz(nextDomain.domain.id)}
        >
          <Target className="size-4 shrink-0" aria-hidden="true" />
          Practice {nextDomain.domain.name}
        </button>
      )}
      <p className="mt-4 max-w-[72ch] text-[14px] text-muted">
        Only cards marked learned count. Unseen, skipped and revisit cards count
        as not ready.
      </p>
    </section>
  );
}
