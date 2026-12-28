import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.ts';

const METRIC_TARGETS = [
  { name: 'answer_correctness', target: '>= 4.0 / 5' },
  { name: 'hinglish_naturalness', target: '>= 4.0 / 5' },
  { name: 'format_follow_rate', target: '>= 95%' },
  { name: 'technical_term_accuracy', target: '>= 90%' },
  { name: 'user_satisfaction', target: '>= 80%' },
  { name: 'latency_p50_ms', target: '<= 3000 ms' },
  { name: 'latency_p95_ms', target: '<= 8000 ms' },
  { name: 'cost_per_answer', target: '<= 1 INR (report actual)' },
];

const ABLATION_CONFIGS = [
  'A. Base model only',
  'B. Base model + Hinglish prompt',
  'C. Fine-tuned model',
  'D. Fine-tuned model + Hinglish prompt',
];

interface EvalArtifact {
  dataset_version?: string;
  evaluated_answers?: number;
  evaluation_date?: string;
  n?: number;
  metrics?: Record<string, number>;
  by_subject?: Array<{
    label?: string;
    correctness?: number | null;
    naturalness?: number | null;
    n?: number;
  }>;
  by_level?: Array<{
    label?: string;
    correctness?: number | null;
    naturalness?: number | null;
    n?: number;
  }>;
  ablation?: Record<
    string,
    {
      correctness?: number | null;
      naturalness?: number | null;
      format_adherence?: number | null;
      latency_ms?: number | null;
      cost?: number | null;
      status?: string;
    }
  >;
}

function loadArtifact(): EvalArtifact | null {
  const filePath = path.join(config.evalResultsPath, 'latest_summary.json');
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as EvalArtifact;
  } catch {
    return null;
  }
}

export function buildEvaluationSummary() {
  const artifact = loadArtifact();
  const notes: string[] = [];

  const metrics = METRIC_TARGETS.map((spec) => {
    const raw = artifact?.metrics?.[spec.name];
    const hasValue = typeof raw === 'number';
    return {
      name: spec.name,
      value: hasValue ? raw : null,
      target: spec.target,
      n: hasValue ? (artifact?.n ?? null) : null,
      status: hasValue ? 'reported' : 'pending',
    };
  });

  if (artifact) {
    notes.push('Metrics loaded from evaluation/results/latest_summary.json.');
  } else {
    notes.push(
      'No evaluation has been run yet. All metrics are marked pending. No evaluation numbers are fabricated.',
    );
  }

  const bySubject = (artifact?.by_subject ?? []).map((entry) => ({
    label: String(entry.label ?? '?'),
    correctness: entry.correctness ?? null,
    naturalness: entry.naturalness ?? null,
    n: Number(entry.n ?? 0),
  }));

  const byLevel = (artifact?.by_level ?? []).map((entry) => ({
    label: String(entry.label ?? '?'),
    correctness: entry.correctness ?? null,
    naturalness: entry.naturalness ?? null,
    n: Number(entry.n ?? 0),
  }));

  const ablation = ABLATION_CONFIGS.map((configuration) => {
    const key = configuration.split('.')[0];
    const data = artifact?.ablation?.[key];
    if (!data) {
      return {
        configuration,
        correctness: null,
        naturalness: null,
        format_adherence: null,
        latency_ms: null,
        cost: null,
        status: 'pending',
      };
    }
    return {
      configuration,
      correctness: data.correctness ?? null,
      naturalness: data.naturalness ?? null,
      format_adherence: data.format_adherence ?? null,
      latency_ms: data.latency_ms ?? null,
      cost: data.cost ?? null,
      status: data.status ?? 'reported',
    };
  });

  return {
    dataset_version: artifact?.dataset_version ?? null,
    evaluated_answers: Number(artifact?.evaluated_answers ?? 0),
    metrics,
    by_subject: bySubject,
    by_level: byLevel,
    ablation,
    last_evaluation_date: artifact?.evaluation_date ?? null,
    notes,
  };
}
