import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.ts';
import {
  HELD_OUT_BENCHMARK,
  HELD_OUT_BENCHMARK_VERSION,
} from './evaluationBenchmark.ts';
import {
  detectLanguageBaseline,
  detectLanguageDetailed,
} from './ai/languageDetector.ts';
import {
  classifySubjectDetailed,
  detectSubjectBaseline,
} from './ai/subjectDetector.ts';
import { generateSeedAnswer } from './ai/seedAnswers.ts';
import { validateAnswer } from './ai/outputValidator.ts';

const METRIC_TARGETS = [
  { name: 'language_detection_accuracy', target: '>= 85%' },
  { name: 'subject_top1_accuracy', target: '>= 80%' },
  { name: 'subject_top2_accuracy', target: '>= 90%' },
  { name: 'multi_subject_recall', target: '>= 75%' },
  { name: 'format_follow_rate', target: '>= 95%' },
  { name: 'technical_term_accuracy', target: '>= 90%' },
  { name: 'latency_p50_ms', target: '<= 3000 ms' },
  { name: 'latency_p95_ms', target: '<= 8000 ms' },
];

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

interface EvalArtifact {
  dataset_version: string;
  run_mode: 'offline_deterministic';
  evaluated_answers: number;
  evaluation_date: string;
  n: number;
  metrics: Record<string, number>;
  comparison: {
    language_baseline_pct: number;
    language_upgraded_pct: number;
    subject_baseline_pct: number;
    subject_upgraded_pct: number;
    subject_top2_pct: number;
    multi_subject_recall_pct: number;
  };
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
  ablation: Record<
    string,
    {
      language_acc?: number | null;
      subject_acc?: number | null;
      format_adherence?: number | null;
      term_accuracy?: number | null;
      latency_ms?: number | null;
      status: string;
    }
  >;
  cases: ExecutedEvalCase[];
}

let inMemoryArtifact: EvalArtifact | null = null;

function artifactFilePath(): string {
  return path.join(config.evalResultsPath, 'latest_summary.json');
}

function loadArtifact(): EvalArtifact | null {
  if (inMemoryArtifact) return inMemoryArtifact;
  const filePath = artifactFilePath();
  if (!fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as EvalArtifact;
    inMemoryArtifact = parsed;
    return parsed;
  } catch {
    return null;
  }
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function pct(num: number, den: number): number {
  if (!den) return 0;
  return Math.round((num / den) * 1000) / 10;
}

/**
 * Executes the real held-out evaluation benchmark across our language detector,
 * weighted subject taxonomy, 4-section format validator, and technical term checker.
 * Clearly tagged as 'offline_deterministic' — never masquerades as live LLM quality scores.
 */
export function runHeldOutEvaluation(): EvalArtifact {
  const cases: ExecutedEvalCase[] = [];
  let langBaselineOk = 0;
  let langUpgradedOk = 0;
  let subjBaselineOk = 0;
  let subjUpgradedOk = 0;
  let subjTop2Ok = 0;
  let multiTotal = 0;
  let multiHit = 0;
  let formatPassCount = 0;
  let termScoresSum = 0;
  let termScoresCount = 0;

  const subjectBuckets = new Map<string, { format: number; term: number; termN: number; n: number }>();
  const levelBuckets = new Map<string, { format: number; term: number; termN: number; n: number }>();
  const latencies: number[] = [];

  for (const item of HELD_OUT_BENCHMARK) {
    const t0 = performance.now();

    const baseLang = detectLanguageBaseline(item.question);
    const upLang = detectLanguageDetailed(item.question);
    const [baseSubj] = detectSubjectBaseline(item.question);
    const upSubj = classifySubjectDetailed(item.question);

    // Execute offline answer generation + validation pipeline
    const seedResult = generateSeedAnswer(
      item.question,
      upSubj.subject,
      item.level,
      upLang.language,
    );
    const seedText = seedResult.text;
    const validation = validateAnswer(seedText);
    const elapsed = Math.round((performance.now() - t0) * 100) / 100;
    latencies.push(elapsed);

    const langOk = upLang.language === item.expectedLanguage;
    if (baseLang === item.expectedLanguage) langBaselineOk += 1;
    if (langOk) langUpgradedOk += 1;

    const top1Ok = upSubj.subject === item.expectedSubject;
    const top2Set = new Set(upSubj.candidates.slice(0, 2).map((c) => c.subject));
    const isTop2 =
      top1Ok ||
      top2Set.has(item.expectedSubject) ||
      (item.expectedSubject === 'Other' && upSubj.candidates.length === 0);

    if (baseSubj === item.expectedSubject) subjBaselineOk += 1;
    if (top1Ok) subjUpgradedOk += 1;
    if (isTop2) subjTop2Ok += 1;

    if (item.expectedSecondarySubjects && item.expectedSecondarySubjects.length > 0) {
      multiTotal += 1;
      const detectedAll = new Set([upSubj.subject, ...upSubj.secondarySubjects]);
      const expectedAll = [item.expectedSubject, ...item.expectedSecondarySubjects];
      const recalled = expectedAll.filter((s) => detectedAll.has(s)).length;
      if (recalled >= 2) multiHit += 1;
    }

    if (validation.formatOk) formatPassCount += 1;

    let itemTermPreservation = 1;
    if (item.protectedTerms.length > 0) {
      const lowerAns = seedText.toLowerCase();
      const kept = item.protectedTerms.filter((t) => lowerAns.includes(t.toLowerCase())).length;
      itemTermPreservation = kept / item.protectedTerms.length;
      termScoresSum += itemTermPreservation;
      termScoresCount += 1;
    }

    const sBucket = subjectBuckets.get(item.expectedSubject) ?? { format: 0, term: 0, termN: 0, n: 0 };
    sBucket.n += 1;
    if (validation.formatOk) sBucket.format += 1;
    if (item.protectedTerms.length > 0) {
      sBucket.term += itemTermPreservation;
      sBucket.termN += 1;
    }
    subjectBuckets.set(item.expectedSubject, sBucket);

    const lBucket = levelBuckets.get(item.level) ?? { format: 0, term: 0, termN: 0, n: 0 };
    lBucket.n += 1;
    if (validation.formatOk) lBucket.format += 1;
    if (item.protectedTerms.length > 0) {
      lBucket.term += itemTermPreservation;
      lBucket.termN += 1;
    }
    levelBuckets.set(item.level, lBucket);

    cases.push({
      id: item.id,
      question: item.question,
      category: item.category,
      expected_language: item.expectedLanguage,
      baseline_language: baseLang,
      predicted_language: upLang.language,
      language_confidence: upLang.confidence,
      language_ok: langOk,
      expected_subject: item.expectedSubject,
      baseline_subject: baseSubj,
      predicted_subject: upSubj.subject,
      subject_confidence: upSubj.confidence,
      secondary_subjects: upSubj.secondarySubjects,
      subject_ok: top1Ok,
      format_ok: validation.formatOk,
      term_preservation: Math.round(itemTermPreservation * 1000) / 10,
      latency_ms: elapsed,
    });
  }

  const n = HELD_OUT_BENCHMARK.length;
  const sortedLat = [...latencies].sort((a, b) => a - b);
  const p50 = Math.round(percentile(sortedLat, 0.5) * 100) / 100;
  const p95 = Math.round(percentile(sortedLat, 0.95) * 100) / 100;
  const avgLat = Math.round((latencies.reduce((s, v) => s + v, 0) / n) * 100) / 100;

  const langBasePct = pct(langBaselineOk, n);
  const langUpPct = pct(langUpgradedOk, n);
  const subjBasePct = pct(subjBaselineOk, n);
  const subjUpPct = pct(subjUpgradedOk, n);
  const subjTop2Pct = pct(subjTop2Ok, n);
  const multiRecallPct = pct(multiHit, multiTotal);
  const formatRatePct = pct(formatPassCount, n);
  const termAccPct = termScoresCount ? Math.round((termScoresSum / termScoresCount) * 1000) / 10 : 100;

  const artifact: EvalArtifact = {
    dataset_version: HELD_OUT_BENCHMARK_VERSION,
    run_mode: 'offline_deterministic',
    evaluated_answers: n,
    evaluation_date: new Date().toISOString(),
    n,
    metrics: {
      language_detection_accuracy: langUpPct,
      subject_top1_accuracy: subjUpPct,
      subject_top2_accuracy: subjTop2Pct,
      multi_subject_recall: multiRecallPct,
      format_follow_rate: formatRatePct,
      technical_term_accuracy: termAccPct,
      latency_p50_ms: p50,
      latency_p95_ms: p95,
    },
    comparison: {
      language_baseline_pct: langBasePct,
      language_upgraded_pct: langUpPct,
      subject_baseline_pct: subjBasePct,
      subject_upgraded_pct: subjUpPct,
      subject_top2_pct: subjTop2Pct,
      multi_subject_recall_pct: multiRecallPct,
    },
    by_subject: Array.from(subjectBuckets.entries()).map(([label, b]) => ({
      label,
      format_rate: pct(b.format, b.n),
      term_accuracy: b.termN ? Math.round((b.term / b.termN) * 1000) / 10 : 100,
      n: b.n,
    })),
    by_level: Array.from(levelBuckets.entries()).map(([label, b]) => ({
      label,
      format_rate: pct(b.format, b.n),
      term_accuracy: b.termN ? Math.round((b.term / b.termN) * 1000) / 10 : 100,
      n: b.n,
    })),
    ablation: {
      A: {
        language_acc: langBasePct,
        subject_acc: subjBasePct,
        format_adherence: null,
        term_accuracy: null,
        latency_ms: avgLat,
        status: 'measured (baseline)',
      },
      B: {
        language_acc: langUpPct,
        subject_acc: subjUpPct,
        format_adherence: formatRatePct,
        term_accuracy: termAccPct,
        latency_ms: avgLat,
        status: 'measured (offline)',
      },
      C: {
        language_acc: null,
        subject_acc: null,
        format_adherence: null,
        term_accuracy: null,
        latency_ms: null,
        status: 'pending (needs GEMINI_API_KEY)',
      },
    },
    cases,
  };

  inMemoryArtifact = artifact;
  try {
    fs.mkdirSync(config.evalResultsPath, { recursive: true });
    fs.writeFileSync(artifactFilePath(), JSON.stringify(artifact, null, 2), 'utf-8');
  } catch {
    // Non-fatal in read-only runtimes; in-memory copy remains available.
  }

  return artifact;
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
      status: hasValue ? 'measured' : 'pending',
    };
  });

  if (artifact) {
    notes.push(
      `Executed on ${artifact.n} curated held-out questions (${artifact.dataset_version}) in offline deterministic mode — live LLM human-graded correctness still requires GEMINI_API_KEY.`,
    );
  } else {
    notes.push(
      `Ready to run on ${HELD_OUT_BENCHMARK.length} held-out benchmark questions (${HELD_OUT_BENCHMARK_VERSION}). Click "Run held-out evaluation" to measure real detector, taxonomy, and format-adherence metrics.`,
    );
  }

  const ablationLabels = [
    { key: 'A', configuration: 'A. Legacy heuristic detector + flat keyword match' },
    { key: 'B', configuration: 'B. Upgraded weighted detector + topic taxonomy + validator' },
    { key: 'C', configuration: 'C. Live LLM human-graded correctness & naturalness' },
  ];

  const ablation = ablationLabels.map(({ key, configuration }) => {
    const data = artifact?.ablation?.[key];
    return {
      configuration,
      language_acc: data?.language_acc ?? null,
      subject_acc: data?.subject_acc ?? null,
      format_adherence: data?.format_adherence ?? null,
      term_accuracy: data?.term_accuracy ?? null,
      latency_ms: data?.latency_ms ?? null,
      status: data?.status ?? 'pending',
    };
  });

  return {
    dataset_version: artifact?.dataset_version ?? HELD_OUT_BENCHMARK_VERSION,
    run_mode: artifact?.run_mode ?? null,
    evaluated_answers: Number(artifact?.evaluated_answers ?? 0),
    metrics,
    comparison: artifact?.comparison ?? null,
    by_subject: artifact?.by_subject ?? [],
    by_level: artifact?.by_level ?? [],
    ablation,
    cases: artifact?.cases ?? [],
    last_evaluation_date: artifact?.evaluation_date ?? null,
    notes,
  };
}
