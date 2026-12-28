import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
} from 'lucide-react';
import { api } from '../api.ts';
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

  const satisfaction = metrics?.satisfaction_rate;
  const p50 = metrics?.latency_ms?.p50;

  return (
    <div className="hat-fade">
      <section className="hat-welcome-card">
        <div>
          <div className="hat-eyebrow">YOUR PERSONAL LEARNING STUDIO</div>
          <h1>Welcome to BolBodh</h1>
          <p>
            Big ideas, made easier to understand. Ask naturally, learn at your
            pace, and come back whenever you’re ready.
          </p>
          <div className="hat-context-chips">
            <span>{subject}</span>
            <span>{level} level</span>
          </div>
        </div>
        <div className="hat-welcome-art" aria-hidden="true">
          <div className="hat-welcome-mark">ब</div>
          <span className="hat-welcome-tag tag-ask">ASK</span>
          <span className="hat-welcome-tag tag-learn">LEARN</span>
          <span className="hat-welcome-tag tag-practice">PRACTICE</span>
        </div>
      </section>

      <h4>Your learning snapshot</h4>
      {metricsError && (
        <div className="hat-note">
          Activity metrics are unavailable right now: {metricsError}
        </div>
      )}

      <div className="hat-metrics-grid">
        <div className="hat-card hat-stat">
          <div className="hat-stat-value">{metrics?.total_questions ?? '—'}</div>
          <div className="hat-stat-label">Doubts asked</div>
        </div>
        <div className="hat-card hat-stat">
          <div className="hat-stat-value">{metrics?.total_conversations ?? '—'}</div>
          <div className="hat-stat-label">Conversations</div>
        </div>
        <div className="hat-card hat-stat">
          <div className="hat-stat-value">
            {typeof satisfaction === 'number'
              ? `${Math.round(satisfaction * 100)}%`
              : '—'}
          </div>
          <div className="hat-stat-label">Satisfaction</div>
        </div>
        <div className="hat-card hat-stat">
          <div className="hat-stat-value">
            {typeof p50 === 'number' ? `${p50.toFixed(0)} ms` : '—'}
          </div>
          <div className="hat-stat-label">Median response</div>
        </div>
      </div>

      <div className="hat-actions-grid">
        <div className="hat-panel" style={{ marginBottom: 0 }}>
          <div className="hat-card-kicker">START LEARNING</div>
          <h3>What would you like to understand?</h3>
          <p className="hat-caption" style={{ fontSize: '0.94rem', marginTop: '0.45rem' }}>
            No perfect wording needed. Ask in Hinglish, English, or a mix—we’ll
            work through the idea one step at a time.
          </p>
          <div className="hat-focus-line">
            <span>Current focus</span>
            <strong>
              {subject} · {level}
            </strong>
          </div>
          <button
            type="button"
            className="hat-btn is-primary is-full"
            onClick={() => onNavigate('chat')}
          >
            Ask a question <ArrowRight size={16} />
          </button>
        </div>

        <div className="hat-learning-plan">
          <div className="hat-card-kicker">A SIMPLE WAY TO LEARN</div>
          <h3>Build understanding, one step at a time.</h3>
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

      <h4>Pick up where you left off</h4>
      {historyError ? (
        <div className="hat-note">History unavailable: {historyError}</div>
      ) : !history || history.conversations.length === 0 ? (
        <div className="hat-note">
          No conversations yet. Start with a question whenever you’re ready.
        </div>
      ) : (
        <div style={{ marginTop: '0.6rem', display: 'grid', gap: '0.7rem' }}>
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
  );
}
