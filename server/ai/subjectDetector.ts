import { SUBJECT_KEYWORDS } from '../constants.ts';

export function detectSubject(text: string): [string, number] {
  if (!text || !text.trim()) return ['Other', 0];

  const lowered = text.toLowerCase();
  const scores: Array<[string, number]> = [];

  for (const [subject, keywords] of Object.entries(SUBJECT_KEYWORDS)) {
    const score = keywords.filter((kw) => lowered.includes(kw)).length;
    if (score > 0) {
      scores.push([subject, score]);
    }
  }

  if (!scores.length) return ['Other', 0];

  scores.sort((a, b) => b[1] - a[1]);
  const [bestSubject, bestScore] = scores[0];
  const total = scores.reduce((sum, [, score]) => sum + score, 0);
  const share = total ? bestScore / total : 0;
  const confidence = Math.min(
    1,
    (share * Math.min(bestScore, 3)) / 3 + 0.3 * share,
  );
  return [bestSubject, Math.round(confidence * 100) / 100];
}

export function resolveSubject(selected: string | undefined, question: string): string {
  if (selected && selected !== 'Other') return selected;
  const [detected] = detectSubject(question);
  return detected;
}
