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
  | 'dna'
  | 'autopsy'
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
  language_confidence?: number;
  language_ambiguous?: boolean;
  subject: string;
  subject_detected?: string;
  subject_confidence?: number;
  secondary_subjects?: string[];
  is_multi_subject?: boolean;
  needs_clarification?: boolean;
  clarification_question?: string | null;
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

export interface ExecutedEvalCase {
  id: string;
  question: string;
  category: string;
  expected_language: string;
  baseline_language: string;
  predicted_language: string;
  language_confidence: number;
  language_ok: boolean;
  expected_subject: string;
  baseline_subject: string;
  predicted_subject: string;
  subject_confidence: number;
  secondary_subjects: string[];
  subject_ok: boolean;
  format_ok: boolean;
  term_preservation: number;
  latency_ms: number;
}

export interface EvaluationSummaryResponse {
  dataset_version: string | null;
  run_mode: string | null;
  evaluated_answers: number;
  metrics: Array<{
    name: string;
    value: number | null;
    target: string;
    n: number | null;
    status: string;
  }>;
  comparison: {
    language_baseline_pct: number;
    language_upgraded_pct: number;
    subject_baseline_pct: number;
    subject_upgraded_pct: number;
    subject_top2_pct: number;
    multi_subject_recall_pct: number;
  } | null;
  by_subject: Array<{
    label: string;
    format_rate: number;
    term_accuracy: number;
    n: number;
  }>;
  by_level: Array<{
    label: string;
    format_rate: number;
    term_accuracy: number;
    n: number;
  }>;
  ablation: Array<{
    configuration: string;
    language_acc: number | null;
    subject_acc: number | null;
    format_adherence: number | null;
    term_accuracy: number | null;
    latency_ms: number | null;
    status: string;
  }>;
  cases: ExecutedEvalCase[];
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

export type ConceptStatus =
  | 'mastered'
  | 'learning'
  | 'misunderstood'
  | 'prerequisite_missing'
  | 'unexplored';

export interface ConceptNode {
  id: string;
  label: string;
  subject: string;
  tier: number;
  x: number;
  y: number;
  summary: string;
  status: ConceptStatus;
  confidence: number;
  attempts: number;
  thumbs_up: number;
  thumbs_down: number;
  followups: number;
  saved_count: number;
  repeated_mistakes: Array<{
    note: string;
    count: number;
    last_seen: string;
  }>;
  prerequisites: string[];
  dependents: string[];
  missing_prerequisites: string[];
  last_activity: string | null;
  source: 'chat' | 'manual' | 'sample' | 'inferred' | 'none';
  in_overview?: boolean;
}

export interface GraphEdge {
  from: string;
  to: string;
  relation: 'prerequisite' | 'builds_on';
  is_gap_path: boolean;
}

export interface BridgeInsight {
  id: string;
  mastered_concept_id: string | null;
  mastered_concept_label: string | null;
  struggling_concept_id: string;
  struggling_concept_label: string;
  missing_prerequisite_id: string;
  missing_prerequisite_label: string;
  subject: string;
  headline: string;
  detail: string;
  suggested_prompt: string;
}

export interface LearningDnaResponse {
  has_activity: boolean;
  is_sample: boolean;
  summary: {
    concepts_tracked: number;
    concepts_mastered: number;
    concepts_misunderstood: number;
    concepts_learning: number;
    missing_prerequisites: number;
    repeated_mistakes_total: number;
    average_confidence: number | null;
  };
  insights: BridgeInsight[];
  concepts: ConceptNode[];
  edges: GraphEdge[];
  subjects: string[];
  updated_at: string;
}

export interface AutopsyCaseSummary {
  id: string;
  subject: string;
  concept_id: string;
  concept_label: string;
  title: string;
  question: string;
  sample_wrong_answer: string;
}

export interface AutopsySession {
  id: string;
  case_id: string;
  subject: string;
  concept_id: string;
  concept_label: string;
  question: string;
  student_answer: string;
  stage: 'diagnosed_misconception' | 'gap_found' | 'resolved' | 'needs_review';
  misconception_headline: string;
  misconception_explanation: string;
  diagnostic_question: string;
  diagnostic_options: Array<{ id: string; label: string }>;
  selected_diagnostic_id: string | null;
  gap_result: {
    knowledge_gap_title: string;
    knowledge_gap_detail: string;
    missing_prerequisite_id: string;
    missing_prerequisite_label: string;
    wrong_mental_model: string;
    right_intuition: string;
    micro_lesson: string;
    mini_example: string;
  } | null;
  retest_question: string | null;
  retest_options: Array<{ id: string; label: string }> | null;
  selected_retest_id: string | null;
  retest_outcome: {
    is_correct: boolean;
    explanation: string;
    correct_option_label: string;
    dna_updated: boolean;
    dna_action: string;
  } | null;
  created_at: string;
  updated_at: string;
}
