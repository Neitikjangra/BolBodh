import type { Language } from '../constants.ts';

export interface ProviderResponse {
  text: string;
  provider: string;
  modelName: string;
  latencyMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  estimatedCost: number | null;
  finishReason: string | null;
}

const SEED_NOTE =
  'SEED DEMO MODE — ye offline fallback answer hai, kisi live AI model ' +
  'se generate nahi hua. Live answers ke liye model provider configure karo.';

function levelHint(level: string): string {
  if (level === 'Beginner') {
    return 'Beginner ke liye hum bilkul basics se shuru karte hain.';
  }
  if (level === 'Exam Revision') {
    return 'Exam Revision ke liye hum definitions aur key points par focus karenge.';
  }
  return 'Intermediate level ke liye hum mechanism aur reasoning samjhenge.';
}

export function generateSeedAnswer(
  question: string,
  subject: string,
  level: string,
  _language: Language,
): ProviderResponse {
  const started = performance.now();
  const topic = question.trim().replace(/\?+$/, '') || 'your question';

  const text =
    `${SEED_NOTE}\n\n` +
    '### Simple Hinglish Explanation\n' +
    `Tumne ${subject} se related sawaal pucha: "${topic}". ` +
    `${levelHint(level)} Live model available hone par yahan ek proper, ` +
    'concept-wise explanation milega jo tumhare level ke hisaab se hoga.\n\n' +
    '### One Practical Example\n' +
    'Example ke liye socho tumhare paas ek real dataset hai aur tum uska ' +
    'behaviour samajhna chahte ho. Jab live model on hoga, wo tumhare exact ' +
    'sawaal ke liye ek concrete example dega.\n\n' +
    '### One Common Mistake\n' +
    'Common mistake ye hoti hai ki students sirf definition yaad karte hain ' +
    'aur concept ka intuition nahi samajhte. (Seed mode mein detailed ' +
    'mistake live model se aayegi.)\n\n' +
    '### One Practice Question\n' +
    `${subject} ke is topic par ek short practice question live mode mein ` +
    'milega. Tab tak apne notes se ek question khud banao aur solve karo.';

  const latencyMs = Math.max(0, Math.round(performance.now() - started));
  return {
    text,
    provider: 'seed',
    modelName: 'seed-demo',
    latencyMs,
    inputTokens: null,
    outputTokens: null,
    totalTokens: null,
    estimatedCost: 0,
    finishReason: 'seed',
  };
}
