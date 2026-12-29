import { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  History,
  Home,
  LineChart,
  MessageSquare,
  Network,
  Plus,
  Settings,
  Stethoscope,
} from 'lucide-react';
import { api, newUserId } from './api.ts';
import { BrandLogo } from './components/BrandLogo.tsx';
import {
  STUDENT_LEVELS,
  SUBJECTS,
  type HealthResponse,
  type PageId,
  type ThreadEntry,
} from './types.ts';
import { DashboardView } from './views/DashboardView.tsx';
import { LearningDnaView } from './views/LearningDnaView.tsx';
import { DoubtAutopsyView } from './views/DoubtAutopsyView.tsx';
import { ChatView } from './views/ChatView.tsx';
import { HistoryView } from './views/HistoryView.tsx';
import { SavedDoubtsView } from './views/SavedDoubtsView.tsx';
import { EvaluationView } from './views/EvaluationView.tsx';
import { SettingsView } from './views/SettingsView.tsx';

const STORAGE_USER_KEY = 'bolbodh_user_id';

function loadUserId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_USER_KEY);
    if (existing) return existing;
    const minted = newUserId();
    localStorage.setItem(STORAGE_USER_KEY, minted);
    return minted;
  } catch {
    return newUserId();
  }
}

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ id: PageId; title: string; short: string; icon: typeof Home }>;
}> = [
  {
    label: 'Learn',
    items: [
      { id: 'dashboard', title: 'Dashboard', short: 'Home', icon: Home },
      { id: 'dna', title: 'Learning DNA', short: 'DNA', icon: Network },
      { id: 'autopsy', title: 'Doubt Autopsy', short: 'Autopsy', icon: Stethoscope },
      { id: 'chat', title: 'AI Chat', short: 'Chat', icon: MessageSquare },
      { id: 'history', title: 'History', short: 'History', icon: History },
      { id: 'saved', title: 'Saved Doubts', short: 'Saved', icon: Bookmark },
    ],
  },
  {
    label: 'Insights',
    items: [
      { id: 'evaluation', title: 'Evaluation', short: 'Eval', icon: LineChart },
    ],
  },
  {
    label: 'General',
    items: [
      { id: 'settings', title: 'Settings', short: 'Settings', icon: Settings },
    ],
  },
];

const FLAT_NAV = NAV_GROUPS.flatMap((g) => g.items);

export default function App() {
  const [userId, setUserId] = useState<string>(() => loadUserId());
  const [page, setPage] = useState<PageId>('dashboard');
  const [subject, setSubject] = useState<string>(SUBJECTS[0]);
  const [level, setLevel] = useState<string>(STUDENT_LEVELS[0]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [thread, setThread] = useState<ThreadEntry[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [draftPrompt, setDraftPrompt] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2800);
  }, []);

  const bumpRefresh = useCallback(() => {
    setRefreshToken((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    api
      .health(userId)
      .then((data) => {
        if (active) {
          setHealth(data);
          setHealthError(null);
        }
      })
      .catch((err) => {
        if (active) setHealthError(err instanceof Error ? err.message : 'Unreachable');
      });
    return () => {
      active = false;
    };
  }, [userId, refreshToken]);

  async function handleOpenConversation(id: string) {
    try {
      const detail = await api.conversation(userId, id);
      const loaded: ThreadEntry[] = detail.messages.map((m) =>
        m.role === 'user'
          ? { type: 'question', content: m.content }
          : {
              type: 'answer',
              payload: {
                conversation_id: detail.id,
                user_message_id: '',
                answer_message_id: m.id,
                answer_sections: {},
                answer_text: m.content,
                model_mode: m.model_mode || 'live',
                subject: detail.subject,
                level: detail.student_level,
              },
            },
      );
      setConversationId(detail.id);
      setThread(loaded);
      if (detail.subject) setSubject(detail.subject);
      if (detail.student_level) setLevel(detail.student_level);
      setPage('chat');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open conversation.');
    }
  }

  function handleNewConversation() {
    setConversationId(null);
    setThread([]);
    setDraftPrompt(null);
    setPage('chat');
  }

  function handleAskPrompt(prompt: string, targetSubject?: string) {
    if (targetSubject && (SUBJECTS as readonly string[]).includes(targetSubject)) {
      setSubject(targetSubject);
    }
    setConversationId(null);
    setThread([]);
    setDraftPrompt(prompt);
    setPage('chat');
  }

  function handleResetSession() {
    const fresh = newUserId();
    try {
      localStorage.setItem(STORAGE_USER_KEY, fresh);
    } catch {
      // ignore storage errors
    }
    setUserId(fresh);
    setConversationId(null);
    setThread([]);
    bumpRefresh();
    showToast('New anonymous session started.');
  }

  const db = health?.database;
  const llm = health?.llm_provider;

  return (
    <>
      <div className="bb-ambient" aria-hidden="true">
        <div className="bb-ambient-orb is-teal" />
        <div className="bb-ambient-orb is-brass" />
      </div>

      <div className="hat-shell">
        <aside className="hat-sidebar">
          <button
            type="button"
            className="bb-brand-lockup"
            onClick={() => setPage('dashboard')}
            aria-label="BolBodh — Go to Dashboard"
          >
            <span className="bb-brand-emblem" aria-hidden="true">
              <BrandLogo variant="emblem" />
            </span>
            <span className="bb-brand-text">
              <span className="bb-brand-wordmark">BolBodh</span>
              <span className="bb-brand-tagline">Samjho apni bhasha mein.</span>
            </span>
          </button>

        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="hat-nav-label">{group.label}</div>
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`hat-nav-link ${page === item.id ? 'is-active' : ''}`}
                  onClick={() => setPage(item.id)}
                >
                  <Icon size={17} /> {item.title}
                </button>
              );
            })}
          </div>
        ))}

        <hr className="hat-divider" />

        <h4 style={{ fontSize: '0.96rem', marginBottom: '0.25rem' }}>
          Your learning context
        </h4>
        <label className="hat-field-label" htmlFor="sidebar-subject">
          Subject
        </label>
        <select
          id="sidebar-subject"
          className="hat-select"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        >
          {SUBJECTS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <label className="hat-field-label" htmlFor="sidebar-level">
          Student level
        </label>
        <select
          id="sidebar-level"
          className="hat-select"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          {STUDENT_LEVELS.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="hat-btn is-full"
          style={{ marginTop: '0.65rem' }}
          onClick={handleNewConversation}
        >
          <Plus size={16} /> New conversation
        </button>

        <hr className="hat-divider" />

        <h4 style={{ fontSize: '0.96rem', marginBottom: '0.35rem' }}>
          System status
        </h4>
        {healthError ? (
          <>
            <div className="hat-status">
              <span className="hat-status-dot is-warn" /> Backend unreachable
            </div>
            <p className="hat-caption">{healthError}</p>
          </>
        ) : (
          <>
            <div className="hat-status">
              <span
                className={`hat-status-dot ${db?.connected ? 'is-ok' : 'is-warn'}`}
              />
              {db?.connected ? 'Database connected' : 'In-memory store active'}
            </div>
            <div className="hat-status">
              <span
                className={`hat-status-dot ${llm?.configured ? 'is-ok' : 'is-warn'}`}
              />
              {llm?.configured
                ? 'Live model ready'
                : 'Live model not configured'}
            </div>
            {health && (
              <p className="hat-caption" style={{ marginTop: '0.25rem' }}>
                v{health.version} · {health.environment} · {llm?.provider}
              </p>
            )}
          </>
        )}

        <hr className="hat-divider" />
        <p className="hat-caption" style={{ fontSize: '0.75rem', lineHeight: 1.45 }}>
          Educational assistant — not a replacement for textbooks, teachers or
          official university material.
        </p>
      </aside>

      <div className="hat-main-wrap">
        <nav className="hat-mobile-nav" aria-label="Primary navigation">
          <button
            type="button"
            className="hat-mobile-brand"
            onClick={() => setPage('dashboard')}
            aria-label="BolBodh — Go to Dashboard"
          >
            <BrandLogo variant="mobile" />
            <strong>BolBodh</strong>
          </button>
          <div className="hat-mobile-grid">
            {FLAT_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`hat-mobile-btn ${page === item.id ? 'is-active' : ''}`}
                  onClick={() => setPage(item.id)}
                >
                  <Icon size={13} /> {item.short}
                </button>
              );
            })}
          </div>
        </nav>

        <main className="hat-main">
          <div key={page}>
          {page === 'dashboard' && (
            <DashboardView
              userId={userId}
              subject={subject}
              level={level}
              refreshToken={refreshToken}
              onNavigate={setPage}
              onOpenConversation={handleOpenConversation}
            />
          )}
          {page === 'dna' && (
            <LearningDnaView
              userId={userId}
              subject={subject}
              refreshToken={refreshToken}
              onSubjectChange={setSubject}
              onAskPrompt={handleAskPrompt}
              onOpenAutopsy={() => setPage('autopsy')}
              onToast={showToast}
            />
          )}
          {page === 'autopsy' && (
            <DoubtAutopsyView
              userId={userId}
              refreshToken={refreshToken}
              onNavigate={setPage}
              onDataChanged={bumpRefresh}
              onToast={showToast}
            />
          )}
          {page === 'chat' && (
            <ChatView
              userId={userId}
              subject={subject}
              level={level}
              conversationId={conversationId}
              thread={thread}
              prefilledPrompt={draftPrompt}
              onPrefillConsumed={() => setDraftPrompt(null)}
              onConversationChange={setConversationId}
              onThreadChange={setThread}
              onDataChanged={bumpRefresh}
              onToast={showToast}
            />
          )}
          {page === 'history' && (
            <HistoryView
              userId={userId}
              refreshToken={refreshToken}
              onNavigate={setPage}
              onOpenConversation={handleOpenConversation}
              onDataChanged={bumpRefresh}
              onToast={showToast}
            />
          )}
          {page === 'saved' && (
            <SavedDoubtsView
              userId={userId}
              refreshToken={refreshToken}
              onNavigate={setPage}
              onDataChanged={bumpRefresh}
              onToast={showToast}
            />
          )}
          {page === 'evaluation' && (
            <EvaluationView userId={userId} refreshToken={refreshToken} />
          )}
          {page === 'settings' && (
            <SettingsView
              subject={subject}
              level={level}
              health={health}
              healthError={healthError}
              onSubjectChange={setSubject}
              onLevelChange={setLevel}
              onResetSession={handleResetSession}
            />
          )}
          </div>
        </main>
      </div>

      {toast && <div className="hat-toast">{toast}</div>}
      </div>
    </>
  );
}
