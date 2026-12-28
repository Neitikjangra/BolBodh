import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Network,
  RotateCcw,
  SearchCheck,
  Stethoscope,
} from 'lucide-react';
import { ApiError, api } from '../api.ts';
import type { AutopsyCaseSummary, AutopsySession, PageId } from '../types.ts';

interface DoubtAutopsyViewProps {
  userId: string;
  refreshToken: number;
  onNavigate: (page: PageId) => void;
  onDataChanged: () => void;
  onToast: (message: string) => void;
}

const STAGES = [
  { step: 1, label: 'Wrong answer' },
  { step: 2, label: 'Misconception' },
  { step: 3, label: 'Diagnostic probe' },
  { step: 4, label: 'Knowledge gap' },
  { step: 5, label: 'Micro-lesson' },
  { step: 6, label: 'Re-test' },
];

function activeStageNumber(session: AutopsySession | null): number {
  if (!session) return 1;
  if (session.stage === 'diagnosed_misconception') return 3;
  if (session.stage === 'gap_found') return 6;
  return 7; // completed all 6
}

export function DoubtAutopsyView({
  userId,
  refreshToken,
  onNavigate,
  onDataChanged,
  onToast,
}: DoubtAutopsyViewProps) {
  const [cases, setCases] = useState<AutopsyCaseSummary[]>([]);
  const [history, setHistory] = useState<AutopsySession[]>([]);
  const [session, setSession] = useState<AutopsySession | null>(null);
  const [customQuestion, setCustomQuestion] = useState('');
  const [customAnswer, setCustomAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .autopsyCases(userId)
      .then((res) => {
        if (active) setCases(res.cases);
      })
      .catch(() => {
        // non-fatal
      });
    api
      .autopsyHistory(userId)
      .then((res) => {
        if (active) setHistory(res.sessions);
      })
      .catch(() => {
        // non-fatal
      });
    return () => {
      active = false;
    };
  }, [userId, refreshToken]);

  async function refreshHistory() {
    try {
      const res = await api.autopsyHistory(userId);
      setHistory(res.sessions);
    } catch {
      // ignore
    }
  }

  async function handleStartCase(caseId: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const created = await api.startAutopsy(userId, { case_id: caseId });
      setSession(created);
      onToast('Misconception diagnosed — answer the diagnostic probe.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start autopsy.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStartCustom(e: FormEvent) {
    e.preventDefault();
    if (busy || (!customQuestion.trim() && !customAnswer.trim())) return;
    setBusy(true);
    setError(null);
    try {
      const created = await api.startAutopsy(userId, {
        question: customQuestion.trim(),
        student_answer: customAnswer.trim(),
      });
      setSession(created);
      setCustomQuestion('');
      setCustomAnswer('');
      onToast('Autopsy started — isolating the root cause.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not diagnose your answer.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDiagnosticChoice(optionId: string) {
    if (!session || busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.diagnoseAutopsy(userId, {
        session_id: session.id,
        option_id: optionId,
      });
      setSession(updated);
      onDataChanged();
      await refreshHistory();
      onToast('Root knowledge gap logged to Learning DNA.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setSession(null);
        setError(
          'This autopsy session expired after a server restart. Pick a case below to start again.',
        );
      } else {
        setError(err instanceof Error ? err.message : 'Could not submit diagnostic choice.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRetestChoice(optionId: string) {
    if (!session || busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.retestAutopsy(userId, {
        session_id: session.id,
        option_id: optionId,
      });
      setSession(updated);
      onDataChanged();
      await refreshHistory();
      onToast(
        updated.retest_outcome?.is_correct
          ? 'Misconception resolved and synced to Learning DNA!'
          : 'Gap logged for one more quick review.',
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setSession(null);
        setError(
          'This autopsy session expired after a server restart. Pick a case below to start again.',
        );
      } else {
        setError(err instanceof Error ? err.message : 'Could not grade re-test.');
      }
    } finally {
      setBusy(false);
    }
  }

  const stageNum = activeStageNumber(session);

  return (
    <div className="bb-stagger">
      <section className="hat-hero bb-dna-hero">
        <div>
          <div className="hat-eyebrow">02 · Root Cause Detection</div>
          <h1>Doubt Autopsy</h1>
          <p>
            Don’t just generate another long explanation. Diagnose <em>why</em> an answer went
            wrong, ask one targeted probe, fix the exact missing concept, and verify mastery.
          </p>
        </div>
        {session && (
          <div className="bb-dna-hero-actions">
            <button
              type="button"
              className="hat-btn"
              onClick={() => setSession(null)}
            >
              <RotateCcw size={14} /> New autopsy
            </button>
          </div>
        )}
      </section>

      {/* 6-Stage diagnostic progress rail */}
      <div className="bb-autopsy-rail" aria-label="Autopsy diagnostic stages">
        {STAGES.map((st) => {
          const isDone = stageNum > st.step;
          const isCurrent = stageNum === st.step;
          return (
            <div
              key={st.step}
              className={`bb-rail-step ${isDone ? 'is-done' : ''} ${
                isCurrent ? 'is-current' : ''
              }`}
            >
              <span className="bb-rail-num">
                {isDone ? <CheckCircle2 size={13} /> : `0${st.step}`}
              </span>
              <span className="bb-rail-label">{st.label}</span>
            </div>
          );
        })}
      </div>

      {error && <div className="hat-warn">{error}</div>}

      {/* Entry Screen: Custom Wrong Answer + Curated Cases */}
      {!session && (
        <>
          <form className="hat-panel bb-autopsy-form" onSubmit={handleStartCustom}>
            <div className="hat-card-kicker">Step 01 · Paste a wrong or confusing attempt</div>
            <h3>Run an autopsy on your own doubt</h3>
            <p className="hat-caption" style={{ marginTop: '0.25rem', marginBottom: '0.9rem' }}>
              Describe the question and what you thought the answer was. BolBodh matches it to
              the closest underlying misconception and walks you through a focused 6-step fix.
            </p>
            <div className="hat-two-col">
              <div>
                <label className="hat-field-label" htmlFor="autopsy-q">
                  Question or concept
                </label>
                <input
                  id="autopsy-q"
                  type="text"
                  className="hat-input"
                  value={customQuestion}
                  onChange={(e) => setCustomQuestion(e.target.value)}
                  placeholder="e.g., Why did my LEFT JOIN drop unmatched students?"
                />
              </div>
              <div>
                <label className="hat-field-label" htmlFor="autopsy-a">
                  Your attempted (incorrect or unsure) answer
                </label>
                <input
                  id="autopsy-a"
                  type="text"
                  className="hat-input"
                  value={customAnswer}
                  onChange={(e) => setCustomAnswer(e.target.value)}
                  placeholder="e.g., Because LEFT JOIN hides NULL rows automatically"
                />
              </div>
            </div>
            <div style={{ marginTop: '0.9rem' }}>
              <button
                type="submit"
                className="hat-btn is-primary"
                disabled={busy || (!customQuestion.trim() && !customAnswer.trim())}
              >
                <Stethoscope size={16} /> Diagnose my misconception <ArrowRight size={15} />
              </button>
            </div>
          </form>

          <div>
            <h2 className="bb-section-heading">Or diagnose a common misconception case</h2>
            <div className="bb-autopsy-grid">
              {cases.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="hat-card bb-case-card"
                  disabled={busy}
                  onClick={() => handleStartCase(item.id)}
                >
                  <div className="bb-meta-line" style={{ fontSize: '0.75rem' }}>
                    <strong>{item.subject}</strong>
                    <span className="bb-meta-sep" aria-hidden="true">·</span>
                    <span>{item.concept_label}</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p className="bb-case-quote">&ldquo;{item.sample_wrong_answer}&rdquo;</p>
                  <span className="bb-case-cta">
                    Start autopsy <ArrowRight size={14} />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Active Autopsy Flow */}
      {session && (
        <div className="bb-autopsy-active bb-stagger">
          {/* Step 1 + 2 Summary Card */}
          <section className="bb-bridge-banner">
            <div className="bb-bridge-copy">
              <div className="hat-card-kicker" style={{ color: '#e9c98d' }}>
                Step 02 · Misconception identified · {session.concept_label}
              </div>
              <h2>{session.misconception_headline}</h2>
              <p>{session.misconception_explanation}</p>
              <div className="bb-autopsy-attempt">
                <span>Your answer:</span> &ldquo;{session.student_answer}&rdquo;
              </div>
            </div>
          </section>

          {/* Step 3: Diagnostic Probe */}
          {session.stage === 'diagnosed_misconception' && (
            <section className="hat-panel">
              <div className="hat-card-kicker">
                <SearchCheck size={13} style={{ verticalAlign: '-2px', marginRight: '0.35rem' }} />
                Step 03 · One diagnostic question
              </div>
              <h3 style={{ fontSize: '1.12rem', lineHeight: 1.4, marginTop: '0.25rem' }}>
                {session.diagnostic_question}
              </h3>
              <p className="hat-caption" style={{ margin: '0.4rem 0 1rem' }}>
                Pick the option closest to what you currently think—no penalty, this only pinpoints
                the exact knowledge gap.
              </p>
              <div className="bb-option-stack">
                {session.diagnostic_options.map((opt, idx) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="bb-option-card"
                    disabled={busy}
                    onClick={() => handleDiagnosticChoice(opt.id)}
                  >
                    <span className="bb-option-letter">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Step 4 + 5: Root Knowledge Gap + Micro-Lesson */}
          {session.gap_result && (
            <section className="hat-panel bb-gap-panel">
              <div className="hat-row-between" style={{ alignItems: 'flex-start' }}>
                <div>
                  <div className="hat-card-kicker" style={{ color: '#946c2e' }}>
                    <AlertTriangle size={13} style={{ verticalAlign: '-2px', marginRight: '0.35rem' }} />
                    Step 04 · Actual knowledge gap found
                  </div>
                  <h3 style={{ fontSize: '1.2rem' }}>{session.gap_result.knowledge_gap_title}</h3>
                </div>
                <span className="hat-badge seed">
                  Missing prereq: {session.gap_result.missing_prerequisite_label}
                </span>
              </div>
              <p style={{ margin: '0.55rem 0 1rem', lineHeight: 1.6, color: 'var(--ink-800)' }}>
                {session.gap_result.knowledge_gap_detail}
              </p>

              <div className="bb-contrast-grid">
                <div className="bb-contrast-box is-wrong">
                  <span>Wrong mental model</span>
                  <p>{session.gap_result.wrong_mental_model}</p>
                </div>
                <div className="bb-contrast-box is-right">
                  <span>Right intuition</span>
                  <p>{session.gap_result.right_intuition}</p>
                </div>
              </div>

              <div className="bb-microlesson">
                <div className="hat-card-kicker">
                  <Lightbulb size={13} style={{ verticalAlign: '-2px', marginRight: '0.35rem' }} />
                  Step 05 · Focused Hinglish micro-lesson
                </div>
                <p>{session.gap_result.micro_lesson}</p>
                <div className="bb-mini-formula">{session.gap_result.mini_example}</div>
              </div>
            </section>
          )}

          {/* Step 6: Re-test Understanding */}
          {session.stage === 'gap_found' && session.retest_question && session.retest_options && (
            <section className="hat-panel">
              <div className="hat-card-kicker">Step 06 · Test understanding again</div>
              <h3 style={{ fontSize: '1.1rem', lineHeight: 1.4, marginTop: '0.25rem' }}>
                {session.retest_question}
              </h3>
              <div className="bb-option-stack" style={{ marginTop: '0.9rem' }}>
                {session.retest_options.map((opt, idx) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="bb-option-card"
                    disabled={busy}
                    onClick={() => handleRetestChoice(opt.id)}
                  >
                    <span className="bb-option-letter">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Final Outcome Report */}
          {session.retest_outcome && (
            <section
              className={`hat-panel bb-outcome-card ${
                session.retest_outcome.is_correct ? 'is-resolved' : 'is-review'
              }`}
            >
              <div className="bb-outcome-head">
                {session.retest_outcome.is_correct ? (
                  <CheckCircle2 size={24} style={{ color: 'var(--teal)' }} />
                ) : (
                  <AlertTriangle size={24} style={{ color: '#a94423' }} />
                )}
                <div>
                  <h3>
                    {session.retest_outcome.is_correct
                      ? 'Autopsy resolved — gap closed!'
                      : 'Needs one more quick rep'}
                  </h3>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', color: 'var(--ink-600)' }}>
                    {session.retest_outcome.dna_action}
                  </p>
                </div>
              </div>
              <p style={{ margin: '0.8rem 0', lineHeight: 1.6 }}>
                {session.retest_outcome.explanation}
              </p>
              {!session.retest_outcome.is_correct && (
                <div className="hat-note">
                  <strong>Correct understanding:</strong> {session.retest_outcome.correct_option_label}
                </div>
              )}
              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: '0.8rem' }}>
                <button
                  type="button"
                  className="hat-btn is-primary"
                  onClick={() => onNavigate('dna')}
                >
                  <Network size={15} /> Open Learning DNA
                </button>
                <button
                  type="button"
                  className="hat-btn"
                  onClick={() => setSession(null)}
                >
                  Run another autopsy
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Completed Autopsy History */}
      {history.length > 0 && !session && (
        <section style={{ marginTop: '1.75rem' }}>
          <h2 className="bb-section-heading">Recent autopsies</h2>
          <div style={{ display: 'grid', gap: '0.65rem' }}>
            {history.map((item) => (
              <div key={item.id} className="hat-card hat-row-between">
                <div>
                  <strong>{item.misconception_headline}</strong>
                  <div className="hat-muted" style={{ fontSize: '0.82rem', marginTop: '0.18rem' }}>
                    {item.subject} · {item.concept_label}
                    {item.gap_result ? ` · Gap: ${item.gap_result.missing_prerequisite_label}` : ''}
                  </div>
                </div>
                <span
                  className={`hat-badge ${
                    item.stage === 'resolved' ? 'live' : 'seed'
                  }`}
                >
                  {item.stage === 'resolved'
                    ? 'Resolved'
                    : item.stage === 'needs_review'
                      ? 'Needs review'
                      : 'In progress'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
