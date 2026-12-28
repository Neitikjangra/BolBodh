import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '../api.ts';
import type { PageId, SavedDoubtList } from '../types.ts';

interface SavedDoubtsViewProps {
  userId: string;
  refreshToken: number;
  onNavigate: (page: PageId) => void;
  onDataChanged: () => void;
  onToast: (message: string) => void;
}

export function SavedDoubtsView({
  userId,
  refreshToken,
  onNavigate,
  onDataChanged,
  onToast,
}: SavedDoubtsViewProps) {
  const [saved, setSaved] = useState<SavedDoubtList | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .saved(userId, 200)
      .then((data) => {
        if (active) {
          setSaved(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unavailable');
      });
    return () => {
      active = false;
    };
  }, [userId, refreshToken]);

  async function handleRemove(savedId: string) {
    try {
      await api.deleteSaved(userId, savedId);
      onDataChanged();
      onToast('Removed from saved doubts.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove saved doubt.');
    }
  }

  return (
    <div className="bb-stagger">
      <section className="hat-hero">
        <h1>Saved Doubts</h1>
        <p>Revision ke liye important answers yahan bookmark karo.</p>
      </section>

      {error && <div className="hat-note">Saved doubts unavailable: {error}</div>}
      <p className="hat-caption">{saved?.total ?? 0} saved answer(s)</p>

      {!saved || saved.items.length === 0 ? (
        <div>
          <div className="hat-note">
            Abhi koi saved answer nahi hai. AI Chat mein kisi answer ke neeche
            &apos;Save&apos; par click karo.
          </div>
          <button
            type="button"
            className="hat-btn is-primary"
            style={{ marginTop: '0.6rem' }}
            onClick={() => onNavigate('chat')}
          >
            Go to AI Chat
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '0.85rem' }}>
          {saved.items.map((item) => {
            const modeClass =
              item.model_mode === 'live'
                ? 'live'
                : item.model_mode === 'finetuned'
                  ? 'finetuned'
                  : 'seed';
            const modeLabel =
              item.model_mode === 'live'
                ? 'Live AI Model'
                : item.model_mode === 'finetuned'
                  ? 'Fine-Tuned Model'
                  : 'Seed Demo Mode';

            return (
              <div key={item.id} className="hat-panel" style={{ marginBottom: 0 }}>
                <div className="hat-row-between" style={{ marginBottom: '0.5rem' }}>
                  <div className="hat-badges" style={{ marginBottom: 0 }}>
                    <span className={`hat-badge ${modeClass}`}>{modeLabel}</span>
                    <span className="bb-meta-sep" aria-hidden="true">·</span>
                    <span className="hat-badge neutral">{item.subject || '—'}</span>
                    <span className="bb-meta-sep" aria-hidden="true">·</span>
                    <span className="hat-badge neutral">{item.student_level || '—'}</span>
                  </div>
                  <button
                    type="button"
                    className="hat-btn"
                    onClick={() => handleRemove(item.id)}
                  >
                    <Trash2 size={15} /> Remove
                  </button>
                </div>

                {item.question && (
                  <p style={{ margin: '0.35rem 0', fontWeight: 700 }}>
                    Q: {item.question}
                  </p>
                )}
                {item.answer_excerpt && (
                  <div className="hat-section-body">{item.answer_excerpt}</div>
                )}
                {item.note && (
                  <p className="hat-caption" style={{ marginTop: '0.4rem' }}>
                    Note: {item.note}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
