import fs from 'node:fs';
import { config, isLlmConfigured } from '../config.ts';
import type { Language, ModelMode } from '../constants.ts';
import { AppError } from '../security.ts';
import { generateSeedAnswer, type ProviderResponse } from './seedAnswers.ts';

const DEFAULT_PRICING: Record<string, { input: number; output: number }> = {
  'gemini-helium': { input: 0.00015, output: 0.0006 },
  'gemini-3.5-flash-lite': { input: 0.0001, output: 0.0004 },
  'gemini-3.8-flash': { input: 0.0002, output: 0.0008 },
  default: { input: 0.0005, output: 0.0015 },
};

const GEMINI_FALLBACK_MODELS = [
  'gemini-helium',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
];

function extractProviderError(rawText: string, apiKey?: string): string {
  let detail = '';
  try {
    const parsed = JSON.parse(rawText) as { error?: { message?: string } | string; message?: string };
    if (typeof parsed.error === 'string') {
      detail = parsed.error;
    } else if (parsed.error?.message) {
      detail = parsed.error.message;
    } else if (parsed.message) {
      detail = parsed.message;
    }
  } catch {
    const trimmed = rawText.trim();
    if (trimmed && !trimmed.startsWith('<')) {
      detail = trimmed;
    }
  }
  if (apiKey) {
    detail = detail.split(apiKey).join('[redacted]');
  }
  return detail.replace(/\s+/g, ' ').trim().slice(0, 180);
}

function estimateCost(
  model: string,
  inputTokens: number | null,
  outputTokens: number | null,
): number | null {
  if (inputTokens === null && outputTokens === null) return null;
  const pricing = DEFAULT_PRICING[model] ?? DEFAULT_PRICING.default;
  const cost =
    ((inputTokens ?? 0) / 1000) * pricing.input +
    ((outputTokens ?? 0) / 1000) * pricing.output;
  return Math.round(cost * 1_000_000) / 1_000_000;
}

export function finetunedAvailable(): boolean {
  if (!config.useFinetunedModel || !config.finetunedModelPath) return false;
  return fs.existsSync(config.finetunedModelPath);
}

export function liveProviderStatus(): {
  provider: string;
  model: string;
  configured: boolean;
} {
  if (config.modelProvider === 'openai_compatible') {
    return {
      provider: 'openai_compatible',
      model: config.openaiCompatibleModel || 'not set',
      configured: isLlmConfigured(),
    };
  }
  return {
    provider: 'gemini',
    model: config.geminiModel,
    configured: isLlmConfigured(),
  };
}

const PER_ATTEMPT_TIMEOUT_MS = 12_000;
const MIN_REMAINING_BUDGET_MS = 3_000;

async function callGeminiOnce(
  model: string,
  systemPrompt: string,
  userPrompt: string,
  timeoutMs: number,
  disableThinking: boolean,
): Promise<{ res: Response; latencyMs: number }> {
  const url = `${config.geminiApiBase}/models/${encodeURIComponent(model)}:generateContent`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  const generationConfig: Record<string, unknown> = {
    temperature: config.llmTemperature,
    maxOutputTokens: config.llmMaxOutputTokens,
  };
  if (disableThinking) {
    generationConfig.thinkingConfig = { thinkingLevel: 'minimal' };
  }

  const started = performance.now();
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.geminiApiKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig,
      }),
    });
    const latencyMs = Math.max(0, Math.round(performance.now() - started));
    return { res, latencyMs };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AppError(
        504,
        'The AI provider took too long to respond. Please retry.',
      );
    }
    throw new AppError(
      502,
      'Could not reach the AI provider. Please retry shortly.',
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function callGemini(
  systemPrompt: string,
  userPrompt: string,
): Promise<ProviderResponse> {
  if (!config.geminiApiKey) {
    throw new AppError(
      503,
      'Gemini provider is not configured. Set GEMINI_API_KEY.',
    );
  }

  const candidates = Array.from(
    new Set([config.geminiModel, ...GEMINI_FALLBACK_MODELS]),
  );

  const totalBudgetMs = Math.max(8_000, config.llmTimeoutSeconds * 1000);
  const deadline = Date.now() + totalBudgetMs;

  let chosenModel = candidates[0];
  let res: Response | null = null;
  let latencyMs = 0;
  let lastErrorBody = '';
  let lastErrorStatus = 0;
  let lastTimeoutErr: AppError | null = null;

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    const remainingMs = deadline - Date.now();
    if (remainingMs < MIN_REMAINING_BUDGET_MS) {
      break;
    }

    const isLast = i === candidates.length - 1;
    const attemptTimeoutMs = isLast
      ? remainingMs
      : Math.min(PER_ATTEMPT_TIMEOUT_MS, remainingMs);

    chosenModel = model;
    try {
      let attempt = await callGeminiOnce(
        model,
        systemPrompt,
        userPrompt,
        attemptTimeoutMs,
        true,
      );

      // If a model doesn't accept thinkingConfig, retry that same model once without it.
      if (attempt.res.status === 400) {
        const bodyText = await attempt.res.text().catch(() => '');
        if (/thinking/i.test(bodyText)) {
          const retryRemaining = deadline - Date.now();
          if (retryRemaining >= MIN_REMAINING_BUDGET_MS) {
            attempt = await callGeminiOnce(
              model,
              systemPrompt,
              userPrompt,
              Math.min(PER_ATTEMPT_TIMEOUT_MS, retryRemaining),
              false,
            );
          } else {
            lastErrorBody = bodyText;
            lastErrorStatus = 400;
            res = null;
            break;
          }
        } else {
          lastErrorBody = bodyText;
          lastErrorStatus = 400;
          res = attempt.res;
          latencyMs = attempt.latencyMs;
          break;
        }
      }

      res = attempt.res;
      latencyMs = attempt.latencyMs;
      lastTimeoutErr = null;

      // Retry next candidate only for model-not-found or transient overload.
      if (res.status !== 404 && res.status !== 503) {
        break;
      }
      lastErrorStatus = res.status;
      lastErrorBody = await res.text().catch(() => '');
    } catch (err) {
      if (err instanceof AppError && err.status === 504) {
        lastTimeoutErr = err;
        lastErrorStatus = 504;
        res = null;
        continue;
      }
      throw err;
    }
  }

  if (!res) {
    if (lastTimeoutErr) {
      throw new AppError(
        504,
        'The AI provider timed out across available models. Please retry in a moment, or switch Answer mode to Seed demo mode (offline).',
      );
    }
    if (lastErrorStatus === 400 && lastErrorBody) {
      const detail = extractProviderError(lastErrorBody, config.geminiApiKey);
      throw new AppError(
        502,
        `The AI provider returned an error for model "${chosenModel}" (HTTP 400)${detail ? ` (${detail})` : ''}.`,
      );
    }
    throw new AppError(502, 'Could not reach the AI provider. Please retry shortly.');
  }

  if (res.status === 429) {
    throw new AppError(
      429,
      'The AI provider is rate-limited right now. Please retry in a moment.',
    );
  }
  if (!res.ok) {
    const rawBody =
      lastErrorBody && res.status === lastErrorStatus
        ? lastErrorBody
        : await res.text().catch(() => '');
    const detail = extractProviderError(rawBody, config.geminiApiKey);
    const suffix = detail ? ` (${detail})` : '';
    throw new AppError(
      502,
      `The AI provider returned an error for model "${chosenModel}" (HTTP ${res.status})${suffix}. Check GEMINI_MODEL and GEMINI_API_BASE in your environment settings.`,
    );
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      totalTokenCount?: number;
    };
  };

  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts ?? [])
    .map((p) => p.text ?? '')
    .join('')
    .trim();

  if (!text) {
    const reason = candidate?.finishReason ?? 'unknown';
    throw new AppError(
      502,
      `The AI provider returned an empty answer (reason: ${reason}).`,
    );
  }

  const usage = data.usageMetadata ?? {};
  const inputTokens = usage.promptTokenCount ?? null;
  const outputTokens = usage.candidatesTokenCount ?? null;
  const totalTokens = usage.totalTokenCount ?? null;

  return {
    text,
    provider: 'gemini',
    modelName: chosenModel,
    latencyMs,
    inputTokens,
    outputTokens,
    totalTokens,
    estimatedCost: estimateCost(chosenModel, inputTokens, outputTokens),
    finishReason: candidate?.finishReason ?? null,
  };
}

async function callOpenAiCompatible(
  systemPrompt: string,
  userPrompt: string,
): Promise<ProviderResponse> {
  if (
    !config.openaiCompatibleApiKey ||
    !config.openaiCompatibleBaseUrl ||
    !config.openaiCompatibleModel
  ) {
    throw new AppError(
      503,
      'OpenAI-compatible provider is not configured. Set OPENAI_COMPATIBLE_API_KEY, OPENAI_COMPATIBLE_BASE_URL and OPENAI_COMPATIBLE_MODEL.',
    );
  }

  const url = `${config.openaiCompatibleBaseUrl}/chat/completions`;
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    config.llmTimeoutSeconds * 1000,
  );

  const started = performance.now();
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.openaiCompatibleApiKey}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.openaiCompatibleModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: config.llmTemperature,
        max_tokens: config.llmMaxOutputTokens,
      }),
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AppError(
        504,
        'The AI provider took too long to respond. Please retry.',
      );
    }
    throw new AppError(
      502,
      'Could not reach the AI provider. Please retry shortly.',
    );
  } finally {
    clearTimeout(timeout);
  }

  const latencyMs = Math.max(0, Math.round(performance.now() - started));
  if (!res.ok) {
    const rawBody = await res.text().catch(() => '');
    const detail = extractProviderError(rawBody, config.openaiCompatibleApiKey);
    const suffix = detail ? ` (${detail})` : '';
    throw new AppError(
      502,
      `The AI provider returned an error for model "${config.openaiCompatibleModel}" (HTTP ${res.status})${suffix}.`,
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{
      message?: { content?: string };
      finish_reason?: string;
    }>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
  };

  const text = data.choices?.[0]?.message?.content?.trim() ?? '';
  if (!text) {
    throw new AppError(502, 'The AI provider returned an empty answer.');
  }

  const inputTokens = data.usage?.prompt_tokens ?? null;
  const outputTokens = data.usage?.completion_tokens ?? null;
  const totalTokens = data.usage?.total_tokens ?? null;

  return {
    text,
    provider: 'openai_compatible',
    modelName: config.openaiCompatibleModel,
    latencyMs,
    inputTokens,
    outputTokens,
    totalTokens,
    estimatedCost: estimateCost(
      config.openaiCompatibleModel,
      inputTokens,
      outputTokens,
    ),
    finishReason: data.choices?.[0]?.finish_reason ?? null,
  };
}

export interface RouteResult {
  mode: ModelMode;
  response: ProviderResponse;
}

export async function routeModel(params: {
  systemPrompt: string;
  userPrompt: string;
  question: string;
  subject: string;
  level: string;
  language: Language;
  requestedMode: string;
}): Promise<RouteResult> {
  const mode = (params.requestedMode || 'auto').toLowerCase();

  if (mode === 'seed') {
    if (!config.allowSeedMode) {
      throw new AppError(403, 'Seed demo mode is disabled on this server.');
    }
    return {
      mode: 'seed',
      response: generateSeedAnswer(
        params.question,
        params.subject,
        params.level,
        params.language,
      ),
    };
  }

  const invokeLive = () =>
    config.modelProvider === 'openai_compatible'
      ? callOpenAiCompatible(params.systemPrompt, params.userPrompt)
      : callGemini(params.systemPrompt, params.userPrompt);

  if (mode === 'live') {
    const response = await invokeLive();
    return { mode: 'live', response };
  }

  // auto mode: prefer live if configured, else honest seed fallback
  if (isLlmConfigured()) {
    const response = await invokeLive();
    return { mode: 'live', response };
  }

  if (config.allowSeedMode) {
    return {
      mode: 'seed',
      response: generateSeedAnswer(
        params.question,
        params.subject,
        params.level,
        params.language,
      ),
    };
  }

  throw new AppError(
    503,
    'No live AI provider is configured and seed mode is disabled.',
  );
}
