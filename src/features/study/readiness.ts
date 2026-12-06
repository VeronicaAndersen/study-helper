import { cardBelongsToDomain, type ExamDomain } from "./examDomains";
import type { Flashcard } from "./gh300Deck";
import type { ReviewState } from "./studySession";

export type DomainReadiness = {
  readonly domain: ExamDomain;
  readonly total: number;
  readonly correct: number;
  /** Share of domain cards marked learned, from 0 to 1. */
  readonly score: number;
};

export type ExamReadiness = {
  /** Weighted readiness from 0 to 100, rounded to a whole number. */
  readonly percent: number;
  /** Distinct cards with any review entry. */
  readonly covered: number;
  readonly total: number;
};

const WEIGHT_PATTERN =
  /^\s*(\d+(?:\.\d+)?)\s*(?:[-–]\s*(\d+(?:\.\d+)?)\s*)?%?\s*$/;

/**
 * Turns an exam weight such as "25-30%" into its midpoint (27.5).
 * A single value such as "20%" gives 20; anything unparseable gives 0.
 */
export function parseWeight(weight: string): number {
  const match = WEIGHT_PATTERN.exec(weight);
  if (!match) return 0;
  const low = Number(match[1]);
  const high = match[2] === undefined ? low : Number(match[2]);
  const value = (low + high) / 2;
  return Number.isFinite(value) ? value : 0;
}

export function getDomainReadiness(
  cards: readonly Flashcard[],
  domains: readonly ExamDomain[],
  review: ReviewState,
): DomainReadiness[] {
  return domains.map((domain) => {
    const domainCards = cards.filter((card) =>
      cardBelongsToDomain(card, domain),
    );
    const correct = domainCards.filter(
      (card) => review[card.id] === "learned",
    ).length;
    const total = domainCards.length;
    return { domain, total, correct, score: total > 0 ? correct / total : 0 };
  });
}

export function getExamReadiness(
  cards: readonly Flashcard[],
  domainReadiness: readonly DomainReadiness[],
  review: ReviewState,
): ExamReadiness {
  let weightSum = 0;
  let weightedScore = 0;
  for (const { domain, total, score } of domainReadiness) {
    if (total === 0) continue;
    const weight = parseWeight(domain.weight);
    weightSum += weight;
    weightedScore += weight * score;
  }
  return {
    percent: weightSum > 0 ? Math.round((weightedScore / weightSum) * 100) : 0,
    covered: cards.filter((card) => review[card.id] !== undefined).length,
    total: cards.length,
  };
}

/**
 * Picks the domain where studying gains the most: the largest
 * weight * (1 - score) among domains that have cards. Ties keep the first.
 * Returns undefined when no domain has cards or no gap is left to close.
 */
export function getNextDomain(
  domainReadiness: readonly DomainReadiness[],
): DomainReadiness | undefined {
  let best: DomainReadiness | undefined;
  let bestGap = -1;
  for (const item of domainReadiness) {
    if (item.total === 0) continue;
    const gap = parseWeight(item.domain.weight) * (1 - item.score);
    if (gap > bestGap) {
      best = item;
      bestGap = gap;
    }
  }
  return bestGap > 0 ? best : undefined;
}
