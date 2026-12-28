export const SUBJECTS = [
  'Machine Learning',
  'Deep Learning',
  'Statistics',
  'Python for Data Science',
  'SQL',
  'Artificial Intelligence',
  'Data Science',
  'Other',
] as const;

export const STUDENT_LEVELS = [
  'Beginner',
  'Intermediate',
  'Exam Revision',
] as const;

export type PageId =
  | 'dashboard'
  | 'chat'
  | 'history'
  | 'saved'
  | 'evaluation'
  | 'settings';

export interface AnswerSections {
  explanation?: string;
  example?: string;
  common_mistake?: string;
  practice_question?: string;
}

export interface ChatResponse {
  conversation_id: string;
  user_message_id: string;
  answer_message_id: string;
  answer_sections: AnswerSections;
  answer_text: string;
  model_mode: string;
  model_name?: string;
  provider?: string;
  latency_ms?: number;
  language_detected?: string;
  subject: string;
  level: string;
  format_ok?: boolean;
  warnings?: string[];
  created_at?: string;
}

export type ThreadEntry =
  | { type: 'question'; content: string }
  | { type: 'answer'; payload: ChatResponse };

export interface ConversationSummary {
  id: string;
  title: string;
  subject: string;
  student_level: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail {
  id: string;
  title: string;
  subject: string;
  student_level: string;
  created_at: string;
  updated_at: string;
  messages: Array<{
    id: string;
    role: 'user' | 'assistant';
    content: string;
    model_mode: string;
    created_at: string;
    feedback_rating: number | null;
  }>;
}

export interface HistoryResponse {
  total: number;
  conversations: ConversationSummary[];
}

export interface SavedDoubtItem {
  id: string;
  message_id: string;
  note: string | null;
  subject: string | null;
  student_level: string | null;
  question: string | null;
  answer_excerpt: string | null;
  model_mode: string | null;
  created_at: string;
}

export interface SavedDoubtList {
  total: number;
  items: SavedDoubtItem[];
}

export interface MetricsResponse {
  total_conversations: number;
  total_questions: number;
  total_answers: number;
  feedback_count: number;
  thumbs_up: number;
  thumbs_down: number;
  satisfaction_rate: number | null;
  latency_ms: {
    p50: number | null;
    p95: number | null;
    average: number | null;
    samples: number;
  };
  total_estimated_cost: number;
  average_cost_per_answer: number | null;
  model_mode_counts: Record<string, number>;
  updated_at: string;
}

export interface EvaluationSummaryResponse {
  dataset_version: string | null;
  evaluated_answers: number;
  metrics: Array<{
    name: string;
    value: number | null;
    target: string;
    n: number | null;
    status: string;
  }>;
  by_subject: Array<{
    label: string;
    correctness: number | null;
    naturalness: number | null;
    n: number;
  }>;
  by_level: Array<{
    label: string;
    correctness: number | null;
    naturalness: number | null;
    n: number;
  }>;
  ablation: Array<{
    configuration: string;
    correctness: number | null;
    naturalness: number | null;
    format_adherence: number | null;
    latency_ms: number | null;
    cost: number | null;
    status: string;
  }>;
  last_evaluation_date: string | null;
  notes: string[];
}

export interface HealthResponse {
  status: string;
  version: string;
  environment: string;
  database: {
    configured: boolean;
    connected: boolean;
    detail?: string | null;
  };
  llm_provider: {
    provider: string;
    model: string;
    configured: boolean;
  };
  seed_mode_allowed: boolean;
  finetuned_available: boolean;
  missing_credentials: string[];
  timestamp: string;
}
