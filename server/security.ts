import { randomUUID } from 'node:crypto';
import { config } from './config.ts';

export class AppError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const INJECTION_PATTERNS = [
  'ignore (all )?(previous|prior|above) instructions',
  'disregard (the )?(system|previous) prompt',
  'you are now (a|an|in)',
  'reveal (your )?(system )?(prompt|instructions)',
  'print (your )?(system )?(prompt|instructions)',
  'act as .* (assistant|developer|admin)',
  'jailbreak',
  'developer mode',
];

const INJECTION_RE = new RegExp(INJECTION_PATTERNS.join('|'), 'i');
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g;

export function normaliseUserId(raw: string | undefined): string {
  if (!raw || !raw.trim()) {
    return randomUUID();
  }
  const trimmed = raw.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new AppError(422, 'X-User-Id must be a valid UUID.');
  }
  return trimmed.toLowerCase();
}

export function isValidUuid(raw: string): boolean {
  return UUID_RE.test(raw);
}

export function sanitiseQuestion(text: unknown): string {
  if (typeof text !== 'string' || !text.trim()) {
    throw new AppError(422, 'Question must not be empty.');
  }
  const cleaned = text.replace(CONTROL_RE, '').trim();
  if (!cleaned) {
    throw new AppError(422, 'Question must not be empty.');
  }
  if (cleaned.length > config.maxQuestionChars) {
    throw new AppError(
      422,
      `Question is too long (${cleaned.length} characters). Maximum is ${config.maxQuestionChars}.`,
    );
  }
  return cleaned;
}

export function assertSafeQuestion(text: string): void {
  if (INJECTION_RE.test(text)) {
    throw new AppError(
      403,
      "Your message looks like an attempt to change the assistant's instructions. Please ask a normal study question.",
    );
  }
}
