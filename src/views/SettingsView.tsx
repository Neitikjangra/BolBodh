import { RefreshCw } from 'lucide-react';
import { STUDENT_LEVELS, SUBJECTS, type HealthResponse } from '../types.ts';

interface SettingsViewProps {
  subject: string;
  level: string;
  health: HealthResponse | null;
  healthError: string | null;
  onSubjectChange: (value: string) => void;
  onLevelChange: (value: string) => void;
  onResetSession: () => void;
}

export function SettingsView({
  subject,
  level,
  health,
  healthError,
  onSubjectChange,
  onLevelChange,
  onResetSession,
}: SettingsViewProps) {
  const db = health?.database;
  const llm = health?.llm_provider;
  const missing = health?.missing_credentials ?? [];

  return (
    <div className="bb-stagger">
      <section className="hat-hero">
        <h1>Settings</h1>
        <p>Session, connection aur system status — sab transparent.</p>
      </section>

      <div className="hat-panel">
        <h4>Session privacy</h4>
        <p style={{ margin: '0.45rem 0' }}>
          Anonymous session active. The session identifier separates records but is
          not an authentication credential.
        </p>
        <div className="hat-note">
          Anonymous mode is not account authentication. Avoid entering passwords,
          payment details, or other sensitive personal information.
        </div>

        <div className="hat-two-col" style={{ margin: '0.85rem 0' }}>
          <div>
            <label className="hat-field-label" htmlFor="settings-subject">
              Default subject
            </label>
            <select
              id="settings-subject"
              className="hat-select"
              value={subject}
              onChange={(e) => onSubjectChange(e.target.value)}
            >
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="hat-field-label" htmlFor="settings-level">
              Default student level
            </label>
            <select
              id="settings-level"
              className="hat-select"
              value={level}
              onChange={(e) => onLevelChange(e.target.value)}
            >
              {STUDENT_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button type="button" className="hat-btn" onClick={onResetSession}>
          <RefreshCw size={15} /> Start a fresh session (new anonymous id)
        </button>
      </div>

      <hr className="hat-divider" />

      {healthError && (
        <div className="hat-warn">Backend unreachable: {healthError}</div>
      )}

      {health && (
        <div className="hat-panel">
          <h4>Connection &amp; dependencies</h4>
          <p style={{ fontSize: '0.9rem', margin: '0.45rem 0 0.9rem' }}>
            <strong>Status:</strong> {health.status} · <strong>Version:</strong>{' '}
            {health.version} · <strong>Environment:</strong> {health.environment}
          </p>

          <div className="hat-two-col">
            <div>
              <h4 style={{ fontSize: '0.92rem', marginBottom: '0.4rem' }}>Database</h4>
              <div className="hat-status-panel">
                <span
                  className={`hat-status-dot ${db?.connected ? 'is-ok' : 'is-warn'}`}
                />
                <div>
                  <strong>{db?.connected ? 'Connected' : 'In-memory store'}</strong>
                  <small>{db?.detail || 'Supabase PostgreSQL'}</small>
                </div>
              </div>
              <p className="hat-caption" style={{ marginTop: '0.35rem' }}>
                Configured: {db?.configured ? 'Yes' : 'No'}
              </p>
            </div>

            <div>
              <h4 style={{ fontSize: '0.92rem', marginBottom: '0.4rem' }}>
                Live AI model
              </h4>
              <div className="hat-status-panel">
                <span
                  className={`hat-status-dot ${llm?.configured ? 'is-ok' : 'is-warn'}`}
                />
                <div>
                  <strong>{llm?.configured ? 'Ready' : 'Not configured'}</strong>
                  <small>
                    {llm?.provider} · {llm?.model}
                  </small>
                </div>
              </div>
              <p className="hat-caption" style={{ marginTop: '0.35rem' }}>
                Fine-tuned model:{' '}
                {health.finetuned_available ? 'Available' : 'Not available'}
              </p>
            </div>
          </div>

          {missing.length > 0 ? (
            <div className="hat-warn" style={{ marginTop: '0.9rem' }}>
              Missing credentials / configuration: {missing.join(', ')}. Live answers
              ke liye inhe environment variables mein set karo.
            </div>
          ) : (
            <div className="hat-note" style={{ marginTop: '0.9rem' }}>
              All required credentials appear to be configured.
            </div>
          )}

          {health.seed_mode_allowed && (
            <div className="hat-note">
              Seed Demo Mode is allowed. Seed answers are always labelled and never
              presented as live model output.
            </div>
          )}
        </div>
      )}

      <div className="hat-panel">
        <h4>API</h4>
        <ul style={{ margin: '0.5rem 0 0 1.2rem', fontSize: '0.9rem' }}>
          <li>
            Endpoints manifest: <a href="/docs">/docs</a>
          </li>
          <li>
            Health endpoint: <a href="/api/v1/health">/api/v1/health</a>
          </li>
          <li>
            Requests use an anonymous session identifier for data scoping; this does
            not replace account sign-in.
          </li>
        </ul>
      </div>
    </div>
  );
}
