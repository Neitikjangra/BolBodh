import { ANSWER_SECTIONS, PROTECTED_TERMS, type AnswerSectionKey } from '../constants.ts';
import { hinglishRatio } from './languageDetector.ts';

const CANONICAL_HEADINGS: Record<string, AnswerSectionKey> = {
  'simple hinglish explanation': 'explanation',
  'hinglish explanation': 'explanation',
  explanation: 'explanation',
  'one practical example': 'example',
  'practical example': 'example',
  example: 'example',
  'one common mistake': 'common_mistake',
  'common mistake': 'common_mistake',
  mistake: 'common_mistake',
  'one practice question': 'practice_question',
  'practice question': 'practice_question',
};

const MAX_HEADING_CHARS = 60;
const MIN_ANSWER_CHARS = 120;
const MAX_ANSWER_CHARS = 6000;

function cleanHeading(line: string): string {
  return line
    .trim()
    .replace(/^#{1,6}\s*/, '')
    .replace(/^[*_`\s]+|[*_`\s]+$/g, '')
    .replace(/^\d+[.)]\s*/, '')
    .replace(/^[*_`\s]+|[*_`\s]+$/g, '')
    .replace(/:+$/, '')
    .trim();
}

function matchSection(line: string): AnswerSectionKey | null {
  const cleaned = cleanHeading(line);
  if (!cleaned || cleaned.length > MAX_HEADING_CHARS) return null;
  return CANONICAL_HEADINGS[cleaned.toLowerCase()] ?? null;
}

export function parseSections(text: string): Partial<Record<AnswerSectionKey, string>> {
  const sections: Partial<Record<AnswerSectionKey, string>> = {};
  let current: AnswerSectionKey | null = null;
  let buffer: string[] = [];

  const flush = () => {
    if (current && buffer.length) {
      const content = buffer.join('\n').trim();
      if (content && !sections[current]) {
        sections[current] = content;
      }
    }
  };

  for (const line of text.split(/\r?\n/)) {
    const key = matchSection(line);
    if (key) {
      flush();
      current = key;
      buffer = [];
    } else {
      buffer.push(line);
    }
  }
  flush();
  return sections;
}

export interface ValidationResult {
  sections: Record<AnswerSectionKey, string>;
  missingSections: AnswerSectionKey[];
  hinglishRatio: number;
  protectedTermsFound: string[];
  lengthOk: boolean;
  formatOk: boolean;
  warnings: string[];
}

export function validateAnswer(rawText: string): ValidationResult {
  const text = (rawText || '').trim();
  const parsed = parseSections(text);
  const missingSections = ANSWER_SECTIONS.filter((s) => !parsed[s]);
  const ratio = Math.round(hinglishRatio(text) * 1000) / 1000;
  const lowered = text.toLowerCase();
  const protectedTermsFound = PROTECTED_TERMS.filter((t) =>
    lowered.includes(t.toLowerCase()),
  );

  const warnings: string[] = [];
  if (ratio < 0.04) {
    warnings.push(
      'Answer may be too English-dominant to feel like natural Hinglish.',
    );
  }

  let lengthOk = true;
  if (text.length < MIN_ANSWER_CHARS) {
    lengthOk = false;
    warnings.push('Answer is unusually short.');
  } else if (text.length > MAX_ANSWER_CHARS) {
    lengthOk = false;
    warnings.push('Answer is unusually long.');
  }

  if (missingSections.length) {
    warnings.push(`Missing sections: ${missingSections.join(', ')}`);
  }

  return {
    sections: {
      explanation: parsed.explanation ?? '',
      example: parsed.example ?? '',
      common_mistake: parsed.common_mistake ?? '',
      practice_question: parsed.practice_question ?? '',
    },
    missingSections,
    hinglishRatio: ratio,
    protectedTermsFound,
    lengthOk,
    formatOk: missingSections.length === 0,
    warnings,
  };
}
