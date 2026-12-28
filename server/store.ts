import { randomUUID } from 'node:crypto';
import type { FeedbackType, ModelMode } from './constants.ts';
import { AppError } from './security.ts';

export interface StoredConversation {
  id: string;
  userId: string;
  title: string;
  subject: string;
  studentLevel: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  modelMode: string;
  createdAt: string;
}

export interface StoredFeedback {
  id: string;
  messageId: string;
  rating: number;
  feedbackType: FeedbackType | null;
  createdAt: string;
}

export interface StoredModelLog {
  id: string;
  messageId: string;
  provider: string;
  modelName: string;
  latencyMs: number;
  estimatedCost: number | null;
  status: string;
  createdAt: string;
}

export interface StoredSavedDoubt {
  id: string;
  userId: string;
  messageId: string;
  note: string | null;
  createdAt: string;
}

const conversations = new Map<string, StoredConversation>();
const messages = new Map<string, StoredMessage>();
const feedbackByMessage = new Map<string, StoredFeedback>();
const modelLogs: StoredModelLog[] = [];
const savedDoubts = new Map<string, StoredSavedDoubt>();

const EXCERPT_CHARS = 280;

export function deriveTitle(question: string): string {
  const title = question.trim().replace(/\n+/g, ' ');
  return title.length > 80 ? `${title.slice(0, 77)}...` : title;
}

export function getOrCreateConversation(params: {
  userId: string;
  conversationId?: string | null;
  question: string;
  subject: string;
  level: string;
}): { conversation: StoredConversation; history: Array<{ role: string; content: string }> } {
  if (params.conversationId) {
    const existing = conversations.get(params.conversationId);
    if (!existing || existing.userId !== params.userId) {
      throw new AppError(404, 'Conversation not found.');
    }
    const history = getMessagesForConversation(existing.id).map((m) => ({
      role: m.role,
      content: m.content,
    }));
    existing.subject = params.subject;
    existing.studentLevel = params.level;
    existing.updatedAt = new Date().toISOString();
    return { conversation: existing, history };
  }

  const now = new Date().toISOString();
  const created: StoredConversation = {
    id: randomUUID(),
    userId: params.userId,
    title: deriveTitle(params.question),
    subject: params.subject,
    studentLevel: params.level,
    createdAt: now,
    updatedAt: now,
  };
  conversations.set(created.id, created);
  return { conversation: created, history: [] };
}

export function getMessagesForConversation(conversationId: string): StoredMessage[] {
  return Array.from(messages.values())
    .filter((m) => m.conversationId === conversationId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function listRawConversationsForUser(userId: string): StoredConversation[] {
  return Array.from(conversations.values()).filter((c) => c.userId === userId);
}

export function listRawFeedbackMap(): ReadonlyMap<string, StoredFeedback> {
  return feedbackByMessage;
}

export function listRawSavedForUser(userId: string): StoredSavedDoubt[] {
  return Array.from(savedDoubts.values()).filter((s) => s.userId === userId);
}

export function addMessage(params: {
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  modelMode: ModelMode | 'n/a';
}): StoredMessage {
  const msg: StoredMessage = {
    id: randomUUID(),
    conversationId: params.conversationId,
    role: params.role,
    content: params.content,
    modelMode: params.modelMode,
    createdAt: new Date().toISOString(),
  };
  messages.set(msg.id, msg);
  const conv = conversations.get(params.conversationId);
  if (conv) {
    conv.updatedAt = msg.createdAt;
  }
  return msg;
}

export function addModelLog(params: {
  messageId: string;
  provider: string;
  modelName: string;
  latencyMs: number;
  estimatedCost: number | null;
}): void {
  modelLogs.push({
    id: randomUUID(),
    messageId: params.messageId,
    provider: params.provider,
    modelName: params.modelName,
    latencyMs: params.latencyMs,
    estimatedCost: params.estimatedCost,
    status: 'success',
    createdAt: new Date().toISOString(),
  });
}

export function getOwnedAssistantMessage(messageId: string, userId: string): {
  message: StoredMessage;
  conversation: StoredConversation;
  precedingQuestion: StoredMessage | null;
} {
  const msg = messages.get(messageId);
  if (!msg || msg.role !== 'assistant') {
    throw new AppError(404, 'Answer message not found.');
  }
  const conv = conversations.get(msg.conversationId);
  if (!conv || conv.userId !== userId) {
    throw new AppError(404, 'Answer message not found.');
  }
  const preceding =
    getMessagesForConversation(conv.id)
      .filter((m) => m.role === 'user' && m.createdAt <= msg.createdAt)
      .at(-1) ?? null;

  return { message: msg, conversation: conv, precedingQuestion: preceding };
}

function getOwnedMessage(messageId: string, userId: string): StoredMessage {
  const msg = messages.get(messageId);
  if (!msg) {
    throw new AppError(404, 'Message not found.');
  }
  const conv = conversations.get(msg.conversationId);
  if (!conv || conv.userId !== userId) {
    throw new AppError(404, 'Message not found.');
  }
  return msg;
}

export function listConversations(userId: string, limit = 50) {
  const all = Array.from(conversations.values())
    .filter((c) => c.userId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const items = all.slice(0, limit).map((c) => ({
    id: c.id,
    title: c.title,
    subject: c.subject,
    student_level: c.studentLevel,
    message_count: getMessagesForConversation(c.id).length,
    created_at: c.createdAt,
    updated_at: c.updatedAt,
  }));

  return { total: all.length, conversations: items };
}

export function getConversationDetail(conversationId: string, userId: string) {
  const conv = conversations.get(conversationId);
  if (!conv || conv.userId !== userId) {
    throw new AppError(404, 'Conversation not found.');
  }
  const msgs = getMessagesForConversation(conv.id).map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    model_mode: m.modelMode,
    created_at: m.createdAt,
    feedback_rating: feedbackByMessage.get(m.id)?.rating ?? null,
  }));

  return {
    id: conv.id,
    title: conv.title,
    subject: conv.subject,
    student_level: conv.studentLevel,
    created_at: conv.createdAt,
    updated_at: conv.updatedAt,
    messages: msgs,
  };
}

export function deleteConversation(conversationId: string, userId: string) {
  const conv = conversations.get(conversationId);
  if (!conv || conv.userId !== userId) {
    throw new AppError(404, 'Conversation not found.');
  }
  const msgIds = new Set(
    Array.from(messages.values())
      .filter((m) => m.conversationId === conversationId)
      .map((m) => m.id),
  );
  for (const id of msgIds) {
    messages.delete(id);
    feedbackByMessage.delete(id);
  }
  for (const [savedId, saved] of savedDoubts.entries()) {
    if (msgIds.has(saved.messageId)) {
      savedDoubts.delete(savedId);
    }
  }
  conversations.delete(conversationId);
  return { deleted: true, conversation_id: conversationId };
}

const TYPE_TO_RATING: Record<FeedbackType, number> = {
  thumbs_up: 1,
  thumbs_down: -1,
  explain_more: 0,
  more_example: 0,
};

export function submitFeedback(params: {
  userId: string;
  messageId: string;
  rating?: number;
  feedbackType?: FeedbackType | null;
}) {
  getOwnedMessage(params.messageId, params.userId);
  let rating = params.rating ?? 0;
  const feedbackType = params.feedbackType ?? null;

  if (feedbackType !== null) {
    if (!(feedbackType in TYPE_TO_RATING)) {
      throw new AppError(
        422,
        "feedback_type must be one of 'thumbs_up', 'thumbs_down', 'explain_more', 'more_example'.",
      );
    }
    const derived = TYPE_TO_RATING[feedbackType];
    if (derived !== 0) rating = derived;
  }

  const existing = feedbackByMessage.get(params.messageId);
  const updated = Boolean(existing);
  const record: StoredFeedback = existing
    ? { ...existing, rating, feedbackType }
    : {
        id: randomUUID(),
        messageId: params.messageId,
        rating,
        feedbackType,
        createdAt: new Date().toISOString(),
      };
  feedbackByMessage.set(params.messageId, record);

  return {
    id: record.id,
    message_id: record.messageId,
    rating: record.rating,
    feedback_type: record.feedbackType,
    created_at: record.createdAt,
    updated,
  };
}

function buildSavedOut(saved: StoredSavedDoubt) {
  const msg = messages.get(saved.messageId);
  const conv = msg ? conversations.get(msg.conversationId) : undefined;
  const question =
    msg && conv
      ? getMessagesForConversation(conv.id)
          .filter((m) => m.role === 'user' && m.createdAt <= msg.createdAt)
          .at(-1)?.content ?? null
      : null;
  const excerpt = msg
    ? msg.content.slice(0, EXCERPT_CHARS) +
      (msg.content.length > EXCERPT_CHARS ? '…' : '')
    : null;

  return {
    id: saved.id,
    message_id: saved.messageId,
    note: saved.note,
    subject: conv?.subject ?? null,
    student_level: conv?.studentLevel ?? null,
    question,
    answer_excerpt: excerpt,
    model_mode: msg?.modelMode ?? null,
    created_at: saved.createdAt,
  };
}

export function saveDoubt(params: {
  userId: string;
  messageId: string;
  note?: string | null;
}) {
  getOwnedMessage(params.messageId, params.userId);
  let existing = Array.from(savedDoubts.values()).find(
    (s) => s.userId === params.userId && s.messageId === params.messageId,
  );
  if (!existing) {
    existing = {
      id: randomUUID(),
      userId: params.userId,
      messageId: params.messageId,
      note: params.note ?? null,
      createdAt: new Date().toISOString(),
    };
    savedDoubts.set(existing.id, existing);
  } else if (params.note !== undefined) {
    existing.note = params.note;
  }
  return buildSavedOut(existing);
}

export function listSaved(userId: string, limit = 100) {
  const items = Array.from(savedDoubts.values())
    .filter((s) => s.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit)
    .map(buildSavedOut);
  return { total: items.length, items };
}

export function deleteSaved(savedId: string, userId: string) {
  const existing = savedDoubts.get(savedId);
  if (!existing || existing.userId !== userId) {
    throw new AppError(404, 'Saved doubt not found.');
  }
  savedDoubts.delete(savedId);
  return { deleted: true, saved_doubt_id: savedId };
}

function percentile(sorted: number[], p: number): number | null {
  if (!sorted.length) return null;
  const idx = (sorted.length - 1) * p;
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (idx - lower);
}

export function computeMetrics() {
  const allMsgs = Array.from(messages.values());
  const totalQuestions = allMsgs.filter((m) => m.role === 'user').length;
  const assistantMsgs = allMsgs.filter((m) => m.role === 'assistant');
  const totalAnswers = assistantMsgs.length;

  const allFeedback = Array.from(feedbackByMessage.values());
  const thumbsUp = allFeedback.filter((f) => f.rating === 1).length;
  const thumbsDown = allFeedback.filter((f) => f.rating === -1).length;
  const rated = thumbsUp + thumbsDown;
  const satisfactionRate = rated ? Math.round((thumbsUp / rated) * 1000) / 1000 : null;

  const successfulLogs = modelLogs.filter((l) => l.status === 'success');
  const latencies = successfulLogs
    .map((l) => l.latencyMs)
    .sort((a, b) => a - b);
  const p50 = percentile(latencies, 0.5);
  const p95 = percentile(latencies, 0.95);
  const avgLatency = latencies.length
    ? latencies.reduce((s, n) => s + n, 0) / latencies.length
    : null;

  const totalCost = modelLogs.reduce((s, l) => s + (l.estimatedCost ?? 0), 0);
  const avgCost = totalAnswers
    ? Math.round((totalCost / totalAnswers) * 1_000_000) / 1_000_000
    : null;

  const modeCounts: Record<string, number> = {};
  for (const m of assistantMsgs) {
    modeCounts[m.modelMode] = (modeCounts[m.modelMode] ?? 0) + 1;
  }

  return {
    total_conversations: conversations.size,
    total_questions: totalQuestions,
    total_answers: totalAnswers,
    feedback_count: allFeedback.length,
    thumbs_up: thumbsUp,
    thumbs_down: thumbsDown,
    satisfaction_rate: satisfactionRate,
    latency_ms: {
      p50: p50 !== null ? Math.round(p50 * 100) / 100 : null,
      p95: p95 !== null ? Math.round(p95 * 100) / 100 : null,
      average: avgLatency !== null ? Math.round(avgLatency * 100) / 100 : null,
      samples: latencies.length,
    },
    total_estimated_cost: Math.round(totalCost * 1_000_000) / 1_000_000,
    average_cost_per_answer: avgCost,
    model_mode_counts: modeCounts,
    updated_at: new Date().toISOString(),
  };
}
