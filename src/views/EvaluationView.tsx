import { useEffect, useState } from 'react';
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

  const satisfactionPct =
    typeof metrics?.satisfaction_rate === 'number'
      ? Math.round(metrics.satisfaction_rate * 100)
      : null;
  const p95 = metrics?.latency_ms?.p95;
  const modeCounts = metrics?.model_mode_counts ?? {};

  return (
    <div className="bb-stagger">
      <section className="hat-hero">
        <h1>Evaluation</h1>
        <p>
          Live usage metrics aur held-out test set par model evaluation — sab ek
          jagah.
        </p>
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

      <hr className="hat-divider" />

      {summaryError && (
        <div className="hat-note">Evaluation summary unavailable: {summaryError}</div>
      )}

      {summary?.notes?.map((msg, i) => (
        <div key={i} className="hat-note">
          {msg}
        </div>
      ))}

      {summary && (
        <div className="hat-panel">
          <h4>Held-out test set evaluation</h4>
          <p className="hat-caption" style={{ marginTop: '0.3rem' }}>
            Dataset: {summary.dataset_version ?? '—'} · Evaluated answers:{' '}
            {summary.evaluated_answers} · Last run:{' '}
            {summary.last_evaluation_date ?? 'not yet run'}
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
                    <td>{row.value ?? '—'}</td>
                    <td>{row.target}</td>
                    <td>{row.n ?? '—'}</td>
                    <td>
                      <span className="hat-badge neutral">{row.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h4 style={{ marginTop: '1rem', fontSize: '0.95rem' }}>Ablation study</h4>
          <p className="hat-caption">
            Config A: base LLM, minimal prompt · Config B: full engineered prompt ·
            Config C: fine-tuned model · Config D: fine-tuned + Hinglish prompt.
          </p>
          <div className="hat-table-wrap">
            <table className="hat-table">
              <thead>
                <tr>
                  <th>Config</th>
                  <th>Correctness</th>
                  <th>Naturalness</th>
                  <th>Format adherence</th>
                  <th>Latency (ms)</th>
                  <th>Cost</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {summary.ablation.map((row) => (
                  <tr key={row.configuration}>
                    <td>{row.configuration}</td>
                    <td>{row.correctness ?? '—'}</td>
                    <td>{row.naturalness ?? '—'}</td>
                    <td>{row.format_adherence ?? '—'}</td>
                    <td>{row.latency_ms ?? '—'}</td>
                    <td>{row.cost ?? '—'}</td>
                    <td>
                      <span className="hat-badge neutral">{row.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
