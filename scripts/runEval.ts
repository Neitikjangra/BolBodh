import { runHeldOutEvaluation } from '../server/evaluationService.ts';

const result = runHeldOutEvaluation();
console.log(`BolBodh Held-Out Evaluation (${result.dataset_version}) — n=${result.n}`);
console.log('Comparison (Baseline -> Upgraded):');
console.log(`  Language Detection : ${result.comparison.language_baseline_pct}% -> ${result.comparison.language_upgraded_pct}%`);
console.log(`  Subject Top-1 Acc  : ${result.comparison.subject_baseline_pct}% -> ${result.comparison.subject_upgraded_pct}%`);
console.log(`  Subject Top-2 Acc  : ${result.comparison.subject_top2_pct}%`);
console.log(`  Multi-Subject Rec. : ${result.comparison.multi_subject_recall_pct}%`);
console.log(`  4-Section Format   : ${result.metrics.format_follow_rate}%`);
console.log(`  Term Preservation  : ${result.metrics.technical_term_accuracy}%`);
console.log(`  Pipeline Latency   : p50=${result.metrics.latency_p50_ms}ms  p95=${result.metrics.latency_p95_ms}ms`);

const misses = result.cases.filter((c) => !c.language_ok || !c.subject_ok);
if (misses.length) {
  console.log(`\nRemaining misses (${misses.length}):`);
  for (const m of misses) {
    console.log(
      `  [${m.id}] lang=${m.predicted_language}(exp:${m.expected_language}) subj=${m.predicted_subject}(exp:${m.expected_subject}) :: ${m.question}`,
    );
  }
}
