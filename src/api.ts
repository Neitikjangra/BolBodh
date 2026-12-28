import type {
  ChatResponse,
  ConversationDetail,
  EvaluationSummaryResponse,
  HealthResponse,
  HistoryResponse,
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
    try {
      const payload = (await response.json()) as {
        error?: { message?: string };
        detail?: string;
      };
      message = payload.error?.message || payload.detail || message;
    } catch {
      // ignore json parse error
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
};
