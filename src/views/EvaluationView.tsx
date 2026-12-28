import { useEffect, useState } from 'react';
import { CheckCircle2, Play, RotateCcw } from 'lucide-react';
import { api } from '../api.ts';
import { AnimatedNumber } from '../components/AnimatedNumber.tsx';
import type { EvaluationSummaryResponse, MetricsResponse } from '../types.ts';

interface EvaluationViewProps {
  userId: string;
  refreshToken: number;
}

export function EvaluationView({ userId, refreshToken }: EvaluationViewProps) {
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [summary, setSummary] = useState<EvaluationSummaryResponse | null>(null);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .metrics(userId)
      .then((data) => {
        if (active) {
          setMetrics(data);
          setMetricsError(null);
        }
      })
      .catch((err) => {
        if (active) setMetricsError(err instanceof Error ? err.message : 'Unavailable');
      });

    api
      .evaluationSummary(userId)
      .then((data) => {
        if (active) {
          setSummary(data);
          setSummaryError(null);
        }
      })
      .catch((err) => {
        if (active) setSummaryError(err instanceof Error ? err.message : 'Unavailable');
      });

    return () => {
      active = false;
    };
  }, [userId, refreshToken]);

  async function handleRunEvaluation() {
    if (running) return;
    setRunning(true);
    setSummaryError(null);
    try {
      const fresh = await api.runEvaluation(userId);
      setSummary(fresh);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Evaluation run failed.');
    } finally {
      setRunning(false);
    }
  }

  const satisfactionPct =
    typeof metrics?.satisfaction_rate === 'number'
      ? Math.round(metrics.satisfaction_rate * 100)
      : null;
  const p95 = metrics?.latency_ms?.p95;
  const modeCounts = metrics?.model_mode_counts ?? {};
  const cmp = summary?.comparison;

  const formatMetricValue = (name: string, val: number | null) => {
    if (val === null) return '—';
    if (name.endsWith('_ms')) return `${val} ms`;
    return `${val}%`;
  };

  return (
    <div className="bb-stagger">
      <section className="hat-hero bb-dna-hero">
        <div>
          <div className="hat-eyebrow">Empirical Quality &amp; Honesty</div>
          <h1>Evaluation</h1>
          <p>
            Live usage metrics aur executable held-out benchmark — measuring language detection,
            subject taxonomy, multi-subject recall, and 4-section format adherence with zero
            fabricated numbers.
          </p>
        </div>
        <div className="bb-dna-hero-actions">
          <button
            type="button"
            className="hat-btn is-primary"
            disabled={running}
            onClick={handleRunEvaluation}
          >
            {running ? (
              <>Running benchmark…</>
            ) : summary?.evaluated_answers ? (
              <>
                <RotateCcw size={15} /> Re-run held-out eval
              </>
            ) : (
              <>
                <Play size={15} /> Run held-out evaluation
              </>
            )}
          </button>
        </div>
      </section>

      <div className="hat-panel">
        <h2 className="bb-section-heading" style={{ fontSize: '1.08rem' }}>
          Live usage metrics
        </h2>
        {metricsError ? (
          <div className="hat-note">Live metrics unavailable: {metricsError}</div>
        ) : (
          <>
            <div className="hat-metrics-grid">
              <div className="hat-card hat-stat">
                <div className="hat-stat-label">Doubts asked</div>
                <div className="hat-stat-value">
                  <AnimatedNumber value={metrics?.total_questions ?? 0} />
                </div>
              </div>
              <div className="hat-card hat-stat">
                <div className="hat-stat-label">Answers generated</div>
                <div className="hat-stat-value">
                  <AnimatedNumber value={metrics?.total_answers ?? 0} />
                </div>
              </div>
              <div className="hat-card hat-stat">
                <div className="hat-stat-label">Satisfaction</div>
                <div className="hat-stat-value">
                  <AnimatedNumber value={satisfactionPct} suffix="%" fallback="—" />
                </div>
              </div>
              <div className="hat-card hat-stat">
                <div className="hat-stat-label">p95 latency</div>
                <div className="hat-stat-value">
                  <AnimatedNumber value={p95} suffix=" ms" fallback="—" />
                </div>
              </div>
            </div>
            <p className="hat-caption">
              Thumbs up: {metrics?.thumbs_up ?? 0} · Thumbs down:{' '}
              {metrics?.thumbs_down ?? 0} · Estimated cost: $
              {(metrics?.total_estimated_cost ?? 0).toFixed(6)} · Latency samples:{' '}
              {metrics?.latency_ms?.samples ?? 0}
            </p>
            {Object.keys(modeCounts).length > 0 && (
              <p className="hat-caption">
                Answers by mode:{' '}
                {Object.entries(modeCounts)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([k, v]) => `${k}=${v}`)
                  .join(' · ')}
              </p>
            )}
          </>
        )}
      </div>

      {summaryError && (
        <div className="hat-warn">Evaluation summary error: {summaryError}</div>
      )}

      {summary?.notes?.map((msg, i) => (
        <div key={i} className="hat-note">
          {msg}
        </div>
      ))}

      {cmp && (
        <div className="hat-metrics-grid" style={{ marginTop: '0.75rem' }}>
          <div className="hat-card hat-stat">
            <div className="hat-stat-label">Language detection</div>
            <div className="hat-stat-value bb-text-teal">
              <AnimatedNumber value={cmp.language_upgraded_pct} suffix="%" />
            </div>
            <small style={{ color: 'var(--ink-500)', fontSize: '0.74rem' }}>
              Legacy baseline: {cmp.language_baseline_pct}%
            </small>
          </div>
          <div className="hat-card hat-stat">
            <div className="hat-stat-label">Subject top-1 accuracy</div>
            <div className="hat-stat-value bb-text-teal">
              <AnimatedNumber value={cmp.subject_upgraded_pct} suffix="%" />
            </div>
            <small style={{ color: 'var(--ink-500)', fontSize: '0.74rem' }}>
              Legacy baseline: {cmp.subject_baseline_pct}%
            </small>
          </div>
          <div className="hat-card hat-stat">
            <div className="hat-stat-label">Subject top-2 accuracy</div>
            <div className="hat-stat-value">
              <AnimatedNumber value={cmp.subject_top2_pct} suffix="%" />
            </div>
            <small style={{ color: 'var(--ink-500)', fontSize: '0.74rem' }}>
              Multi-subject aware
            </small>
          </div>
          <div className="hat-card hat-stat">
            <div className="hat-stat-label">Multi-subject recall</div>
            <div className="hat-stat-value">
              <AnimatedNumber value={cmp.multi_subject_recall_pct} suffix="%" />
            </div>
            <small style={{ color: 'var(--ink-500)', fontSize: '0.74rem' }}>
              Cross-topic queries
            </small>
          </div>
        </div>
      )}

      {summary && (
        <div className="hat-panel">
          <h4>Held-out test set evaluation</h4>
          <p className="hat-caption" style={{ marginTop: '0.3rem' }}>
            Dataset: <strong>{summary.dataset_version ?? '—'}</strong> · Evaluated answers:{' '}
            <strong>{summary.evaluated_answers}</strong> · Mode:{' '}
            <strong>{summary.run_mode ?? 'not yet run'}</strong> · Last run:{' '}
            {summary.last_evaluation_date
              ? new Date(summary.last_evaluation_date).toLocaleString()
              : 'not yet run'}
          </p>

          <h4 style={{ marginTop: '1rem', fontSize: '0.95rem' }}>Core metrics</h4>
          <div className="hat-table-wrap">
            <table className="hat-table">
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Value</th>
                  <th>Target</th>
                  <th>n</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {summary.metrics.map((row) => (
                  <tr key={row.name}>
                    <td>{row.name}</td>
                    <td className="bb-tabular">
                      <strong>{formatMetricValue(row.name, row.value)}</strong>
                    </td>
                    <td>{row.target}</td>
                    <td className="bb-tabular">{row.n ?? '—'}</td>
                    <td>
                      <span
                        className={`hat-badge ${row.status === 'measured' ? 'live' : 'neutral'}`}
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h4 style={{ marginTop: '1rem', fontSize: '0.95rem' }}>Ablation study</h4>
          <p className="hat-caption">
            Real side-by-side execution comparing the legacy fixed-list/substring heuristics
            against the upgraded weighted multi-signal detector and hierarchical topic taxonomy.
            Live LLM human-graded scoring stays honestly pending until GEMINI_API_KEY is configured.
          </p>
          <div className="hat-table-wrap">
            <table className="hat-table">
              <thead>
                <tr>
                  <th>Config</th>
                  <th>Language Acc</th>
                  <th>Subject Acc</th>
                  <th>Format</th>
                  <th>Term Keep</th>
                  <th>Avg Latency</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {summary.ablation.map((row) => (
                  <tr key={row.configuration}>
                    <td>{row.configuration}</td>
                    <td className="bb-tabular">
                      {row.language_acc !== null ? `${row.language_acc}%` : '—'}
                    </td>
                    <td className="bb-tabular">
                      {row.subject_acc !== null ? `${row.subject_acc}%` : '—'}
                    </td>
                    <td className="bb-tabular">
                      {row.format_adherence !== null ? `${row.format_adherence}%` : '—'}
                    </td>
                    <td className="bb-tabular">
                      {row.term_accuracy !== null ? `${row.term_accuracy}%` : '—'}
                    </td>
                    <td className="bb-tabular">
                      {row.latency_ms !== null ? `${row.latency_ms} ms` : '—'}
                    </td>
                    <td>
                      <span
                        className={`hat-badge ${row.status.startsWith('measured') ? 'live' : 'seed'}`}
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {summary.cases.length > 0 && (
            <details className="hat-expander" style={{ marginTop: '1rem' }}>
              <summary>
                Inspect all {summary.cases.length} executed held-out test cases
              </summary>
              <div className="hat-table-wrap" style={{ marginTop: '0.65rem' }}>
                <table className="hat-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Category</th>
                      <th>Question</th>
                      <th>Language</th>
                      <th>Subject</th>
                      <th>Format</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.cases.map((c) => (
                      <tr key={c.id}>
                        <td className="bb-tabular">{c.id}</td>
                        <td>{c.category}</td>
                        <td style={{ maxWidth: '300px' }}>{c.question}</td>
                        <td>
                          <span className={`hat-badge ${c.language_ok ? 'live' : 'seed'}`}>
                            {c.predicted_language} ({Math.round(c.language_confidence * 100)}%)
                          </span>
                        </td>
                        <td>
                          <span className={`hat-badge ${c.subject_ok ? 'live' : 'seed'}`}>
                            {c.predicted_subject}
                          </span>
                          {c.secondary_subjects.length > 0 && (
                            <div style={{ fontSize: '0.72rem', color: 'var(--ink-500)', marginTop: '0.15rem' }}>
                              + {c.secondary_subjects.join(', ')}
                            </div>
                          )}
                        </td>
                        <td>
                          {c.format_ok ? (
                            <CheckCircle2 size={15} style={{ color: 'var(--teal)' }} />
                          ) : (
                            'Fail'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
