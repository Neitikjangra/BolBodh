import { useEffect, useState, type FormEvent } from 'react';
import { Bookmark, Send, ThumbsDown, ThumbsUp } from 'lucide-react';
import { ApiError, api } from '../api.ts';
import type { ChatResponse, ThreadEntry } from '../types.ts';

const SECTION_ORDER: Array<[keyof ChatResponse['answer_sections'], string]> = [
  ['explanation', 'Simple Hinglish Explanation'],
  ['example', 'One Practical Example'],
  ['common_mistake', 'One Common Mistake'],
  ['practice_question', 'One Practice Question'],
];

function modeBadge(mode: string) {
  if (mode === 'live') return { className: 'live', label: 'Live AI Model' };
  if (mode === 'finetuned') return { className: 'finetuned', label: 'Fine-Tuned Model' };
  return { className: 'seed', label: 'Seed Demo Mode' };
}

interface ChatViewProps {
  userId: string;
  subject: string;
  level: string;
  conversationId: string | null;
  thread: ThreadEntry[];
  prefilledPrompt?: string | null;
  onPrefillConsumed?: () => void;
  onConversationChange: (conversationId: string | null) => void;
  onThreadChange: (next: ThreadEntry[]) => void;
  onDataChanged: () => void;
  onToast: (message: string) => void;
}

export function ChatView({
  userId,
  subject,
  level,
  conversationId,
  thread,
  prefilledPrompt,
  onPrefillConsumed,
  onConversationChange,
  onThreadChange,
  onDataChanged,
  onToast,
}: ChatViewProps) {
  const [requestedMode, setRequestedMode] = useState<'auto' | 'live' | 'seed'>('auto');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (prefilledPrompt) {
      setInput(prefilledPrompt);
      onPrefillConsumed?.();
    }
  }, [prefilledPrompt, onPrefillConsumed]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const message = input.trim();
    if (!message || loading) return;

    setInput('');
    setError(null);
    const nextThread: ThreadEntry[] = [...thread, { type: 'question', content: message }];
    onThreadChange(nextThread);
    setLoading(true);

    try {
      const response = await api.chat(userId, {
        message,
        subject,
        level,
        conversation_id: conversationId,
        mode: requestedMode,
      });
      onConversationChange(response.conversation_id);
      onThreadChange([...nextThread, { type: 'answer', payload: response }]);
      onDataChanged();
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.status === 404 &&
        err.message.toLowerCase().includes('conversation not found')
      ) {
        onConversationChange(null);
        onThreadChange(thread);
        setInput(message);
        setError(
          'Previous session expired after a server restart. We started a fresh thread — click Send to ask again.',
        );
      } else {
        onThreadChange(thread);
        setInput(message);
        setError(err instanceof Error ? err.message : 'Something went wrong.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleFollowup(
    payload: ChatResponse,
    action: 'explain_more' | 'more_example',
  ) {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const result = await api.followup(userId, {
        message_id: payload.answer_message_id,
        action,
        subject: payload.subject || subject,
        level: payload.level || level,
      });
      onThreadChange([...thread, { type: 'answer', payload: result }]);
      onDataChanged();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setError(
          'That earlier answer is no longer in memory after a server restart. Ask the question again to continue.',
        );
      } else {
        setError(err instanceof Error ? err.message : 'Could not regenerate answer.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleFeedback(
    messageId: string,
    feedbackType: 'thumbs_up' | 'thumbs_down',
  ) {
    try {
      await api.feedback(userId, {
        message_id: messageId,
        rating: feedbackType === 'thumbs_up' ? 1 : -1,
        feedback_type: feedbackType,
      });
      onDataChanged();
      onToast('Feedback saved. Thanks!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save feedback.');
    }
  }

  async function handleSave(messageId: string) {
    try {
      await api.saveDoubt(userId, messageId);
      onDataChanged();
      onToast('Answer saved to your revision list.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save doubt.');
    }
  }

  return (
    <div className="bb-stagger">
      <section className="hat-hero">
        <h1>AI Chat</h1>
        <p>Poocho apne style mein — Hinglish, English, ya mix.</p>
      </section>

      <div className="hat-panel hat-chat-controls">
        <div>
          <label className="hat-field-label" htmlFor="chat-mode-select">
            Answer mode
          </label>
          <select
            id="chat-mode-select"
            className="hat-select"
            value={requestedMode}
            onChange={(e) =>
              setRequestedMode(e.target.value as 'auto' | 'live' | 'seed')
            }
          >
            <option value="auto">Auto (live if available)</option>
            <option value="live">Live AI model only</option>
            <option value="seed">Seed demo mode (offline)</option>
          </select>
        </div>
        <div className="hat-caption" style={{ fontSize: '0.88rem' }}>
          Subject: <strong>{subject}</strong> · Level: <strong>{level}</strong>
          <br />
          Change these from the sidebar.
        </div>
      </div>

      {requestedMode === 'seed' && (
        <div className="hat-note">
          Seed Demo Mode is an offline fallback. Answers are template-based and
          always labelled &apos;Seed Demo Mode&apos; — never presented as live AI output.
        </div>
      )}

      <hr className="hat-divider" />

      {thread.length === 0 && (
        <div className="hat-note">
          Koi bhi doubt poocho — jaise: &quot;Bhai, gradient descent mein learning
          rate zyada ho toh kya hota hai?&quot;
        </div>
      )}

      {thread.map((entry, idx) => {
        if (entry.type === 'question') {
          return (
            <div key={`q_${idx}`} className="hat-question">
              {entry.content}
            </div>
          );
        }

        const payload = entry.payload;
        const badge = modeBadge(payload.model_mode);
        const sections = payload.answer_sections || {};
        const hasSections = SECTION_ORDER.some(([k]) => Boolean(sections[k]));

        return (
          <div key={`a_${payload.answer_message_id || idx}`} style={{ marginBottom: '1.15rem' }}>
            <div className="hat-answer">
              <div className="hat-badges">
                <span className={`hat-badge ${badge.className}`}>{badge.label}</span>
                {payload.subject && (
                  <>
                    <span className="bb-meta-sep" aria-hidden="true">·</span>
                    <span className="hat-badge neutral">
                      {payload.subject}
                      {payload.secondary_subjects && payload.secondary_subjects.length > 0
                        ? ` + ${payload.secondary_subjects.join(', ')}`
                        : ''}
                    </span>
                  </>
                )}
                {payload.language_detected && (
                  <>
                    <span className="bb-meta-sep" aria-hidden="true">·</span>
                    <span className="hat-badge neutral bb-tabular">
                      {payload.language_detected}
                      {typeof payload.language_confidence === 'number'
                        ? ` ${Math.round(payload.language_confidence * 100)}%`
                        : ''}
                    </span>
                  </>
                )}
                {payload.level && (
                  <>
                    <span className="bb-meta-sep" aria-hidden="true">·</span>
                    <span className="hat-badge neutral">{payload.level}</span>
                  </>
                )}
                {typeof payload.latency_ms === 'number' && (
                  <>
                    <span className="bb-meta-sep" aria-hidden="true">·</span>
                    <span className="hat-badge neutral bb-tabular">{payload.latency_ms} ms</span>
                  </>
                )}
              </div>

              {hasSections ? (
                SECTION_ORDER.map(([key, title]) =>
                  sections[key] ? (
                    <div key={key} className="hat-section">
                      <div className="hat-section-title">{title}</div>
                      <div className="hat-section-body">{sections[key]}</div>
                    </div>
                  ) : null,
                )
              ) : (
                <div className="hat-section">
                  <div className="hat-section-body">{payload.answer_text}</div>
                </div>
              )}
            </div>

            {payload.needs_clarification && payload.clarification_question && (
              <div className="hat-note">
                <strong>Topic clarification:</strong> {payload.clarification_question}
              </div>
            )}

            {payload.model_mode === 'seed' && (
              <div className="hat-warn">
                Ye SEED DEMO MODE ka offline answer hai — koi live AI model
                generate nahi hua. Live answers ke liye backend par
                GEMINI_API_KEY configure karo.
              </div>
            )}

            {payload.warnings && payload.warnings.length > 0 && (
              <details className="hat-expander">
                <summary>Answer quality notes</summary>
                <ul style={{ margin: '0.35rem 0 0 1.2rem' }}>
                  {payload.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </details>
            )}

            {payload.answer_message_id && (
              <div className="hat-feedback-row">
                <button
                  type="button"
                  className="hat-btn"
                  onClick={() => handleFeedback(payload.answer_message_id, 'thumbs_up')}
                >
                  <ThumbsUp size={15} /> Helpful
                </button>
                <button
                  type="button"
                  className="hat-btn"
                  onClick={() => handleFeedback(payload.answer_message_id, 'thumbs_down')}
                >
                  <ThumbsDown size={15} /> Not helpful
                </button>
                <button
                  type="button"
                  className="hat-btn"
                  disabled={loading}
                  onClick={() => handleFollowup(payload, 'explain_more')}
                >
                  Explain more simply
                </button>
                <button
                  type="button"
                  className="hat-btn"
                  disabled={loading}
                  onClick={() => handleFollowup(payload, 'more_example')}
                >
                  Give one more example
                </button>
                <button
                  type="button"
                  className="hat-btn"
                  onClick={() => handleSave(payload.answer_message_id)}
                >
                  <Bookmark size={15} /> Save
                </button>
              </div>
            )}
          </div>
        );
      })}

      {loading && (
        <div className="bb-thinking" role="status" aria-live="polite">
          <div className="bb-dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <span>Soch raha hoon… structuring your 4-section explanation</span>
        </div>
      )}
      {error && <div className="hat-warn">{error}</div>}

      <form className="hat-chat-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Apna doubt likho... (Enter to send)"
          disabled={loading}
        />
        <button type="submit" className="hat-btn is-primary" disabled={loading || !input.trim()}>
          <Send size={15} /> Send
        </button>
      </form>
    </div>
  );
}
