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
  subject?: string;
  refreshToken: number;
  onSubjectChange?: (next: string) => void;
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
  {
    label: string;
    stroke: string;
    fill: string;
    dot: string;
    text: string;
    meaning: string;
    howToReach: string;
  }
> = {
  mastered: {
    label: 'Mastered',
    stroke: '#036a6c',
    fill: '#edf5f4',
    dot: '#036a6c',
    text: '#024648',
    meaning: 'You understand this topic well and can apply it confidently.',
    howToReach: 'Reach ~75%+ confidence via helpful answers, Doubt Autopsy, or manual update.',
  },
  learning: {
    label: 'Learning',
    stroke: '#64928f',
    fill: '#f6faf9',
    dot: '#64928f',
    text: '#244544',
    meaning: 'You have started practicing this topic, but it is still in progress.',
    howToReach: 'Shown while you ask doubts or set confidence in the middle range.',
  },
  misunderstood: {
    label: 'Misunderstood',
    stroke: '#b85230',
    fill: '#fdf2ee',
    dot: '#b85230',
    text: '#742c15',
    meaning: 'A misconception or repeated mistake was spotted in this topic.',
    howToReach: 'Triggered by "Not helpful" feedback, logged mistakes, or Doubt Autopsy.',
  },
  prerequisite_missing: {
    label: 'Missing prerequisite',
    stroke: '#b88c4a',
    fill: '#fcf7ec',
    dot: '#b88c4a',
    text: '#73501c',
    meaning: 'An earlier foundation topic needs work before the next topic will click.',
    howToReach: 'Auto-flagged when you struggle with a later topic built on this foundation.',
  },
  unexplored: {
    label: 'Not started',
    stroke: 'rgba(19, 28, 30, 0.16)',
    fill: '#fbfaf6',
    dot: 'rgba(19, 28, 30, 0.25)',
    text: '#5c6d70',
    meaning: 'No study activity or self-rating has been recorded here yet.',
    howToReach: 'Click the node to rate yourself, or ask about it in AI Chat.',
  },
};

const TIER_LABELS: Array<{ x: number; label: string }> = [
  { x: 108, label: '01 · FOUNDATIONS' },
  { x: 336, label: '02 · CORE MECHANICS' },
  { x: 564, label: '03 · CORE MODELS' },
  { x: 792, label: '04 · APPLIED & DEEP' },
];

const NODE_W = 186;
const NODE_H = 54;

function trimLabel(label: string, maxLen = 20): string {
  return label.length > maxLen ? `${label.slice(0, maxLen - 2).trimEnd()}…` : label;
}

function normalizeSubjectFilter(subj?: string): string {
  if (!subj || subj === 'Other') return 'All';
  return subj;
}

function layoutConceptsForSubject(concepts: ConceptNode[]): ConceptNode[] {
  const tierX = [108, 336, 564, 792];
  const byTier = new Map<number, ConceptNode[]>();
  for (const c of concepts) {
    const t = Math.max(0, Math.min(3, c.tier));
    const list = byTier.get(t) ?? [];
    list.push(c);
    byTier.set(t, list);
  }

  const laidOut: ConceptNode[] = [];
  for (const c of concepts) {
    const t = Math.max(0, Math.min(3, c.tier));
    const siblings = byTier.get(t) ?? [c];
    const idx = siblings.findIndex((item) => item.id === c.id);
    const count = siblings.length;

    let y = 250;
    if (count === 2) {
      y = idx === 0 ? 175 : 335;
    } else if (count === 3) {
      y = [125, 255, 385][idx] ?? 255;
    } else if (count > 3) {
      const top = 95;
      const bottom = 420;
      y = top + ((bottom - top) * idx) / (count - 1);
    }

    laidOut.push({
      ...c,
      x: tierX[t],
      y,
    });
  }
  return laidOut;
}

function pickPreferredConceptId(nodes: ConceptNode[], fallbackId?: string): string {
  return (
    nodes.find((c) => c.status === 'misunderstood')?.id ||
    nodes.find((c) => c.status === 'prerequisite_missing')?.id ||
    nodes.find((c) => c.status === 'learning')?.id ||
    nodes.find((c) => c.status === 'mastered')?.id ||
    nodes[0]?.id ||
    fallbackId ||
    'gradient_descent'
  );
}

export function LearningDnaView({
  userId,
  subject,
  refreshToken,
  onSubjectChange,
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
  const [subjectFilter, setSubjectFilter] = useState<string>(() =>
    normalizeSubjectFilter(subject),
  );
  const [mistakeDraft, setMistakeDraft] = useState('');
  const [confidenceDraft, setConfidenceDraft] = useState<number>(0);

  // Sync Learning DNA view whenever the sidebar Subject changes
  useEffect(() => {
    if (subject === undefined) return;
    const mapped = normalizeSubjectFilter(subject);
    setSubjectFilter(mapped);
    setFilter('all');
  }, [subject]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .learningDna(userId)
      .then((data) => {
        if (!active) return;
        setDna(data);
        setError(null);
        const primary =
          data.insights[0]?.struggling_concept_id ||
          pickPreferredConceptId(data.concepts, 'gradient_descent');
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

  const isSubjectView = subjectFilter !== 'All';

  const visibleConcepts = useMemo(() => {
    const all = dna?.concepts ?? [];
    if (!isSubjectView) {
      return all
        .filter((c) => c.in_overview !== false)
        .map((c) => {
          const tierX = [108, 336, 564, 792];
          return { ...c, x: tierX[Math.max(0, Math.min(3, c.tier))] };
        });
    }
    const matching = all.filter((c) => c.subject === subjectFilter);
    return layoutConceptsForSubject(matching);
  }, [dna, isSubjectView, subjectFilter]);

  const visibleById = useMemo(() => {
    const map = new Map<string, ConceptNode>();
    for (const c of visibleConcepts) map.set(c.id, c);
    return map;
  }, [visibleConcepts]);

  const visibleEdges = useMemo(() => {
    return (dna?.edges ?? []).filter(
      (edge) => visibleById.has(edge.from) && visibleById.has(edge.to),
    );
  }, [dna, visibleById]);

  // Keep selected node valid for the active subject view
  useEffect(() => {
    if (visibleConcepts.length === 0) return;
    if (!visibleById.has(selectedId)) {
      const preferred =
        (!isSubjectView && dna?.insights[0]?.struggling_concept_id) ||
        pickPreferredConceptId(visibleConcepts);
      setSelectedId(
        visibleById.has(preferred) ? preferred : visibleConcepts[0].id,
      );
    }
  }, [visibleConcepts, visibleById, selectedId, isSubjectView, dna]);

  const selected =
    visibleById.get(selectedId) ??
    conceptById.get(selectedId) ??
    visibleConcepts[0] ??
    dna?.concepts[0] ??
    null;

  useEffect(() => {
    if (selected) {
      setConfidenceDraft(selected.confidence);
    }
  }, [selected?.id, selected?.confidence]);

  const activeSummary = useMemo(() => {
    const nodes = visibleConcepts;
    const mastered = nodes.filter((c) => c.status === 'mastered').length;
    const misunderstood = nodes.filter((c) => c.status === 'misunderstood').length;
    const missingPrereqs = nodes.filter((c) => c.status === 'prerequisite_missing').length;
    const tracked = nodes.filter((c) => c.status !== 'unexplored').length;
    const mistakesTotal = nodes.reduce(
      (sum, c) => sum + c.repeated_mistakes.reduce((s, m) => s + m.count, 0),
      0,
    );
    const activeConf = nodes.filter(
      (c) => c.confidence > 0 || c.status !== 'unexplored',
    );
    const averageConfidence =
      activeConf.length > 0
        ? Math.round(
            activeConf.reduce((sum, c) => sum + c.confidence, 0) / activeConf.length,
          )
        : null;

    return {
      concepts_total: nodes.length,
      concepts_tracked: tracked,
      concepts_mastered: mastered,
      concepts_misunderstood: misunderstood,
      missing_prerequisites: missingPrereqs,
      repeated_mistakes_total: mistakesTotal,
      average_confidence: averageConfidence,
    };
  }, [visibleConcepts]);

  const highlightedSet = useMemo(() => {
    if (!selected) return new Set<string>();
    return new Set<string>([
      selected.id,
      ...selected.prerequisites,
      ...selected.dependents,
    ]);
  }, [selected]);

  const matchesFilter = (node: ConceptNode): boolean => {
    if (filter === 'all') return true;
    if (filter === 'mistakes') return node.repeated_mistakes.length > 0;
    return node.status === filter;
  };

  function handleSelectSubjectFilter(next: string) {
    setSubjectFilter(next);
    setFilter('all');
    if (next !== 'All' && onSubjectChange) {
      onSubjectChange(next);
    }
  }

  function handleJumpToConcept(conceptId: string) {
    const target = conceptById.get(conceptId);
    if (!target) return;
    if (!visibleById.has(conceptId)) {
      setSubjectFilter(target.subject);
      setFilter('all');
      onSubjectChange?.(target.subject);
    }
    setSelectedId(conceptId);
  }

  async function handleLoadSample() {
    setBusy(true);
    setError(null);
    try {
      const updated = await api.loadSampleLearningDna(userId);
      setDna(updated);
      setFilter('all');
      if (isSubjectView) {
        const subjectNodes = updated.concepts.filter((c) => c.subject === subjectFilter);
        setSelectedId(pickPreferredConceptId(subjectNodes, 'gradient_descent'));
      } else {
        setSelectedId('gradient_descent');
      }
      onToast(
        isSubjectView
          ? `Loaded example profile — showing ${subjectFilter} roadmap.`
          : 'Loaded sample Learning DNA profile.',
      );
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
    for (const c of visibleConcepts) {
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
  }, [visibleConcepts]);

  const primaryInsight = useMemo(() => {
    const allInsights = dna?.insights ?? [];
    if (!isSubjectView) return allInsights[0] ?? null;
    return (
      allInsights.find(
        (ins) =>
          ins.subject === subjectFilter ||
          visibleById.has(ins.struggling_concept_id) ||
          visibleById.has(ins.missing_prerequisite_id),
      ) ?? null
    );
  }, [dna, isSubjectView, subjectFilter, visibleById]);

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
                <strong>{isSubjectView ? subjectFilter : 'All subjects overview'}</strong>
              </span>
              <span className="bb-meta-sep" aria-hidden="true">·</span>
              <span>
                <strong>{activeSummary.concepts_total}</strong> concepts shown
              </span>
              <span className="bb-meta-sep" aria-hidden="true">·</span>
              <span>
                <strong>{activeSummary.concepts_tracked}</strong> tracked
              </span>
              <span className="bb-meta-sep" aria-hidden="true">·</span>
              <span>
                <strong>{activeSummary.concepts_mastered}</strong> mastered
              </span>
              <span className="bb-meta-sep" aria-hidden="true">·</span>
              <span>
                <strong>{activeSummary.missing_prerequisites}</strong> missing prerequisites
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

      {/* Five-pillar metrics strip (scoped to the active subject view) */}
      <div className="bb-dna-metrics">
        <div className="hat-card hat-stat">
          <div className="hat-stat-label">
            Mastered {isSubjectView ? `· ${subjectFilter}` : ''}
          </div>
          <div className="hat-stat-value bb-text-teal">
            <AnimatedNumber value={dna ? activeSummary.concepts_mastered : undefined} fallback="0" />
          </div>
        </div>
        <div className="hat-card hat-stat">
          <div className="hat-stat-label">Misunderstood</div>
          <div className="hat-stat-value bb-text-rust">
            <AnimatedNumber
              value={dna ? activeSummary.concepts_misunderstood : undefined}
              fallback="0"
            />
          </div>
        </div>
        <div className="hat-card hat-stat">
          <div className="hat-stat-label">Repeated mistakes</div>
          <div className="hat-stat-value">
            <AnimatedNumber
              value={dna ? activeSummary.repeated_mistakes_total : undefined}
              fallback="0"
            />
          </div>
        </div>
        <div className="hat-card hat-stat">
          <div className="hat-stat-label">Confidence level</div>
          <div className="hat-stat-value">
            <AnimatedNumber
              value={dna ? activeSummary.average_confidence : undefined}
              suffix="%"
              fallback="—"
            />
          </div>
        </div>
        <div className="hat-card hat-stat">
          <div className="hat-stat-label">Missing prerequisites</div>
          <div className="hat-stat-value bb-text-brass">
            <AnimatedNumber
              value={dna ? activeSummary.missing_prerequisites : undefined}
              fallback="0"
            />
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
                      handleJumpToConcept(primaryInsight.mastered_concept_id)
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
                onClick={() => handleJumpToConcept(primaryInsight.struggling_concept_id)}
              >
                <AlertTriangle size={13} /> {primaryInsight.struggling_concept_label}
              </button>
              <span className="bb-chain-arrow">needs</span>
              <button
                type="button"
                className="bb-chain-chip is-missing"
                onClick={() => handleJumpToConcept(primaryInsight.missing_prerequisite_id)}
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
              <div className="hat-card-kicker">
                {isSubjectView
                  ? `No prerequisite gaps flagged in ${subjectFilter}`
                  : 'No prerequisite gaps yet'}
              </div>
              <h3>
                {isSubjectView
                  ? `Build your ${subjectFilter} roadmap step by step`
                  : 'Start building your personal knowledge map'}
              </h3>
              <p className="hat-caption" style={{ marginTop: '0.35rem', maxWidth: '58ch' }}>
                {isSubjectView
                  ? `Click any ${subjectFilter} concept below to rate your confidence or log a mistake, or ask a question in AI Chat while ${subjectFilter} is selected.`
                  : 'Ask questions in AI Chat, mark helpful or confusing answers, or click any concept node below to record confidence and repeated mistakes. Want to preview how the graph connects concepts first? Load the labelled example profile above.'}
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
              onChange={(e) => handleSelectSubjectFilter(e.target.value)}
            >
              <option value="All">All subjects overview</option>
              {(dna?.subjects ?? []).map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>

          <div className="bb-view-banner">
            <span>
              {isSubjectView ? (
                <>
                  Showing <strong>{subjectFilter} roadmap</strong> · {visibleConcepts.length}{' '}
                  concepts from foundations to applied skills
                </>
              ) : (
                <>
                  Showing <strong>All subjects overview</strong> · {visibleConcepts.length} core
                  cross-subject concepts (pick a subject to open its dedicated roadmap)
                </>
              )}
            </span>
            {isSubjectView && (
              <button
                type="button"
                className="bb-view-reset-btn"
                onClick={() => handleSelectSubjectFilter('All')}
              >
                Show all subjects
              </button>
            )}
          </div>

          <div className="bb-graph-canvas-wrap">
            {loading && !dna ? (
              <div className="bb-graph-loading">Mapping concept graph…</div>
            ) : (
              <svg
                className="bb-graph-svg"
                viewBox="0 0 904 490"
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
                {visibleEdges.map((edge) => {
                  const src = visibleById.get(edge.from);
                  const dst = visibleById.get(edge.to);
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
                    !isSubjectView;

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
                {visibleConcepts.map((node) => {
                  const meta = STATUS_META[node.status];
                  const isSelected = selected?.id === node.id;
                  const inFilter = matchesFilter(node);
                  const isConnected = highlightedSet.has(node.id);
                  const dimmed =
                    !inFilter ||
                    (filter === 'all' && !isSubjectView && selected && !isConnected);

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
                        {trimLabel(
                          node.label,
                          node.status === 'prerequisite_missing' ? 17 : 20,
                        )}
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
                  onKeyUp={() => handleUpdateConcept({ confidence: confidenceDraft })}
                  onBlur={() => {
                    if (confidenceDraft !== selected.confidence) {
                      handleUpdateConcept({ confidence: confidenceDraft });
                    }
                  }}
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
                          onClick={() => handleJumpToConcept(preId)}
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

      {/* Full-width plain-English guide to the 5 Learning DNA labels */}
      <section className="bb-status-guide-panel" aria-label="Explanation of Learning DNA labels">
        <div className="bb-status-guide-title">What these labels mean</div>
        <div className="bb-status-guide-grid">
          {(
            [
              'mastered',
              'learning',
              'misunderstood',
              'prerequisite_missing',
              'unexplored',
            ] as ConceptStatus[]
          ).map((st) => {
            const meta = STATUS_META[st];
            return (
              <div
                key={st}
                className="bb-guide-card"
                style={{ borderColor: meta.stroke, background: meta.fill }}
              >
                <div className="bb-guide-head" style={{ color: meta.text }}>
                  <span
                    className="bb-legend-dot"
                    style={{
                      background: st === 'prerequisite_missing' ? 'transparent' : meta.dot,
                      border:
                        st === 'prerequisite_missing'
                          ? `1.5px dashed ${meta.dot}`
                          : 'none',
                    }}
                  />
                  <strong>{meta.label}</strong>
                </div>
                <p>{meta.meaning}</p>
                <small>{meta.howToReach}</small>
              </div>
            );
          })}
        </div>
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
