import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  GitBranch,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react';
import { api } from '../api.ts';
import { AnimatedNumber } from '../components/AnimatedNumber.tsx';
import type { ConceptNode, ConceptStatus, LearningDnaResponse } from '../types.ts';

interface LearningDnaViewProps {
  userId: string;
  refreshToken: number;
  onAskPrompt: (prompt: string, subject: string) => void;
  onOpenAutopsy?: () => void;
  onToast: (message: string) => void;
}

type StatusFilter =
  | 'all'
  | 'mastered'
  | 'misunderstood'
  | 'prerequisite_missing'
  | 'mistakes';

const STATUS_META: Record<
  ConceptStatus,
  { label: string; stroke: string; fill: string; dot: string; text: string }
> = {
  mastered: {
    label: 'Mastered',
    stroke: '#036a6c',
    fill: '#edf5f4',
    dot: '#036a6c',
    text: '#024648',
  },
  learning: {
    label: 'Learning',
    stroke: '#64928f',
    fill: '#f6faf9',
    dot: '#64928f',
    text: '#244544',
  },
  misunderstood: {
    label: 'Misunderstood',
    stroke: '#b85230',
    fill: '#fdf2ee',
    dot: '#b85230',
    text: '#742c15',
  },
  prerequisite_missing: {
    label: 'Missing prerequisite',
    stroke: '#b88c4a',
    fill: '#fcf7ec',
    dot: '#b88c4a',
    text: '#73501c',
  },
  unexplored: {
    label: 'Not started',
    stroke: 'rgba(19, 28, 30, 0.16)',
    fill: '#fbfaf6',
    dot: 'rgba(19, 28, 30, 0.25)',
    text: '#5c6d70',
  },
};

const TIER_LABELS: Array<{ x: number; label: string }> = [
  { x: 110, label: '01 · FOUNDATIONS' },
  { x: 330, label: '02 · CORE MECHANICS' },
  { x: 565, label: '03 · CORE MODELS' },
  { x: 805, label: '04 · APPLIED & DEEP' },
];

const NODE_W = 174;
const NODE_H = 54;

function trimLabel(label: string): string {
  return label.length > 22 ? `${label.slice(0, 20)}…` : label;
}

export function LearningDnaView({
  userId,
  refreshToken,
  onAskPrompt,
  onOpenAutopsy,
  onToast,
}: LearningDnaViewProps) {
  const [dna, setDna] = useState<LearningDnaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>('gradient_descent');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [mistakeDraft, setMistakeDraft] = useState('');
  const [confidenceDraft, setConfidenceDraft] = useState<number>(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .learningDna(userId)
      .then((data) => {
        if (!active) return;
        setDna(data);
        setError(null);
        // Auto-select the top struggling or gap concept if present
        const primary =
          data.insights[0]?.struggling_concept_id ||
          data.concepts.find((c) => c.status === 'misunderstood')?.id ||
          data.concepts.find((c) => c.status === 'mastered')?.id ||
          'gradient_descent';
        setSelectedId((curr) =>
          data.concepts.some((c) => c.id === curr) ? curr : primary,
        );
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unavailable');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, refreshToken]);

  const conceptById = useMemo(() => {
    const map = new Map<string, ConceptNode>();
    for (const c of dna?.concepts ?? []) map.set(c.id, c);
    return map;
  }, [dna]);

  const selected = conceptById.get(selectedId) ?? dna?.concepts[0] ?? null;

  useEffect(() => {
    if (selected) {
      setConfidenceDraft(selected.confidence);
    }
  }, [selected?.id, selected?.confidence]);

  const highlightedSet = useMemo(() => {
    if (!selected) return new Set<string>();
    return new Set<string>([
      selected.id,
      ...selected.prerequisites,
      ...selected.dependents,
    ]);
  }, [selected]);

  const matchesFilter = (node: ConceptNode): boolean => {
    if (subjectFilter !== 'All' && node.subject !== subjectFilter) return false;
    if (filter === 'all') return true;
    if (filter === 'mistakes') return node.repeated_mistakes.length > 0;
    return node.status === filter;
  };

  async function handleLoadSample() {
    setBusy(true);
    setError(null);
    try {
      const updated = await api.loadSampleLearningDna(userId);
      setDna(updated);
      setSelectedId('gradient_descent');
      setFilter('all');
      setSubjectFilter('All');
      onToast('Loaded sample Learning DNA profile.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sample.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    setBusy(true);
    setError(null);
    try {
      const updated = await api.resetLearningDna(userId);
      setDna(updated);
      onToast('Reset manual overrides — showing live chat signals only.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateConcept(
    payload: {
      status?: 'mastered' | 'learning' | 'misunderstood' | 'unexplored';
      confidence?: number;
      mistake?: string;
    },
    successMsg?: string,
  ) {
    if (!selected || busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.updateConcept(userId, {
        concept_id: selected.id,
        ...payload,
      });
      setDna(updated);
      if (successMsg) onToast(successMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update concept.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddMistake(e: FormEvent) {
    e.preventDefault();
    const note = mistakeDraft.trim();
    if (!note || !selected) return;
    setMistakeDraft('');
    await handleUpdateConcept({ mistake: note }, 'Repeated mistake logged to Learning DNA.');
  }

  const repeatedMistakeRows = useMemo(() => {
    const rows: Array<{
      conceptId: string;
      conceptLabel: string;
      subject: string;
      note: string;
      count: number;
      status: ConceptStatus;
    }> = [];
    for (const c of dna?.concepts ?? []) {
      for (const m of c.repeated_mistakes) {
        rows.push({
          conceptId: c.id,
          conceptLabel: c.label,
          subject: c.subject,
          note: m.note,
          count: m.count,
          status: c.status,
        });
      }
    }
    rows.sort((a, b) => b.count - a.count);
    return rows;
  }, [dna]);

  const primaryInsight = dna?.insights[0] ?? null;

  return (
    <div className="bb-stagger">
      <section className="hat-hero bb-dna-hero">
        <div>
          <div className="hat-eyebrow">01 · Personal Knowledge Graph</div>
          <h1>Learning DNA</h1>
          <p>
            Every concept you understand, misunderstand, or miss as a prerequisite—mapped
            into one living knowledge graph so BolBodh knows exactly what to strengthen next.
          </p>
          {dna && (
            <div className="bb-meta-line" style={{ marginTop: '0.8rem' }}>
              <span>
                <strong>{dna.summary.concepts_tracked}</strong> tracked
              </span>
              <span className="bb-meta-sep" aria-hidden="true">·</span>
              <span>
                <strong>{dna.summary.concepts_mastered}</strong> mastered
              </span>
              <span className="bb-meta-sep" aria-hidden="true">·</span>
              <span>
                <strong>{dna.summary.missing_prerequisites}</strong> missing prerequisites
              </span>
              {dna.is_sample && (
                <>
                  <span className="bb-meta-sep" aria-hidden="true">·</span>
                  <span className="hat-badge seed">Sample Profile</span>
                </>
              )}
            </div>
          )}
        </div>

        <div className="bb-dna-hero-actions">
          <button
            type="button"
            className="hat-btn is-primary"
            disabled={busy}
            onClick={handleLoadSample}
          >
            <Sparkles size={15} /> {dna?.is_sample ? 'Reload example' : 'Load example profile'}
          </button>
          <button
            type="button"
            className="hat-btn"
            disabled={busy || (!dna?.has_activity && !dna?.is_sample)}
            onClick={handleReset}
          >
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </section>

      {error && <div className="hat-warn">{error}</div>}

      {dna?.is_sample && (
        <div className="hat-note bb-dna-sample-note">
          <Compass size={16} />
          <span>
            Showing the labelled <strong>example profile</strong>: Linear Regression is mastered
            while Gradient Descent has repeated mistakes, automatically flagging{' '}
            <strong>Derivatives &amp; Chain Rule</strong> as the missing prerequisite. Chat in{' '}
            <em>AI Chat</em> or edit any concept below to customize your own Learning DNA.
          </span>
        </div>
      )}

      {/* Five-pillar metrics strip */}
      <div className="bb-dna-metrics">
        <div className="hat-card hat-stat">
          <div className="hat-stat-label">Concepts mastered</div>
          <div className="hat-stat-value bb-text-teal">
            <AnimatedNumber value={dna?.summary.concepts_mastered} fallback="0" />
          </div>
        </div>
        <div className="hat-card hat-stat">
          <div className="hat-stat-label">Misunderstood</div>
          <div className="hat-stat-value bb-text-rust">
            <AnimatedNumber value={dna?.summary.concepts_misunderstood} fallback="0" />
          </div>
        </div>
        <div className="hat-card hat-stat">
          <div className="hat-stat-label">Repeated mistakes</div>
          <div className="hat-stat-value">
            <AnimatedNumber value={dna?.summary.repeated_mistakes_total} fallback="0" />
          </div>
        </div>
        <div className="hat-card hat-stat">
          <div className="hat-stat-label">Confidence level</div>
          <div className="hat-stat-value">
            <AnimatedNumber
              value={dna?.summary.average_confidence}
              suffix="%"
              fallback="—"
            />
          </div>
        </div>
        <div className="hat-card hat-stat">
          <div className="hat-stat-label">Missing prerequisites</div>
          <div className="hat-stat-value bb-text-brass">
            <AnimatedNumber value={dna?.summary.missing_prerequisites} fallback="0" />
          </div>
        </div>
      </div>

      {/* Primary bridge insight banner */}
      {primaryInsight ? (
        <section className="bb-bridge-banner">
          <div className="bb-bridge-copy">
            <div className="hat-card-kicker" style={{ color: '#e9c98d' }}>
              Prerequisite bridge detected
            </div>
            <h2>{primaryInsight.headline}</h2>
            <p>{primaryInsight.detail}</p>
            <div className="bb-bridge-chain" aria-label="Detected concept connection">
              {primaryInsight.mastered_concept_label && (
                <>
                  <button
                    type="button"
                    className="bb-chain-chip is-mastered"
                    onClick={() =>
                      primaryInsight.mastered_concept_id &&
                      setSelectedId(primaryInsight.mastered_concept_id)
                    }
                  >
                    <CheckCircle2 size={13} /> {primaryInsight.mastered_concept_label}
                  </button>
                  <span className="bb-chain-arrow">→</span>
                </>
              )}
              <button
                type="button"
                className="bb-chain-chip is-struggling"
                onClick={() => setSelectedId(primaryInsight.struggling_concept_id)}
              >
                <AlertTriangle size={13} /> {primaryInsight.struggling_concept_label}
              </button>
              <span className="bb-chain-arrow">needs</span>
              <button
                type="button"
                className="bb-chain-chip is-missing"
                onClick={() => setSelectedId(primaryInsight.missing_prerequisite_id)}
              >
                <Target size={13} /> {primaryInsight.missing_prerequisite_label}
              </button>
            </div>
          </div>

          <button
            type="button"
            className="hat-btn bb-bridge-cta"
            onClick={() =>
              onAskPrompt(primaryInsight.suggested_prompt, primaryInsight.subject)
            }
          >
            Bridge this gap in AI Chat <ArrowRight size={16} />
          </button>
        </section>
      ) : (
        !loading && (
          <section className="hat-panel bb-dna-empty">
            <div>
              <div className="hat-card-kicker">No prerequisite gaps yet</div>
              <h3>Start building your personal knowledge map</h3>
              <p className="hat-caption" style={{ marginTop: '0.35rem', maxWidth: '58ch' }}>
                Ask questions in AI Chat, mark helpful or confusing answers, or click any concept
                node below to record confidence and repeated mistakes. Want to preview how the
                graph connects concepts first? Load the labelled example profile above.
              </p>
            </div>
          </section>
        )
      )}

      {/* Main Knowledge Graph + Concept Inspector Split */}
      <section className="bb-dna-workspace">
        <div className="hat-panel bb-graph-card">
          <div className="bb-graph-toolbar">
            <div className="bb-underline-tabs" role="tablist" aria-label="Filter concepts">
              {(
                [
                  ['all', 'All'],
                  ['mastered', 'Mastered'],
                  ['misunderstood', 'Misunderstood'],
                  ['prerequisite_missing', 'Missing prereqs'],
                  ['mistakes', 'Repeated mistakes'],
                ] as Array<[StatusFilter, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={filter === id}
                  className={`bb-tab-btn ${filter === id ? 'is-active' : ''}`}
                  onClick={() => setFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              className="hat-select bb-subject-filter"
              aria-label="Filter by subject"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
            >
              <option value="All">All subjects</option>
              {(dna?.subjects ?? []).map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>

          <div className="bb-graph-canvas-wrap">
            {loading && !dna ? (
              <div className="bb-graph-loading">Mapping concept graph…</div>
            ) : (
              <svg
                className="bb-graph-svg"
                viewBox="0 0 920 490"
                role="img"
                aria-label="Interactive BolBodh Learning DNA knowledge graph"
              >
                <defs>
                  <marker
                    id="bb-arrow-default"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(3, 106, 108, 0.28)" />
                  </marker>
                  <marker
                    id="bb-arrow-gap"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#b88c4a" />
                  </marker>
                  <marker
                    id="bb-arrow-active"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#036a6c" />
                  </marker>
                </defs>

                {/* Subtle tier guides */}
                {TIER_LABELS.map((col) => (
                  <g key={col.label}>
                    <line
                      x1={col.x}
                      y1={42}
                      x2={col.x}
                      y2={474}
                      stroke="rgba(19, 28, 30, 0.045)"
                      strokeDasharray="3 5"
                    />
                    <text
                      x={col.x}
                      y={24}
                      textAnchor="middle"
                      className="bb-graph-tier-label"
                    >
                      {col.label}
                    </text>
                  </g>
                ))}

                {/* Directed prerequisite edges */}
                {(dna?.edges ?? []).map((edge) => {
                  const src = conceptById.get(edge.from);
                  const dst = conceptById.get(edge.to);
                  if (!src || !dst) return null;

                  const x1 = src.x + NODE_W / 2;
                  const y1 = src.y;
                  const x2 = dst.x - NODE_W / 2;
                  const y2 = dst.y;
                  const dx = Math.max(40, (x2 - x1) * 0.5);
                  const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

                  const isConnectedToSelected =
                    selected && (edge.from === selected.id || edge.to === selected.id);
                  const dimmed =
                    selected &&
                    !isConnectedToSelected &&
                    !edge.is_gap_path &&
                    filter === 'all' &&
                    subjectFilter === 'All';

                  return (
                    <path
                      key={`${edge.from}->${edge.to}`}
                      d={d}
                      fill="none"
                      stroke={
                        edge.is_gap_path
                          ? '#b88c4a'
                          : isConnectedToSelected
                            ? '#036a6c'
                            : 'rgba(3, 106, 108, 0.2)'
                      }
                      strokeWidth={edge.is_gap_path ? 2.4 : isConnectedToSelected ? 2 : 1.3}
                      strokeDasharray={edge.is_gap_path ? '6 5' : undefined}
                      markerEnd={
                        edge.is_gap_path
                          ? 'url(#bb-arrow-gap)'
                          : isConnectedToSelected
                            ? 'url(#bb-arrow-active)'
                            : 'url(#bb-arrow-default)'
                      }
                      className={edge.is_gap_path ? 'bb-edge-gap' : undefined}
                      style={{
                        opacity: dimmed ? 0.16 : 1,
                        transition: 'opacity 0.25s ease, stroke 0.25s ease',
                      }}
                    />
                  );
                })}

                {/* Concept nodes */}
                {(dna?.concepts ?? []).map((node) => {
                  const meta = STATUS_META[node.status];
                  const isSelected = selected?.id === node.id;
                  const inFilter = matchesFilter(node);
                  const isConnected = highlightedSet.has(node.id);
                  const dimmed =
                    !inFilter ||
                    (filter === 'all' &&
                      subjectFilter === 'All' &&
                      selected &&
                      !isConnected);

                  const left = node.x - NODE_W / 2;
                  const top = node.y - NODE_H / 2;
                  const barWidth = Math.max(0, Math.min(1, node.confidence / 100)) * (NODE_W - 26);

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${left}, ${top})`}
                      className={`bb-graph-node ${isSelected ? 'is-selected' : ''} ${
                        node.status === 'prerequisite_missing' ? 'is-missing-pulse' : ''
                      }`}
                      style={{ opacity: dimmed ? 0.26 : 1 }}
                      onClick={() => setSelectedId(node.id)}
                      role="button"
                      tabIndex={0}
                      aria-label={`${node.label}, ${meta.label}, ${node.confidence}% confidence`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(node.id);
                        }
                      }}
                    >
                      {isSelected && (
                        <rect
                          x={-4}
                          y={-4}
                          width={NODE_W + 8}
                          height={NODE_H + 8}
                          rx={17}
                          fill="none"
                          stroke={meta.stroke}
                          strokeOpacity={0.28}
                          strokeWidth={2}
                        />
                      )}
                      <rect
                        width={NODE_W}
                        height={NODE_H}
                        rx={14}
                        fill={meta.fill}
                        stroke={meta.stroke}
                        strokeWidth={isSelected ? 2.1 : 1.35}
                        strokeDasharray={
                          node.status === 'prerequisite_missing' ? '5 3' : undefined
                        }
                      />
                      <circle cx={15} cy={20} r={4.2} fill={meta.dot} />
                      <text x={25} y={24} className="bb-node-title" fill={meta.text}>
                        {trimLabel(node.label)}
                      </text>
                      {/* Confidence bar */}
                      <rect
                        x={13}
                        y={36}
                        width={NODE_W - 26}
                        height={4.5}
                        rx={2.5}
                        fill="rgba(19, 28, 30, 0.08)"
                      />
                      {barWidth > 0 && (
                        <rect
                          x={13}
                          y={36}
                          width={barWidth}
                          height={4.5}
                          rx={2.5}
                          fill={meta.dot}
                        />
                      )}
                      <text x={NODE_W - 13} y={24} textAnchor="end" className="bb-node-pct">
                        {node.status === 'prerequisite_missing'
                          ? 'GAP'
                          : node.confidence > 0
                            ? `${node.confidence}%`
                            : '—'}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>

          <div className="bb-graph-legend">
            {(
              [
                'mastered',
                'learning',
                'misunderstood',
                'prerequisite_missing',
                'unexplored',
              ] as ConceptStatus[]
            ).map((st) => (
              <span key={st} className="bb-legend-item">
                <span
                  className="bb-legend-dot"
                  style={{
                    background:
                      st === 'prerequisite_missing' ? 'transparent' : STATUS_META[st].dot,
                    border:
                      st === 'prerequisite_missing'
                        ? `1.5px dashed ${STATUS_META[st].dot}`
                        : 'none',
                  }}
                />
                {STATUS_META[st].label}
              </span>
            ))}
          </div>
        </div>

        {/* Concept Inspector Panel */}
        <aside className="hat-panel bb-inspector" aria-label="Selected concept details">
          {selected ? (
            <>
              <div className="bb-inspector-head">
                <div>
                  <div className="hat-card-kicker">{selected.subject}</div>
                  <h3>{selected.label}</h3>
                </div>
                <span
                  className="bb-status-tag"
                  style={{
                    color: STATUS_META[selected.status].text,
                    background: STATUS_META[selected.status].fill,
                    borderColor: STATUS_META[selected.status].stroke,
                  }}
                >
                  {STATUS_META[selected.status].label}
                </span>
              </div>

              <p className="hat-caption" style={{ fontSize: '0.88rem', lineHeight: 1.55 }}>
                {selected.summary}
              </p>

              {/* Confidence slider */}
              <div className="bb-inspector-block">
                <div className="hat-row-between" style={{ gap: '0.5rem' }}>
                  <label className="hat-field-label" htmlFor="dna-confidence-range" style={{ margin: 0 }}>
                    Confidence level
                  </label>
                  <strong className="bb-tabular" style={{ color: 'var(--teal-950)', fontSize: '0.9rem' }}>
                    {confidenceDraft}%
                  </strong>
                </div>
                <input
                  id="dna-confidence-range"
                  type="range"
                  min={0}
                  max={100}
                  step={2}
                  value={confidenceDraft}
                  className="bb-range"
                  onChange={(e) => setConfidenceDraft(Number(e.target.value))}
                  onMouseUp={() => handleUpdateConcept({ confidence: confidenceDraft })}
                  onTouchEnd={() => handleUpdateConcept({ confidence: confidenceDraft })}
                />
                <div className="bb-status-actions">
                  {(
                    [
                      ['mastered', 'Mastered'],
                      ['learning', 'Learning'],
                      ['misunderstood', 'Struggling'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`bb-mini-btn ${selected.status === val ? 'is-active' : ''}`}
                      disabled={busy}
                      onClick={() =>
                        handleUpdateConcept({ status: val }, `${selected.label} marked ${lbl.toLowerCase()}.`)
                      }
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Signals strip */}
              <div className="bb-signal-strip">
                <div>
                  <strong>{selected.attempts}</strong>
                  <span>Chat doubts</span>
                </div>
                <div>
                  <strong>{selected.thumbs_up}</strong>
                  <span>Helpful</span>
                </div>
                <div>
                  <strong>{selected.thumbs_down}</strong>
                  <span>Confused</span>
                </div>
                <div>
                  <strong>{selected.saved_count}</strong>
                  <span>Saved</span>
                </div>
              </div>

              {/* Prerequisite links */}
              <div className="bb-inspector-block">
                <div className="hat-field-label" style={{ marginTop: 0 }}>
                  <GitBranch size={12} style={{ verticalAlign: '-1px', marginRight: '0.3rem' }} />
                  Prerequisites ({selected.prerequisites.length})
                </div>
                {selected.prerequisites.length === 0 ? (
                  <p className="hat-caption" style={{ fontSize: '0.8rem' }}>
                    Foundation concept — no prior prerequisites.
                  </p>
                ) : (
                  <div className="bb-link-list">
                    {selected.prerequisites.map((preId) => {
                      const pre = conceptById.get(preId);
                      if (!pre) return null;
                      const isMissing = selected.missing_prerequisites.includes(preId);
                      return (
                        <button
                          key={preId}
                          type="button"
                          className={`bb-link-chip ${isMissing ? 'is-missing' : ''}`}
                          onClick={() => setSelectedId(preId)}
                        >
                          <span>{pre.label}</span>
                          <small>{isMissing ? 'Missing' : `${pre.confidence}%`}</small>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Repeated mistakes */}
              <div className="bb-inspector-block">
                <div className="hat-field-label" style={{ marginTop: 0 }}>
                  Repeated mistakes ({selected.repeated_mistakes.reduce((s, m) => s + m.count, 0)})
                </div>
                {selected.repeated_mistakes.length === 0 ? (
                  <p className="hat-caption" style={{ fontSize: '0.8rem' }}>
                    No repeated mistakes recorded yet.
                  </p>
                ) : (
                  <ul className="bb-mistake-list">
                    {selected.repeated_mistakes.map((m, idx) => (
                      <li key={idx}>
                        <span>{m.note}</span>
                        <strong className="bb-tabular">{m.count}×</strong>
                      </li>
                    ))}
                  </ul>
                )}

                <form className="bb-mistake-form" onSubmit={handleAddMistake}>
                  <input
                    type="text"
                    className="hat-input"
                    value={mistakeDraft}
                    onChange={(e) => setMistakeDraft(e.target.value)}
                    placeholder="Log a mistake you repeat…"
                    maxLength={220}
                  />
                  <button
                    type="submit"
                    className="hat-btn"
                    disabled={busy || !mistakeDraft.trim()}
                    aria-label="Add repeated mistake"
                  >
                    <Plus size={15} />
                  </button>
                </form>
              </div>

              <div style={{ display: 'grid', gap: '0.45rem' }}>
                <button
                  type="button"
                  className="hat-btn is-primary is-full"
                  onClick={() =>
                    onAskPrompt(
                      selected.status === 'prerequisite_missing'
                        ? `Mujhe ${selected.label} samajhna hai kyunki ye mera missing prerequisite hai. Simple Hinglish example ke saath shuru se samjhao.`
                        : `${selected.label} ko simple Hinglish mein samjhao aur iski common mistake bhi batao.`,
                      selected.subject,
                    )
                  }
                >
                  Study in AI Chat <ArrowRight size={15} />
                </button>
                {onOpenAutopsy && (
                  <button
                    type="button"
                    className="hat-btn is-full"
                    onClick={onOpenAutopsy}
                  >
                    Run Doubt Autopsy
                  </button>
                )}
              </div>
            </>
          ) : null}
        </aside>
      </section>

      {/* Repeated mistakes & missing prerequisites log */}
      {repeatedMistakeRows.length > 0 && (
        <section>
          <h2 className="bb-section-heading">Repeated mistakes log</h2>
          <div className="hat-table-wrap">
            <table className="hat-table">
              <thead>
                <tr>
                  <th>Concept</th>
                  <th>Subject</th>
                  <th>Mistake pattern</th>
                  <th>Count</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {repeatedMistakeRows.map((row, idx) => (
                  <tr key={`${row.conceptId}_${idx}`}>
                    <td>
                      <strong>{row.conceptLabel}</strong>
                    </td>
                    <td>{row.subject}</td>
                    <td>{row.note}</td>
                    <td className="bb-tabular">
                      <strong>{row.count}×</strong>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="hat-btn"
                        style={{ minHeight: '2rem', padding: '0.3rem 0.65rem', fontSize: '0.78rem' }}
                        onClick={() => setSelectedId(row.conceptId)}
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
