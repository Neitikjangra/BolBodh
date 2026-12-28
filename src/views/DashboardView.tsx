import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { api } from '../api.ts';
import { AnimatedNumber } from '../components/AnimatedNumber.tsx';
import { BrandLogo } from '../components/BrandLogo.tsx';
import type { HistoryResponse, MetricsResponse, PageId } from '../types.ts';

interface DashboardViewProps {
  userId: string;
  subject: string;
  level: string;
  refreshToken: number;
  onNavigate: (page: PageId) => void;
  onOpenConversation: (conversationId: string) => void;
}

export function DashboardView({
  userId,
  subject,
  level,
  refreshToken,
  onNavigate,
  onOpenConversation,
}: DashboardViewProps) {
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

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
      .history(userId, 10)
      .then((data) => {
        if (active) {
          setHistory(data);
          setHistoryError(null);
        }
      })
      .catch((err) => {
        if (active) setHistoryError(err instanceof Error ? err.message : 'Unavailable');
      });

    return () => {
      active = false;
    };
  }, [userId, refreshToken]);

  const satisfactionPct =
    typeof metrics?.satisfaction_rate === 'number'
      ? Math.round(metrics.satisfaction_rate * 100)
      : null;
  const p50 = metrics?.latency_ms?.p50;

  return (
    <div className="bb-stagger">
      <section className="hat-welcome-card">
        <div className="hat-welcome-copy">
          <div className="hat-eyebrow">Your personal learning studio</div>
          <h1>Welcome to BolBodh</h1>
          <p>
            Big ideas, made easier to understand. Ask naturally, learn at your
            pace, and come back whenever you’re ready.
          </p>
          <div className="bb-meta-line">
            <span>
              Focus: <strong>{subject}</strong>
            </span>
            <span className="bb-meta-sep" aria-hidden="true">
              ·
            </span>
            <span>{level} level</span>
          </div>
        </div>

        <div className="bb-crest-stage" aria-hidden="true">
          <div className="bb-crest-ring is-outer" />
          <div className="bb-crest-ring is-inner" />
          <div className="bb-crest-core">
            <BrandLogo variant="crest" />
          </div>
          <span className="bb-orbit-label is-ask">ASK</span>
          <span className="bb-orbit-label is-learn">LEARN</span>
          <span className="bb-orbit-label is-practice">PRACTICE</span>
        </div>
      </section>

      <div>
        <h2 className="bb-section-heading">Your learning snapshot</h2>
        {metricsError && (
          <div className="hat-note">
            Activity metrics are unavailable right now: {metricsError}
          </div>
        )}

        <div className="hat-metrics-grid">
          <div className="hat-card hat-stat">
            <div className="hat-stat-label">Doubts asked</div>
            <div className="hat-stat-value">
              <AnimatedNumber value={metrics?.total_questions} fallback="—" />
            </div>
          </div>
          <div className="hat-card hat-stat">
            <div className="hat-stat-label">Conversations</div>
            <div className="hat-stat-value">
              <AnimatedNumber value={metrics?.total_conversations} fallback="—" />
            </div>
          </div>
          <div className="hat-card hat-stat">
            <div className="hat-stat-label">Satisfaction</div>
            <div className="hat-stat-value">
              <AnimatedNumber value={satisfactionPct} suffix="%" fallback="—" />
            </div>
          </div>
          <div className="hat-card hat-stat">
            <div className="hat-stat-label">Median response</div>
            <div className="hat-stat-value">
              <AnimatedNumber value={p50} suffix=" ms" fallback="—" />
            </div>
          </div>
        </div>
      </div>

      <div className="hat-actions-grid">
        <div
          className="hat-panel"
          style={{
            marginBottom: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div className="hat-card-kicker">Start learning</div>
            <h3>What would you like to understand?</h3>
            <p className="hat-caption" style={{ fontSize: '0.94rem', marginTop: '0.5rem' }}>
              No perfect wording needed. Ask in Hinglish, English, or a mix—we’ll
              work through the idea one step at a time.
            </p>
            <div className="hat-focus-line">
              <span>Current focus</span>
              <strong>
                {subject} · {level}
              </strong>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="hat-btn is-primary"
              style={{ flex: '1 1 180px' }}
              onClick={() => onNavigate('chat')}
            >
              Ask a question <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="hat-btn"
              style={{ flex: '0 1 auto' }}
              onClick={() => onNavigate('dna')}
            >
              View Learning DNA
            </button>
          </div>
        </div>

        <div className="hat-learning-plan">
          <div>
            <div className="hat-card-kicker">A simple way to learn</div>
            <h3>Build understanding, one step at a time.</h3>
          </div>
          <div>
            <div className="hat-plan-step">
              <span>01</span>
              <div>
                <strong>Understand</strong>
                <small>Get a clear explanation</small>
              </div>
            </div>
            <div className="hat-plan-step">
              <span>02</span>
              <div>
                <strong>Connect</strong>
                <small>See a practical example</small>
              </div>
            </div>
            <div className="hat-plan-step">
              <span>03</span>
              <div>
                <strong>Practice</strong>
                <small>Check what you learned</small>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div>
        <h2 className="bb-section-heading">Pick up where you left off</h2>
        {historyError ? (
          <div className="hat-note">History unavailable: {historyError}</div>
        ) : !history || history.conversations.length === 0 ? (
          <div className="hat-note">
            No conversations yet. Start with a question whenever you’re ready.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {history.conversations.map((conversation) => (
              <div key={conversation.id} className="hat-card hat-row-between">
                <div>
                  <strong>{conversation.title}</strong>
                  <div className="hat-muted" style={{ fontSize: '0.84rem', marginTop: '0.2rem' }}>
                    {conversation.subject} · {conversation.student_level} ·{' '}
                    {conversation.message_count} messages
                  </div>
                </div>
                <button
                  type="button"
                  className="hat-btn"
                  onClick={() => onOpenConversation(conversation.id)}
                >
                  Open <ArrowUpRight size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
