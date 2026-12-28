import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '../api.ts';
import type { HistoryResponse, PageId } from '../types.ts';

interface HistoryViewProps {
  userId: string;
  refreshToken: number;
  onNavigate: (page: PageId) => void;
  onOpenConversation: (conversationId: string) => void;
  onDataChanged: () => void;
  onToast: (message: string) => void;
}

export function HistoryView({
  userId,
  refreshToken,
  onNavigate,
  onOpenConversation,
  onDataChanged,
  onToast,
}: HistoryViewProps) {
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .history(userId, 100)
      .then((data) => {
        if (active) {
          setHistory(data);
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

  async function handleDelete(conversationId: string) {
    try {
      await api.deleteConversation(userId, conversationId);
      setConfirmId(null);
      onDataChanged();
      onToast('Conversation deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete conversation.');
    }
  }

  return (
    <div className="bb-stagger">
      <section className="hat-hero">
        <h1>History</h1>
        <p>Apni saari conversations dekho, kholo ya delete karo.</p>
      </section>

      {error && <div className="hat-note">History unavailable: {error}</div>}
      <p className="hat-caption">{history?.total ?? 0} conversation(s)</p>

      {!history || history.conversations.length === 0 ? (
        <div>
          <div className="hat-note">
            Abhi tak koi conversation nahi hai. AI Chat page par jaake doubt poocho.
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
          {history.conversations.map((conversation) => (
            <div key={conversation.id} className="hat-panel" style={{ marginBottom: 0 }}>
              <div className="hat-row-between">
                <div>
                  <strong>{conversation.title}</strong>
                  <div className="hat-muted" style={{ fontSize: '0.84rem', marginTop: '0.2rem' }}>
                    {conversation.subject} · {conversation.student_level} ·{' '}
                    {conversation.message_count} messages ·{' '}
                    {conversation.updated_at.slice(0, 19).replace('T', ' ')}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="hat-btn"
                    onClick={() => onOpenConversation(conversation.id)}
                  >
                    Open
                  </button>
                  {confirmId !== conversation.id && (
                    <button
                      type="button"
                      className="hat-btn"
                      onClick={() => setConfirmId(conversation.id)}
                    >
                      <Trash2 size={15} /> Delete
                    </button>
                  )}
                </div>
              </div>

              {confirmId === conversation.id && (
                <div style={{ marginTop: '0.75rem' }}>
                  <div className="hat-warn">
                    Delete this conversation and its saved answers?
                  </div>
                  <div className="hat-two-col" style={{ marginTop: '0.5rem' }}>
                    <button
                      type="button"
                      className="hat-btn is-primary"
                      onClick={() => handleDelete(conversation.id)}
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      className="hat-btn"
                      onClick={() => setConfirmId(null)}
                    >
                      Keep conversation
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
