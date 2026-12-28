import fs from 'node:fs';
import { config, isLlmConfigured } from '../config.ts';
import type { Language, ModelMode } from '../constants.ts';
import { AppError } from '../security.ts';
import { generateSeedAnswer, type ProviderResponse } from './seedAnswers.ts';

const DEFAULT_PRICING: Record<string, { input: number; output: number }> = {
  'gemini-2.5-flash': { input: 0.00015, output: 0.0006 },
  'gemini-2.0-flash': { input: 0.0001, output: 0.0004 },
  default: { input: 0.0005, output: 0.0015 },
};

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

  const url = `${config.geminiApiBase}/models/${encodeURIComponent(config.geminiModel)}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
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
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: config.llmTemperature,
          maxOutputTokens: config.llmMaxOutputTokens,
        },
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

  if (res.status === 429) {
    throw new AppError(
      429,
      'The AI provider is rate-limited right now. Please retry in a moment.',
    );
  }
  if (!res.ok) {
    throw new AppError(
      502,
      `The AI provider returned an error (HTTP ${res.status}).`,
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
    modelName: config.geminiModel,
    latencyMs,
    inputTokens,
    outputTokens,
    totalTokens,
    estimatedCost: estimateCost(config.geminiModel, inputTokens, outputTokens),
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
    throw new AppError(
      502,
      `The AI provider returned an error (HTTP ${res.status}).`,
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
