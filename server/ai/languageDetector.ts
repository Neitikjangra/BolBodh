import type { Language } from '../constants.ts';

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const WORD_RE = /[A-Za-z']+/g;

const HINDI_ROMAN_MARKERS = new Set([
  'bhai', 'kya', 'hai', 'hain', 'hota', 'hoti', 'hote', 'toh', 'to', 'nahi',
  'kaise', 'kyun', 'kyu', 'kyunki', 'matlab', 'samjhao', 'samjha', 'samjhaao',
  'karo', 'kar', 'karta', 'karti', 'mein', 'main', 'ka', 'ki', 'ke', 'aur',
  'ya', 'se', 'ko', 'ek', 'ye', 'yeh', 'wo', 'woh', 'bahut', 'zyada',
  'thoda', 'accha', 'acha', 'batao', 'bata', 'raha', 'rahi', 'rahe', 'chahiye',
  'wala', 'wali', 'wale', 'krna', 'karna', 'kro', 'kuch', 'sab', 'koi', 'phir',
  'lekin', 'par', 'bhi', 'hi', 'na', 'kab', 'kahan', 'kaun', 'kitna', 'aisa',
  'aise', 'jaise', 'warna', 'sakte', 'sakta', 'sakti', 'padega', 'hoga', 'hogi',
  'diya', 'liye', 'tarah', 'saath', 'abhi', 'ab', 'kal', 'aaj', 'hamesha',
]);

function tokens(text: string): string[] {
  const matches = text.match(WORD_RE);
  return matches ? matches.map((token) => token.toLowerCase()) : [];
}

export function detectLanguage(text: string): Language {
  if (!text || !text.trim()) return 'English';

  const hasDevanagari = DEVANAGARI_RE.test(text);
  const words = tokens(text);
  const hindiCount = words.filter((w) => HINDI_ROMAN_MARKERS.has(w)).length;
  const latinCount = words.length;

  if (hasDevanagari) {
    return latinCount > 0 ? 'Mixed' : 'Hindi';
  }
  if (latinCount === 0) return 'English';
  if (hindiCount >= 2) return 'Hinglish';
  if (hindiCount === 1 && latinCount <= 3) return 'Hinglish';
  return 'English';
}

export function hinglishRatio(text: string): number {
  const words = tokens(text);
  if (!words.length) return 0;
  const hindiCount = words.filter((w) => HINDI_ROMAN_MARKERS.has(w)).length;
  return hindiCount / words.length;
}
