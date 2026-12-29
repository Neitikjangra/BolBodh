import dotenv from 'dotenv';

dotenv.config();

function cleanEnv(key: string): string {
  const raw = process.env[key];
  if (!raw) return '';
  const withoutComment = raw.replace(/\s+#.*$/, '').trim();
  return withoutComment.replace(/^["']|["']$/g, '').trim();
}

function envBool(key: string, fallback: boolean): boolean {
  const raw = cleanEnv(key);
  if (!raw) return fallback;
  return ['true', '1', 'yes', 'on'].includes(raw.toLowerCase());
}

function envInt(key: string, fallback: number): number {
  const raw = cleanEnv(key);
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function envFloat(key: string, fallback: number): number {
  const raw = cleanEnv(key);
  if (!raw) return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-flash-latest',
  'gemini-1.5-pro',
  'gemini-1.5-pro-latest',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

function resolveGeminiModel(): string {
  const raw = cleanEnv('GEMINI_MODEL').replace(/^models\//i, '').trim();
  if (!raw || DEPRECATED_GEMINI_MODELS.has(raw.toLowerCase())) {
    return 'gemini-helium';
  }
  return raw;
}

export const config = {
  appName: cleanEnv('APP_NAME') || 'Hinglish AI Learning Assistant',
  appVersion: cleanEnv('APP_VERSION') || '1.0.0',
  environment: (cleanEnv('ENVIRONMENT') || 'development').toLowerCase(),
  debug: envBool('DEBUG', false),
  port: envInt('PORT', 3000),
  host: cleanEnv('BACKEND_HOST') || '0.0.0.0',

  modelProvider: (cleanEnv('MODEL_PROVIDER') || 'gemini').toLowerCase(),
  geminiApiKey: cleanEnv('GEMINI_API_KEY'),
  geminiModel: resolveGeminiModel(),
  geminiApiBase: (
    cleanEnv('GEMINI_API_BASE') || 'https://generativelanguage.googleapis.com/v1beta'
  ).replace(/\/+$/, ''),
  llmTimeoutSeconds: envInt('LLM_TIMEOUT_SECONDS', 25),
  llmMaxOutputTokens: envInt('LLM_MAX_OUTPUT_TOKENS', 1200),
  llmTemperature: envFloat('LLM_TEMPERATURE', 0.6),

  openaiCompatibleApiKey: cleanEnv('OPENAI_COMPATIBLE_API_KEY'),
  openaiCompatibleBaseUrl: cleanEnv('OPENAI_COMPATIBLE_BASE_URL').replace(/\/+$/, ''),
  openaiCompatibleModel: cleanEnv('OPENAI_COMPATIBLE_MODEL'),

  useFinetunedModel: envBool('USE_FINETUNED_MODEL', false),
  finetunedModelPath: cleanEnv('FINETUNED_MODEL_PATH'),
  allowSeedMode: envBool('ALLOW_SEED_MODE', true),

  supabaseDbUrl: cleanEnv('SUPABASE_DB_URL'),
  rateLimitPerMinute: envInt('RATE_LIMIT_PER_MINUTE', 30),
  maxQuestionChars: envInt('MAX_QUESTION_CHARS', 4000),
  evalResultsPath: cleanEnv('EVAL_RESULTS_PATH') || 'evaluation/results',
};

export function isLlmConfigured(): boolean {
  if (config.modelProvider === 'gemini') {
    return Boolean(config.geminiApiKey);
  }
  if (config.modelProvider === 'openai_compatible') {
    return Boolean(
      config.openaiCompatibleApiKey &&
        config.openaiCompatibleBaseUrl &&
        config.openaiCompatibleModel,
    );
  }
  return false;
}

export function missingCredentials(): string[] {
  const missing: string[] = [];
  if (!isLlmConfigured()) {
    if (config.modelProvider === 'gemini') {
      missing.push('GEMINI_API_KEY (live LLM answers)');
    } else {
      missing.push('OPENAI_COMPATIBLE_API_KEY / BASE_URL / MODEL (live LLM answers)');
    }
  }
  if (!config.supabaseDbUrl) {
    missing.push('SUPABASE_DB_URL (database persistence — using in-memory store)');
  }
  return missing;
}
