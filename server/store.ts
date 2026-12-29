import { randomUUID } from 'node:crypto';
import type { FeedbackType, ModelMode } from './constants.ts';
import { dbQuery, withDbFallback } from './db.ts';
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

// In-memory fallback used when SUPABASE_DB_URL is unset or temporarily unreachable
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

function mapConversationRow(row: Record<string, unknown>): StoredConversation {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    subject: String(row.subject),
    studentLevel: String(row.student_level),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapMessageRow(row: Record<string, unknown>): StoredMessage {
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    role: row.role === 'user' ? 'user' : 'assistant',
    content: String(row.content),
    modelMode: String(row.model_mode),
    createdAt: String(row.created_at),
  };
}

function getMemoryMessagesForConversation(conversationId: string): StoredMessage[] {
  return Array.from(messages.values())
    .filter((m) => m.conversationId === conversationId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function getOrCreateConversation(params: {
  userId: string;
  conversationId?: string | null;
  question: string;
  subject: string;
  level: string;
}): Promise<{ conversation: StoredConversation; history: Array<{ role: string; content: string }> }> {
  return withDbFallback(
    async () => {
      if (params.conversationId) {
        const existingRes = await dbQuery(
          `SELECT id, user_id, title, subject, student_level, created_at, updated_at
             FROM bb_conversations
            WHERE id = $1 AND user_id = $2`,
          [params.conversationId, params.userId],
        );
        if (existingRes.rowCount === 0) {
          throw new AppError(404, 'Conversation not found.');
        }
        const existing = mapConversationRow(existingRes.rows[0]);
        const msgsRes = await dbQuery(
          `SELECT id, conversation_id, role, content, model_mode, created_at
             FROM bb_messages
            WHERE conversation_id = $1
            ORDER BY created_at ASC`,
          [existing.id],
        );
        const now = new Date().toISOString();
        await dbQuery(
          `UPDATE bb_conversations
              SET subject = $1, student_level = $2, updated_at = $3
            WHERE id = $4 AND user_id = $5`,
          [params.subject, params.level, now, existing.id, params.userId],
        );
        existing.subject = params.subject;
        existing.studentLevel = params.level;
        existing.updatedAt = now;
        return {
          conversation: existing,
          history: msgsRes.rows.map((r) => ({
            role: r.role === 'user' ? 'user' : 'assistant',
            content: String(r.content),
          })),
        };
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
      await dbQuery(
        `INSERT INTO bb_conversations (id, user_id, title, subject, student_level, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          created.id,
          created.userId,
          created.title,
          created.subject,
          created.studentLevel,
          created.createdAt,
          created.updatedAt,
        ],
      );
      return { conversation: created, history: [] };
    },
    () => {
      if (params.conversationId) {
        const existing = conversations.get(params.conversationId);
        if (!existing || existing.userId !== params.userId) {
          throw new AppError(404, 'Conversation not found.');
        }
        const history = getMemoryMessagesForConversation(existing.id).map((m) => ({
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
    },
  );
}

export async function getMessagesForConversation(conversationId: string): Promise<StoredMessage[]> {
  return withDbFallback(
    async () => {
      const res = await dbQuery(
        `SELECT id, conversation_id, role, content, model_mode, created_at
           FROM bb_messages
          WHERE conversation_id = $1
          ORDER BY created_at ASC`,
        [conversationId],
      );
      return res.rows.map(mapMessageRow);
    },
    () => getMemoryMessagesForConversation(conversationId),
  );
}

export async function listRawConversationsForUser(userId: string): Promise<StoredConversation[]> {
  return withDbFallback(
    async () => {
      const res = await dbQuery(
        `SELECT id, user_id, title, subject, student_level, created_at, updated_at
           FROM bb_conversations
          WHERE user_id = $1
          ORDER BY updated_at DESC`,
        [userId],
      );
      return res.rows.map(mapConversationRow);
    },
    () => Array.from(conversations.values()).filter((c) => c.userId === userId),
  );
}

export async function listRawFeedbackMapForUser(
  userId: string,
): Promise<ReadonlyMap<string, StoredFeedback>> {
  return withDbFallback(
    async () => {
      const res = await dbQuery(
        `SELECT f.id, f.message_id, f.rating, f.feedback_type, f.created_at
           FROM bb_feedback f
           JOIN bb_messages m ON m.id = f.message_id
           JOIN bb_conversations c ON c.id = m.conversation_id
          WHERE c.user_id = $1`,
        [userId],
      );
      const map = new Map<string, StoredFeedback>();
      for (const row of res.rows) {
        map.set(String(row.message_id), {
          id: String(row.id),
          messageId: String(row.message_id),
          rating: Number(row.rating),
          feedbackType: row.feedback_type ? (String(row.feedback_type) as FeedbackType) : null,
          createdAt: String(row.created_at),
        });
      }
      return map;
    },
    () => feedbackByMessage,
  );
}

export async function listRawSavedForUser(userId: string): Promise<StoredSavedDoubt[]> {
  return withDbFallback(
    async () => {
      const res = await dbQuery(
        `SELECT id, user_id, message_id, note, created_at
           FROM bb_saved_doubts
          WHERE user_id = $1
          ORDER BY created_at DESC`,
        [userId],
      );
      return res.rows.map((row) => ({
        id: String(row.id),
        userId: String(row.user_id),
        messageId: String(row.message_id),
        note: row.note !== null && row.note !== undefined ? String(row.note) : null,
        createdAt: String(row.created_at),
      }));
    },
    () => Array.from(savedDoubts.values()).filter((s) => s.userId === userId),
  );
}

export async function addMessage(params: {
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  modelMode: ModelMode | 'n/a';
}): Promise<StoredMessage> {
  const msg: StoredMessage = {
    id: randomUUID(),
    conversationId: params.conversationId,
    role: params.role,
    content: params.content,
    modelMode: params.modelMode,
    createdAt: new Date().toISOString(),
  };

  return withDbFallback(
    async () => {
      await dbQuery(
        `INSERT INTO bb_messages (id, conversation_id, role, content, model_mode, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [msg.id, msg.conversationId, msg.role, msg.content, msg.modelMode, msg.createdAt],
      );
      await dbQuery(
        `UPDATE bb_conversations SET updated_at = $1 WHERE id = $2`,
        [msg.createdAt, msg.conversationId],
      );
      return msg;
    },
    () => {
      messages.set(msg.id, msg);
      const conv = conversations.get(params.conversationId);
      if (conv) {
        conv.updatedAt = msg.createdAt;
      }
      return msg;
    },
  );
}

export async function addModelLog(params: {
  messageId: string;
  provider: string;
  modelName: string;
  latencyMs: number;
  estimatedCost: number | null;
}): Promise<void> {
  const id = randomUUID();
  const createdAt = new Date().toISOString();

  return withDbFallback(
    async () => {
      await dbQuery(
        `INSERT INTO bb_model_logs (id, message_id, provider, model_name, latency_ms, estimated_cost, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'success', $7)`,
        [
          id,
          params.messageId,
          params.provider,
          params.modelName,
          params.latencyMs,
          params.estimatedCost,
          createdAt,
        ],
      );
    },
    () => {
      modelLogs.push({
        id,
        messageId: params.messageId,
        provider: params.provider,
        modelName: params.modelName,
        latencyMs: params.latencyMs,
        estimatedCost: params.estimatedCost,
        status: 'success',
        createdAt,
      });
    },
  );
}

export async function getOwnedAssistantMessage(messageId: string, userId: string): Promise<{
  message: StoredMessage;
  conversation: StoredConversation;
  precedingQuestion: StoredMessage | null;
}> {
  return withDbFallback(
    async () => {
      const res = await dbQuery(
        `SELECT m.id, m.conversation_id, m.role, m.content, m.model_mode, m.created_at,
                c.user_id, c.title, c.subject, c.student_level,
                c.created_at AS c_created_at, c.updated_at AS c_updated_at
           FROM bb_messages m
           JOIN bb_conversations c ON c.id = m.conversation_id
          WHERE m.id = $1 AND m.role = 'assistant' AND c.user_id = $2`,
        [messageId, userId],
      );
      if (res.rowCount === 0) {
        throw new AppError(404, 'Answer message not found.');
      }
      const row = res.rows[0];
      const message = mapMessageRow(row);
      const conversation: StoredConversation = {
        id: String(row.conversation_id),
        userId: String(row.user_id),
        title: String(row.title),
        subject: String(row.subject),
        studentLevel: String(row.student_level),
        createdAt: String(row.c_created_at),
        updatedAt: String(row.c_updated_at),
      };
      const prevRes = await dbQuery(
        `SELECT id, conversation_id, role, content, model_mode, created_at
           FROM bb_messages
          WHERE conversation_id = $1 AND role = 'user' AND created_at <= $2
          ORDER BY created_at DESC
          LIMIT 1`,
        [conversation.id, message.createdAt],
      );
      const precedingQuestion = prevRes.rowCount ? mapMessageRow(prevRes.rows[0]) : null;
      return { message, conversation, precedingQuestion };
    },
    () => {
      const msg = messages.get(messageId);
      if (!msg || msg.role !== 'assistant') {
        throw new AppError(404, 'Answer message not found.');
      }
      const conv = conversations.get(msg.conversationId);
      if (!conv || conv.userId !== userId) {
        throw new AppError(404, 'Answer message not found.');
      }
      const preceding =
        getMemoryMessagesForConversation(conv.id)
          .filter((m) => m.role === 'user' && m.createdAt <= msg.createdAt)
          .at(-1) ?? null;

      return { message: msg, conversation: conv, precedingQuestion: preceding };
    },
  );
}

async function getOwnedMessage(messageId: string, userId: string): Promise<StoredMessage> {
  return withDbFallback(
    async () => {
      const res = await dbQuery(
        `SELECT m.id, m.conversation_id, m.role, m.content, m.model_mode, m.created_at
           FROM bb_messages m
           JOIN bb_conversations c ON c.id = m.conversation_id
          WHERE m.id = $1 AND c.user_id = $2`,
        [messageId, userId],
      );
      if (res.rowCount === 0) {
        throw new AppError(404, 'Message not found.');
      }
      return mapMessageRow(res.rows[0]);
    },
    () => {
      const msg = messages.get(messageId);
      if (!msg) {
        throw new AppError(404, 'Message not found.');
      }
      const conv = conversations.get(msg.conversationId);
      if (!conv || conv.userId !== userId) {
        throw new AppError(404, 'Message not found.');
      }
      return msg;
    },
  );
}

export async function listConversations(userId: string, limit = 50) {
  return withDbFallback(
    async () => {
      const countRes = await dbQuery(
        `SELECT COUNT(*)::int AS total FROM bb_conversations WHERE user_id = $1`,
        [userId],
      );
      const total = Number(countRes.rows[0]?.total ?? 0);
      const res = await dbQuery(
        `SELECT c.id, c.title, c.subject, c.student_level, c.created_at, c.updated_at,
                COUNT(m.id)::int AS message_count
           FROM bb_conversations c
           LEFT JOIN bb_messages m ON m.conversation_id = c.id
          WHERE c.user_id = $1
          GROUP BY c.id
          ORDER BY c.updated_at DESC
          LIMIT $2`,
        [userId, limit],
      );
      return {
        total,
        conversations: res.rows.map((row) => ({
          id: String(row.id),
          title: String(row.title),
          subject: String(row.subject),
          student_level: String(row.student_level),
          message_count: Number(row.message_count ?? 0),
          created_at: String(row.created_at),
          updated_at: String(row.updated_at),
        })),
      };
    },
    () => {
      const all = Array.from(conversations.values())
        .filter((c) => c.userId === userId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

      const items = all.slice(0, limit).map((c) => ({
        id: c.id,
        title: c.title,
        subject: c.subject,
        student_level: c.studentLevel,
        message_count: getMemoryMessagesForConversation(c.id).length,
        created_at: c.createdAt,
        updated_at: c.updatedAt,
      }));

      return { total: all.length, conversations: items };
    },
  );
}

export async function getConversationDetail(conversationId: string, userId: string) {
  return withDbFallback(
    async () => {
      const convRes = await dbQuery(
        `SELECT id, user_id, title, subject, student_level, created_at, updated_at
           FROM bb_conversations
          WHERE id = $1 AND user_id = $2`,
        [conversationId, userId],
      );
      if (convRes.rowCount === 0) {
        throw new AppError(404, 'Conversation not found.');
      }
      const conv = mapConversationRow(convRes.rows[0]);
      const msgsRes = await dbQuery(
        `SELECT m.id, m.role, m.content, m.model_mode, m.created_at, f.rating AS feedback_rating
           FROM bb_messages m
           LEFT JOIN bb_feedback f ON f.message_id = m.id
          WHERE m.conversation_id = $1
          ORDER BY m.created_at ASC`,
        [conversationId],
      );
      return {
        id: conv.id,
        title: conv.title,
        subject: conv.subject,
        student_level: conv.studentLevel,
        created_at: conv.createdAt,
        updated_at: conv.updatedAt,
        messages: msgsRes.rows.map((m) => ({
          id: String(m.id),
          role: m.role === 'user' ? 'user' : 'assistant',
          content: String(m.content),
          model_mode: String(m.model_mode),
          created_at: String(m.created_at),
          feedback_rating:
            m.feedback_rating !== null && m.feedback_rating !== undefined
              ? Number(m.feedback_rating)
              : null,
        })),
      };
    },
    () => {
      const conv = conversations.get(conversationId);
      if (!conv || conv.userId !== userId) {
        throw new AppError(404, 'Conversation not found.');
      }
      const msgs = getMemoryMessagesForConversation(conv.id).map((m) => ({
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
    },
  );
}

export async function deleteConversation(conversationId: string, userId: string) {
  return withDbFallback(
    async () => {
      const res = await dbQuery(
        `DELETE FROM bb_conversations WHERE id = $1 AND user_id = $2`,
        [conversationId, userId],
      );
      if (res.rowCount === 0) {
        throw new AppError(404, 'Conversation not found.');
      }
      return { deleted: true, conversation_id: conversationId };
    },
    () => {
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
    },
  );
}

const TYPE_TO_RATING: Record<FeedbackType, number> = {
  thumbs_up: 1,
  thumbs_down: -1,
  explain_more: 0,
  more_example: 0,
};

export async function submitFeedback(params: {
  userId: string;
  messageId: string;
  rating?: number;
  feedbackType?: FeedbackType | null;
}) {
  await getOwnedMessage(params.messageId, params.userId);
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

  return withDbFallback(
    async () => {
      const existingRes = await dbQuery(
        `SELECT id, created_at FROM bb_feedback WHERE message_id = $1`,
        [params.messageId],
      );
      const updated = (existingRes.rowCount ?? 0) > 0;
      const id = updated ? String(existingRes.rows[0].id) : randomUUID();
      const createdAt = updated
        ? String(existingRes.rows[0].created_at)
        : new Date().toISOString();

      await dbQuery(
        `INSERT INTO bb_feedback (id, message_id, rating, feedback_type, created_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (message_id)
         DO UPDATE SET rating = EXCLUDED.rating, feedback_type = EXCLUDED.feedback_type`,
        [id, params.messageId, rating, feedbackType, createdAt],
      );
      return {
        id,
        message_id: params.messageId,
        rating,
        feedback_type: feedbackType,
        created_at: createdAt,
        updated,
      };
    },
    () => {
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
    },
  );
}

function buildSavedOut(saved: StoredSavedDoubt) {
  const msg = messages.get(saved.messageId);
  const conv = msg ? conversations.get(msg.conversationId) : undefined;
  const question =
    msg && conv
      ? getMemoryMessagesForConversation(conv.id)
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

async function buildSavedOutFromDb(savedId: string) {
  const res = await dbQuery(
    `SELECT s.id, s.message_id, s.note, s.created_at,
            m.content AS answer_content, m.model_mode, m.created_at AS msg_created_at,
            c.id AS conversation_id, c.subject, c.student_level,
            (SELECT u.content
               FROM bb_messages u
              WHERE u.conversation_id = c.id
                AND u.role = 'user'
                AND u.created_at <= m.created_at
              ORDER BY u.created_at DESC
              LIMIT 1) AS question
       FROM bb_saved_doubts s
       JOIN bb_messages m ON m.id = s.message_id
       JOIN bb_conversations c ON c.id = m.conversation_id
      WHERE s.id = $1`,
    [savedId],
  );
  const row = res.rows[0];
  const answer = row?.answer_content ? String(row.answer_content) : null;
  const excerpt = answer
    ? answer.slice(0, EXCERPT_CHARS) + (answer.length > EXCERPT_CHARS ? '…' : '')
    : null;
  return {
    id: String(row.id),
    message_id: String(row.message_id),
    note: row.note !== null && row.note !== undefined ? String(row.note) : null,
    subject: row.subject ? String(row.subject) : null,
    student_level: row.student_level ? String(row.student_level) : null,
    question: row.question ? String(row.question) : null,
    answer_excerpt: excerpt,
    model_mode: row.model_mode ? String(row.model_mode) : null,
    created_at: String(row.created_at),
  };
}

export async function saveDoubt(params: {
  userId: string;
  messageId: string;
  note?: string | null;
}) {
  await getOwnedMessage(params.messageId, params.userId);

  return withDbFallback(
    async () => {
      const existingRes = await dbQuery(
        `SELECT id FROM bb_saved_doubts WHERE user_id = $1 AND message_id = $2`,
        [params.userId, params.messageId],
      );
      let savedId: string;
      if ((existingRes.rowCount ?? 0) === 0) {
        savedId = randomUUID();
        await dbQuery(
          `INSERT INTO bb_saved_doubts (id, user_id, message_id, note, created_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [savedId, params.userId, params.messageId, params.note ?? null, new Date().toISOString()],
        );
      } else {
        savedId = String(existingRes.rows[0].id);
        if (params.note !== undefined) {
          await dbQuery(`UPDATE bb_saved_doubts SET note = $1 WHERE id = $2`, [
            params.note,
            savedId,
          ]);
        }
      }
      return buildSavedOutFromDb(savedId);
    },
    () => {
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
    },
  );
}

export async function listSaved(userId: string, limit = 100) {
  return withDbFallback(
    async () => {
      const res = await dbQuery(
        `SELECT s.id, s.message_id, s.note, s.created_at,
                m.content AS answer_content, m.model_mode,
                c.subject, c.student_level,
                (SELECT u.content
                   FROM bb_messages u
                  WHERE u.conversation_id = c.id
                    AND u.role = 'user'
                    AND u.created_at <= m.created_at
                  ORDER BY u.created_at DESC
                  LIMIT 1) AS question
           FROM bb_saved_doubts s
           JOIN bb_messages m ON m.id = s.message_id
           JOIN bb_conversations c ON c.id = m.conversation_id
          WHERE s.user_id = $1
          ORDER BY s.created_at DESC
          LIMIT $2`,
        [userId, limit],
      );
      const items = res.rows.map((row) => {
        const answer = row.answer_content ? String(row.answer_content) : null;
        const excerpt = answer
          ? answer.slice(0, EXCERPT_CHARS) + (answer.length > EXCERPT_CHARS ? '…' : '')
          : null;
        return {
          id: String(row.id),
          message_id: String(row.message_id),
          note: row.note !== null && row.note !== undefined ? String(row.note) : null,
          subject: row.subject ? String(row.subject) : null,
          student_level: row.student_level ? String(row.student_level) : null,
          question: row.question ? String(row.question) : null,
          answer_excerpt: excerpt,
          model_mode: row.model_mode ? String(row.model_mode) : null,
          created_at: String(row.created_at),
        };
      });
      return { total: items.length, items };
    },
    () => {
      const items = Array.from(savedDoubts.values())
        .filter((s) => s.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit)
        .map(buildSavedOut);
      return { total: items.length, items };
    },
  );
}

export async function deleteSaved(savedId: string, userId: string) {
  return withDbFallback(
    async () => {
      const res = await dbQuery(
        `DELETE FROM bb_saved_doubts WHERE id = $1 AND user_id = $2`,
        [savedId, userId],
      );
      if (res.rowCount === 0) {
        throw new AppError(404, 'Saved doubt not found.');
      }
      return { deleted: true, saved_doubt_id: savedId };
    },
    () => {
      const existing = savedDoubts.get(savedId);
      if (!existing || existing.userId !== userId) {
        throw new AppError(404, 'Saved doubt not found.');
      }
      savedDoubts.delete(savedId);
      return { deleted: true, saved_doubt_id: savedId };
    },
  );
}

function percentile(sorted: number[], p: number): number | null {
  if (!sorted.length) return null;
  const idx = (sorted.length - 1) * p;
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (idx - lower);
}

export async function computeMetrics(userId: string) {
  return withDbFallback(
    async () => {
      const convRes = await dbQuery(
        `SELECT COUNT(*)::int AS total FROM bb_conversations WHERE user_id = $1`,
        [userId],
      );
      const msgRes = await dbQuery(
        `SELECT m.role, m.model_mode
           FROM bb_messages m
           JOIN bb_conversations c ON c.id = m.conversation_id
          WHERE c.user_id = $1`,
        [userId],
      );
      const fbRes = await dbQuery(
        `SELECT f.rating
           FROM bb_feedback f
           JOIN bb_messages m ON m.id = f.message_id
           JOIN bb_conversations c ON c.id = m.conversation_id
          WHERE c.user_id = $1`,
        [userId],
      );
      const logRes = await dbQuery(
        `SELECT l.latency_ms, l.estimated_cost, l.status
           FROM bb_model_logs l
           JOIN bb_messages m ON m.id = l.message_id
           JOIN bb_conversations c ON c.id = m.conversation_id
          WHERE c.user_id = $1`,
        [userId],
      );

      const totalQuestions = msgRes.rows.filter((r) => r.role === 'user').length;
      const assistantRows = msgRes.rows.filter((r) => r.role === 'assistant');
      const totalAnswers = assistantRows.length;
      const thumbsUp = fbRes.rows.filter((r) => Number(r.rating) === 1).length;
      const thumbsDown = fbRes.rows.filter((r) => Number(r.rating) === -1).length;
      const rated = thumbsUp + thumbsDown;
      const satisfactionRate = rated ? Math.round((thumbsUp / rated) * 1000) / 1000 : null;

      const latencies = logRes.rows
        .filter((r) => r.status === 'success')
        .map((r) => Number(r.latency_ms))
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b);
      const p50 = percentile(latencies, 0.5);
      const p95 = percentile(latencies, 0.95);
      const avgLatency = latencies.length
        ? latencies.reduce((s, n) => s + n, 0) / latencies.length
        : null;

      const totalCost = logRes.rows.reduce(
        (s, r) =>
          s + (r.estimated_cost !== null && r.estimated_cost !== undefined ? Number(r.estimated_cost) : 0),
        0,
      );
      const avgCost = totalAnswers
        ? Math.round((totalCost / totalAnswers) * 1_000_000) / 1_000_000
        : null;

      const modeCounts: Record<string, number> = {};
      for (const r of assistantRows) {
        const mode = String(r.model_mode);
        modeCounts[mode] = (modeCounts[mode] ?? 0) + 1;
      }

      return {
        total_conversations: Number(convRes.rows[0]?.total ?? 0),
        total_questions: totalQuestions,
        total_answers: totalAnswers,
        feedback_count: fbRes.rows.length,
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
    },
    () => {
      const userConvIds = new Set(
        Array.from(conversations.values())
          .filter((c) => c.userId === userId)
          .map((c) => c.id),
      );
      const allMsgs = Array.from(messages.values()).filter((m) =>
        userConvIds.has(m.conversationId),
      );
      const userMsgIds = new Set(allMsgs.map((m) => m.id));
      const totalQuestions = allMsgs.filter((m) => m.role === 'user').length;
      const assistantMsgs = allMsgs.filter((m) => m.role === 'assistant');
      const totalAnswers = assistantMsgs.length;

      const allFeedback = Array.from(feedbackByMessage.values()).filter((f) =>
        userMsgIds.has(f.messageId),
      );
      const thumbsUp = allFeedback.filter((f) => f.rating === 1).length;
      const thumbsDown = allFeedback.filter((f) => f.rating === -1).length;
      const rated = thumbsUp + thumbsDown;
      const satisfactionRate = rated ? Math.round((thumbsUp / rated) * 1000) / 1000 : null;

      const successfulLogs = modelLogs.filter(
        (l) => l.status === 'success' && userMsgIds.has(l.messageId),
      );
      const latencies = successfulLogs
        .map((l) => l.latencyMs)
        .sort((a, b) => a - b);
      const p50 = percentile(latencies, 0.5);
      const p95 = percentile(latencies, 0.95);
      const avgLatency = latencies.length
        ? latencies.reduce((s, n) => s + n, 0) / latencies.length
        : null;

      const totalCost = successfulLogs.reduce((s, l) => s + (l.estimatedCost ?? 0), 0);
      const avgCost = totalAnswers
        ? Math.round((totalCost / totalAnswers) * 1_000_000) / 1_000_000
        : null;

      const modeCounts: Record<string, number> = {};
      for (const m of assistantMsgs) {
        modeCounts[m.modelMode] = (modeCounts[m.modelMode] ?? 0) + 1;
      }

      return {
        total_conversations: userConvIds.size,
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
    },
  );
}
