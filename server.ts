import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { config, missingCredentials } from './server/config.ts';
import {
  STUDENT_LEVELS,
  SUBJECTS,
  type FeedbackType,
} from './server/constants.ts';
import {
  AppError,
  assertSafeQuestion,
  isValidUuid,
  normaliseUserId,
  sanitiseQuestion,
} from './server/security.ts';
import { rateLimiter } from './server/rateLimit.ts';
import { detectLanguage } from './server/ai/languageDetector.ts';
import { resolveSubject } from './server/ai/subjectDetector.ts';
import { buildPrompt } from './server/ai/promptBuilder.ts';
import { validateAnswer } from './server/ai/outputValidator.ts';
import {
  finetunedAvailable,
  liveProviderStatus,
  routeModel,
} from './server/ai/modelRouter.ts';
import {
  addMessage,
  addModelLog,
  computeMetrics,
  deleteConversation,
  deleteSaved,
  getConversationDetail,
  getOrCreateConversation,
  getOwnedAssistantMessage,
  listConversations,
  listSaved,
  saveDoubt,
  submitFeedback,
} from './server/store.ts';
import { buildEvaluationSummary } from './server/evaluationService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FOLLOWUP_INSTRUCTIONS: Record<string, string> = {
  explain_more:
    'Rewrite your previous answer so it is SIMPLER and easier to ' +
    'understand, as if explaining to a complete beginner. Keep the four ' +
    'sections and keep technical terms in English.',
  more_example:
    'Keep your previous answer but ADD one more distinct, relatable ' +
    'practical example. Keep the four sections and keep technical terms ' +
    'in English.',
};

function getUserId(req: Request): string {
  const raw = req.header('X-User-Id') ?? undefined;
  return normaliseUserId(raw);
}

function normaliseSubject(value: unknown): string {
  if (typeof value === 'string' && (SUBJECTS as readonly string[]).includes(value)) {
    return value;
  }
  return 'Other';
}

function normaliseLevel(value: unknown): string {
  if (
    typeof value === 'string' &&
    (STUDENT_LEVELS as readonly string[]).includes(value)
  ) {
    return value;
  }
  return 'Beginner';
}

function normaliseMode(value: unknown): string {
  const raw = typeof value === 'string' ? value.toLowerCase() : 'auto';
  return ['auto', 'live', 'seed'].includes(raw) ? raw : 'auto';
}

function asyncHandler(
  fn: (req: Request, res: Response) => Promise<void> | void,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res)).catch(next);
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const api = express.Router();

  // GET /api/v1/health
  api.get('/health', (_req, res) => {
    const llmStatus = liveProviderStatus();
    const missing = missingCredentials();
    const dbConfigured = Boolean(config.supabaseDbUrl);
    const overall = dbConfigured && llmStatus.configured ? 'ok' : 'degraded';

    res.json({
      status: overall,
      version: config.appVersion,
      environment: config.environment,
      database: {
        configured: dbConfigured,
        connected: false,
        detail: dbConfigured
          ? 'Direct TCP to external PostgreSQL is unavailable in this runtime; using in-memory store.'
          : 'Using in-memory store (data resets on restart).',
      },
      llm_provider: llmStatus,
      seed_mode_allowed: config.allowSeedMode,
      finetuned_available: finetunedAvailable(),
      missing_credentials: missing,
      timestamp: new Date().toISOString(),
    });
  });

  // POST /api/v1/chat
  api.post(
    '/chat',
    asyncHandler(async (req, res) => {
      const userId = getUserId(req);
      rateLimiter.check(userId);

      const question = sanitiseQuestion(req.body?.message);
      assertSafeQuestion(question);

      const requestedSubject = normaliseSubject(req.body?.subject);
      const level = normaliseLevel(req.body?.level);
      const mode = normaliseMode(req.body?.mode);
      const conversationId =
        typeof req.body?.conversation_id === 'string' &&
        req.body.conversation_id.trim()
          ? req.body.conversation_id.trim()
          : null;

      if (conversationId && !isValidUuid(conversationId)) {
        throw new AppError(422, 'conversation_id must be a valid UUID.');
      }

      const language = detectLanguage(question);
      const subject = resolveSubject(requestedSubject, question);

      const { conversation, history } = getOrCreateConversation({
        userId,
        conversationId,
        question,
        subject,
        level,
      });

      const prompt = buildPrompt({
        question,
        subject,
        level,
        language,
        conversationHistory: history,
      });

      const routed = await routeModel({
        systemPrompt: prompt.system,
        userPrompt: prompt.user,
        question,
        subject,
        level,
        language,
        requestedMode: mode,
      });

      const validation = validateAnswer(routed.response.text);

      const userMessage = addMessage({
        conversationId: conversation.id,
        role: 'user',
        content: question,
        modelMode: 'n/a',
      });
      const answerMessage = addMessage({
        conversationId: conversation.id,
        role: 'assistant',
        content: routed.response.text,
        modelMode: routed.mode,
      });
      addModelLog({
        messageId: answerMessage.id,
        provider: routed.response.provider,
        modelName: routed.response.modelName,
        latencyMs: routed.response.latencyMs,
        estimatedCost: routed.response.estimatedCost,
      });

      res.json({
        conversation_id: conversation.id,
        user_message_id: userMessage.id,
        answer_message_id: answerMessage.id,
        answer_sections: validation.sections,
        answer_text: routed.response.text,
        model_mode: routed.mode,
        model_name: routed.response.modelName,
        provider: routed.response.provider,
        latency_ms: routed.response.latencyMs,
        language_detected: language,
        subject,
        level,
        format_ok: validation.formatOk,
        warnings: validation.warnings,
        created_at: answerMessage.createdAt,
      });
    }),
  );

  // POST /api/v1/chat/followup
  api.post(
    '/chat/followup',
    asyncHandler(async (req, res) => {
      const userId = getUserId(req);
      rateLimiter.check(userId);

      const messageId =
        typeof req.body?.message_id === 'string' ? req.body.message_id.trim() : '';
      if (!isValidUuid(messageId)) {
        throw new AppError(422, 'message_id must be a valid UUID.');
      }

      const action =
        typeof req.body?.action === 'string' ? req.body.action.trim() : '';
      if (!(action in FOLLOWUP_INSTRUCTIONS)) {
        throw new AppError(
          422,
          "action must be one of ['explain_more', 'more_example']",
        );
      }

      const subject = normaliseSubject(req.body?.subject);
      const level = normaliseLevel(req.body?.level);

      const { conversation, precedingQuestion } = getOwnedAssistantMessage(
        messageId,
        userId,
      );
      const question = precedingQuestion?.content ?? 'the previous question';
      const language = detectLanguage(question);

      const { history } = getOrCreateConversation({
        userId,
        conversationId: conversation.id,
        question,
        subject,
        level,
      });

      const prompt = buildPrompt({
        question,
        subject,
        level,
        language,
        conversationHistory: history,
        extraInstruction: FOLLOWUP_INSTRUCTIONS[action],
      });

      const routed = await routeModel({
        systemPrompt: prompt.system,
        userPrompt: prompt.user,
        question,
        subject,
        level,
        language,
        requestedMode: 'auto',
      });

      const validation = validateAnswer(routed.response.text);
      const answerMessage = addMessage({
        conversationId: conversation.id,
        role: 'assistant',
        content: routed.response.text,
        modelMode: routed.mode,
      });
      addModelLog({
        messageId: answerMessage.id,
        provider: routed.response.provider,
        modelName: routed.response.modelName,
        latencyMs: routed.response.latencyMs,
        estimatedCost: routed.response.estimatedCost,
      });

      res.json({
        conversation_id: conversation.id,
        user_message_id: precedingQuestion?.id ?? answerMessage.id,
        answer_message_id: answerMessage.id,
        answer_sections: validation.sections,
        answer_text: routed.response.text,
        model_mode: routed.mode,
        model_name: routed.response.modelName,
        provider: routed.response.provider,
        latency_ms: routed.response.latencyMs,
        language_detected: language,
        subject,
        level,
        format_ok: validation.formatOk,
        warnings: validation.warnings,
        created_at: answerMessage.createdAt,
      });
    }),
  );

  // POST /api/v1/feedback
  api.post(
    '/feedback',
    asyncHandler((req, res) => {
      const userId = getUserId(req);
      const messageId =
        typeof req.body?.message_id === 'string' ? req.body.message_id.trim() : '';
      if (!isValidUuid(messageId)) {
        throw new AppError(422, 'message_id must be a valid UUID.');
      }
      const rating =
        typeof req.body?.rating === 'number' ? req.body.rating : undefined;
      const feedbackType =
        typeof req.body?.feedback_type === 'string'
          ? (req.body.feedback_type as FeedbackType)
          : null;

      res.json(
        submitFeedback({ userId, messageId, rating, feedbackType }),
      );
    }),
  );

  // GET /api/v1/history
  api.get(
    '/history',
    asyncHandler((req, res) => {
      const userId = getUserId(req);
      const limit = Math.min(
        200,
        Math.max(1, Number.parseInt(String(req.query.limit ?? '50'), 10) || 50),
      );
      res.json(listConversations(userId, limit));
    }),
  );

  // GET /api/v1/history/:conversationId
  api.get(
    '/history/:conversationId',
    asyncHandler((req, res) => {
      const userId = getUserId(req);
      const conversationId = String(req.params.conversationId ?? '');
      if (!isValidUuid(conversationId)) {
        throw new AppError(422, 'conversation_id must be a valid UUID.');
      }
      res.json(getConversationDetail(conversationId, userId));
    }),
  );

  // DELETE /api/v1/history/:conversationId
  api.delete(
    '/history/:conversationId',
    asyncHandler((req, res) => {
      const userId = getUserId(req);
      const conversationId = String(req.params.conversationId ?? '');
      if (!isValidUuid(conversationId)) {
        throw new AppError(422, 'conversation_id must be a valid UUID.');
      }
      res.json(deleteConversation(conversationId, userId));
    }),
  );

  // POST /api/v1/saved
  api.post(
    '/saved',
    asyncHandler((req, res) => {
      const userId = getUserId(req);
      const messageId =
        typeof req.body?.message_id === 'string' ? req.body.message_id.trim() : '';
      if (!isValidUuid(messageId)) {
        throw new AppError(422, 'message_id must be a valid UUID.');
      }
      const note =
        typeof req.body?.note === 'string' ? req.body.note.slice(0, 1000) : null;
      res.json(saveDoubt({ userId, messageId, note }));
    }),
  );

  // GET /api/v1/saved
  api.get(
    '/saved',
    asyncHandler((req, res) => {
      const userId = getUserId(req);
      const limit = Math.min(
        500,
        Math.max(1, Number.parseInt(String(req.query.limit ?? '100'), 10) || 100),
      );
      res.json(listSaved(userId, limit));
    }),
  );

  // DELETE /api/v1/saved/:savedId
  api.delete(
    '/saved/:savedId',
    asyncHandler((req, res) => {
      const userId = getUserId(req);
      const savedId = String(req.params.savedId ?? '');
      if (!isValidUuid(savedId)) {
        throw new AppError(422, 'saved_id must be a valid UUID.');
      }
      res.json(deleteSaved(savedId, userId));
    }),
  );

  // GET /api/v1/metrics
  api.get('/metrics', (_req, res) => {
    res.json(computeMetrics());
  });

  // GET /api/v1/evaluation/summary
  api.get('/evaluation/summary', (_req, res) => {
    res.json(buildEvaluationSummary());
  });

  app.use('/api/v1', api);

  // Lightweight /docs endpoint mirroring FastAPI link in Settings
  app.get('/docs', (_req, res) => {
    res.json({
      title: 'BolBodh API',
      version: config.appVersion,
      endpoints: [
        'GET /api/v1/health',
        'POST /api/v1/chat',
        'POST /api/v1/chat/followup',
        'POST /api/v1/feedback',
        'GET /api/v1/history',
        'GET /api/v1/history/:conversationId',
        'DELETE /api/v1/history/:conversationId',
        'POST /api/v1/saved',
        'GET /api/v1/saved',
        'DELETE /api/v1/saved/:savedId',
        'GET /api/v1/metrics',
        'GET /api/v1/evaluation/summary',
      ],
    });
  });

  // Error handler for API routes
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.status).json({ error: { message: err.message } });
      return;
    }
    console.error('[BolBodh API Error]', err);
    res.status(500).json({ error: { message: 'Internal server error.' } });
  });

  const isProd = process.env.NODE_ENV === 'production';
  let vite: Awaited<ReturnType<typeof createViteServer>> | null = null;
  if (!isProd) {
    vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        host: '0.0.0.0',
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(config.port, '0.0.0.0', () => {
    console.log(
      `BolBodh server running on http://0.0.0.0:${config.port} (http://localhost:${config.port}) [${isProd ? 'production' : 'development'}]`,
    );
  });

  const shutdown = () => {
    httpServer.close(() => {
      if (vite) {
        void vite.close().finally(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start BolBodh server:', err);
  process.exit(1);
});
