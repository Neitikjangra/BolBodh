import type {
  AutopsyCaseSummary,
  AutopsySession,
  ChatResponse,
  ConversationDetail,
  EvaluationSummaryResponse,
  HealthResponse,
  HistoryResponse,
  LearningDnaResponse,
  MetricsResponse,
  SavedDoubtItem,
  SavedDoubtList,
} from './types.ts';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function newUserId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

async function request<T>(
  path: string,
  userId: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'X-User-Id': userId,
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
  };

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      ...options,
      headers: { ...headers, ...(options.headers as Record<string, string> | undefined) },
    });
  } catch {
    throw new ApiError(0, 'Could not reach the backend server.');
  }

  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status})`;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        const payload = (await response.json()) as {
          error?: { message?: string };
          detail?: string;
        };
        message = payload.error?.message || payload.detail || message;
      } catch {
        // fall through to generic message
      }
    } else if (response.status === 404) {
      message = `Endpoint /api/v1${path} returned 404. If you are on a published or static preview URL, republish the full-stack app so the Node backend server starts alongside the UI.`;
    } else {
      try {
        const text = (await response.text()).trim();
        if (text && !text.startsWith('<') && text.length <= 200) {
          message = `${message}: ${text}`;
        }
      } catch {
        // ignore body read error
      }
    }
    throw new ApiError(response.status, message);
  }

  return (await response.json()) as T;
}

export const api = {
  health: (userId: string) => request<HealthResponse>('/health', userId),
  metrics: (userId: string) => request<MetricsResponse>('/metrics', userId),
  evaluationSummary: (userId: string) =>
    request<EvaluationSummaryResponse>('/evaluation/summary', userId),
  runEvaluation: (userId: string) =>
    request<EvaluationSummaryResponse>('/evaluation/run', userId, {
      method: 'POST',
    }),
  history: (userId: string, limit = 50) =>
    request<HistoryResponse>(`/history?limit=${limit}`, userId),
  conversation: (userId: string, conversationId: string) =>
    request<ConversationDetail>(`/history/${conversationId}`, userId),
  deleteConversation: (userId: string, conversationId: string) =>
    request<{ deleted: boolean }>(`/history/${conversationId}`, userId, {
      method: 'DELETE',
    }),
  saved: (userId: string, limit = 200) =>
    request<SavedDoubtList>(`/saved?limit=${limit}`, userId),
  saveDoubt: (userId: string, messageId: string, note?: string) =>
    request<SavedDoubtItem>('/saved', userId, {
      method: 'POST',
      body: JSON.stringify({ message_id: messageId, note: note ?? null }),
    }),
  deleteSaved: (userId: string, savedId: string) =>
    request<{ deleted: boolean }>(`/saved/${savedId}`, userId, {
      method: 'DELETE',
    }),
  chat: (
    userId: string,
    payload: {
      message: string;
      subject: string;
      level: string;
      conversation_id?: string | null;
      mode: string;
    },
  ) =>
    request<ChatResponse>('/chat', userId, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  followup: (
    userId: string,
    payload: {
      message_id: string;
      action: 'explain_more' | 'more_example';
      subject: string;
      level: string;
    },
  ) =>
    request<ChatResponse>('/chat/followup', userId, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  feedback: (
    userId: string,
    payload: {
      message_id: string;
      rating: number;
      feedback_type: 'thumbs_up' | 'thumbs_down';
    },
  ) =>
    request<{ id: string; updated: boolean }>('/feedback', userId, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  learningDna: (userId: string) =>
    request<LearningDnaResponse>('/learning-dna', userId),
  updateConcept: (
    userId: string,
    payload: {
      concept_id: string;
      confidence?: number;
      status?: 'mastered' | 'learning' | 'misunderstood' | 'unexplored';
      mistake?: string;
    },
  ) =>
    request<LearningDnaResponse>('/learning-dna/concept', userId, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  loadSampleLearningDna: (userId: string) =>
    request<LearningDnaResponse>('/learning-dna/seed-example', userId, {
      method: 'POST',
    }),
  resetLearningDna: (userId: string) =>
    request<LearningDnaResponse>('/learning-dna/reset', userId, {
      method: 'DELETE',
    }),
  autopsyCases: (userId: string) =>
    request<{ cases: AutopsyCaseSummary[] }>('/autopsy/cases', userId),
  autopsyHistory: (userId: string) =>
    request<{ sessions: AutopsySession[] }>('/autopsy/history', userId),
  startAutopsy: (
    userId: string,
    payload: { case_id?: string; question?: string; student_answer?: string },
  ) =>
    request<AutopsySession>('/autopsy/start', userId, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  diagnoseAutopsy: (
    userId: string,
    payload: { session_id: string; option_id: string },
  ) =>
    request<AutopsySession>('/autopsy/diagnose', userId, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  retestAutopsy: (
    userId: string,
    payload: { session_id: string; option_id: string },
  ) =>
    request<AutopsySession>('/autopsy/retest', userId, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
