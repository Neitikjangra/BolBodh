import { SUBJECT_KEYWORDS } from '../constants.ts';

export interface SubjectCandidate {
  subject: string;
  score: number;
  confidence: number; // normalized share 0..1
  matchedTerms: string[];
}

export interface SubjectClassificationResult {
  subject: string;
  confidence: number; // 0..1
  candidates: SubjectCandidate[];
  isMultiSubject: boolean;
  secondarySubjects: string[];
  needsClarification: boolean;
  clarificationQuestion: string | null;
}

interface WeightedTaxonomyEntry {
  term: string;
  weight: number;
}

// Hierarchical weighted taxonomy replacing flat substring matching.
// Short acronyms use strict word-boundary checks so "ai" never matches "train" or "explain".
const TOPIC_TAXONOMY: Record<string, WeightedTaxonomyEntry[]> = {
  'Machine Learning': [
    { term: 'gradient descent', weight: 3.4 },
    { term: 'linear regression', weight: 3.4 },
    { term: 'logistic regression', weight: 3.4 },
    { term: 'decision tree', weight: 3.2 },
    { term: 'random forest', weight: 3.2 },
    { term: 'support vector', weight: 3.2 },
    { term: 'bias variance', weight: 3.4 },
    { term: 'cross validation', weight: 3.2 },
    { term: 'feature engineering', weight: 3.0 },
    { term: 'feature scaling', weight: 2.8 },
    { term: 'machine learning', weight: 3.2 },
    { term: 'regularization', weight: 2.9 },
    { term: 'overfitting', weight: 3.0 },
    { term: 'underfitting', weight: 3.0 },
    { term: 'hyperparameter', weight: 2.8 },
    { term: 'learning rate', weight: 2.6 },
    { term: 'cost function', weight: 2.8 },
    { term: 'xgboost', weight: 3.0 },
    { term: 'lightgbm', weight: 3.0 },
    { term: 'boosting', weight: 2.6 },
    { term: 'bagging', weight: 2.6 },
    { term: 'ensemble', weight: 2.5 },
    { term: 'clustering', weight: 2.5 },
    { term: 'k-means', weight: 3.0 },
    { term: 'kmeans', weight: 3.0 },
    { term: 'knn', weight: 2.9 },
    { term: 'svm', weight: 2.9 },
    { term: 'pca', weight: 2.6 },
    { term: 'lasso', weight: 2.6 },
    { term: 'ridge', weight: 2.6 },
    { term: 'regression', weight: 2.0 },
    { term: 'classification', weight: 2.0 },
    { term: 'classifier', weight: 2.0 },
    { term: 'supervised', weight: 2.1 },
    { term: 'unsupervised', weight: 2.1 },
    { term: 'sigmoid', weight: 2.2 },
    { term: 'confusion matrix', weight: 2.6 },
    { term: 'roc', weight: 2.4 },
    { term: 'auc', weight: 2.4 },
    { term: 'f1 score', weight: 2.8 },
    { term: 'precision', weight: 1.8 },
    { term: 'recall', weight: 1.8 },
    { term: 'ml', weight: 1.6 },
  ],
  'Deep Learning': [
    { term: 'neural network', weight: 3.5 },
    { term: 'deep learning', weight: 3.4 },
    { term: 'backpropagation', weight: 3.5 },
    { term: 'vanishing gradient', weight: 3.4 },
    { term: 'exploding gradient', weight: 3.4 },
    { term: 'batch normalization', weight: 3.2 },
    { term: 'transfer learning', weight: 3.1 },
    { term: 'fine tuning', weight: 3.0 },
    { term: 'fine-tuning', weight: 3.0 },
    { term: 'transformer', weight: 3.2 },
    { term: 'self attention', weight: 3.4 },
    { term: 'attention mechanism', weight: 3.4 },
    { term: 'convolution', weight: 3.2 },
    { term: 'autoencoder', weight: 3.2 },
    { term: 'dropout', weight: 2.8 },
    { term: 'softmax', weight: 2.8 },
    { term: 'relu', weight: 2.8 },
    { term: 'lstm', weight: 3.2 },
    { term: 'gru', weight: 3.0 },
    { term: 'cnn', weight: 3.2 },
    { term: 'rnn', weight: 3.2 },
    { term: 'gan', weight: 3.0 },
    { term: 'pytorch', weight: 3.0 },
    { term: 'tensorflow', weight: 3.0 },
    { term: 'keras', weight: 3.0 },
    { term: 'backprop', weight: 3.2 },
    { term: 'hidden layer', weight: 2.8 },
    { term: 'activation function', weight: 3.0 },
    { term: 'epoch', weight: 2.2 },
    { term: 'epochs', weight: 2.2 },
    { term: 'embedding', weight: 2.4 },
    { term: 'adam', weight: 2.1 },
    { term: 'sgd', weight: 2.0 },
    { term: 'lora', weight: 2.9 },
    { term: 'bert', weight: 3.0 },
    { term: 'gpt', weight: 2.3 },
  ],
  Statistics: [
    { term: 'hypothesis testing', weight: 3.5 },
    { term: 'null hypothesis', weight: 3.4 },
    { term: 'confidence interval', weight: 3.4 },
    { term: 'central limit theorem', weight: 3.5 },
    { term: 'bayes theorem', weight: 3.5 },
    { term: 'standard deviation', weight: 3.1 },
    { term: 'normal distribution', weight: 3.2 },
    { term: 'chi square', weight: 3.2 },
    { term: 'chi-square', weight: 3.2 },
    { term: 'partial derivative', weight: 3.2 },
    { term: 'chain rule', weight: 3.2 },
    { term: 'a/b test', weight: 3.1 },
    { term: 'a/b testing', weight: 3.1 },
    { term: 'p-value', weight: 3.4 },
    { term: 'p value', weight: 3.4 },
    { term: 't-test', weight: 3.2 },
    { term: 'z-score', weight: 3.0 },
    { term: 'anova', weight: 3.2 },
    { term: 'probability', weight: 2.9 },
    { term: 'bayes', weight: 3.0 },
    { term: 'bayesian', weight: 3.0 },
    { term: 'gaussian', weight: 2.9 },
    { term: 'poisson', weight: 3.0 },
    { term: 'binomial', weight: 3.0 },
    { term: 'correlation', weight: 2.6 },
    { term: 'covariance', weight: 2.8 },
    { term: 'variance', weight: 2.4 },
    { term: 'distribution', weight: 2.3 },
    { term: 'percentile', weight: 2.5 },
    { term: 'quartile', weight: 2.5 },
    { term: 'skewness', weight: 2.8 },
    { term: 'kurtosis', weight: 2.8 },
    { term: 'derivative', weight: 2.8 },
    { term: 'calculus', weight: 2.9 },
    { term: 'eigenvalue', weight: 3.0 },
    { term: 'linear algebra', weight: 3.1 },
    { term: 'matrix', weight: 2.2 },
    { term: 'vector', weight: 2.0 },
    { term: 'mean', weight: 1.4 },
    { term: 'median', weight: 1.8 },
    { term: 'std', weight: 1.9 },
  ],
  'Python for Data Science': [
    { term: 'list comprehension', weight: 3.3 },
    { term: 'missing values', weight: 2.6 },
    { term: 'scikit-learn', weight: 2.8 },
    { term: 'matplotlib', weight: 3.2 },
    { term: 'seaborn', weight: 3.2 },
    { term: 'dataframe', weight: 3.3 },
    { term: 'pandas', weight: 3.4 },
    { term: 'numpy', weight: 3.4 },
    { term: 'groupby', weight: 3.2 },
    { term: 'python', weight: 3.0 },
    { term: 'jupyter', weight: 2.8 },
    { term: 'dict', weight: 2.1 },
    { term: 'dictionary', weight: 2.2 },
    { term: 'tuple', weight: 2.8 },
    { term: 'lambda', weight: 2.7 },
    { term: 'decorator', weight: 2.9 },
    { term: 'iloc', weight: 3.2 },
    { term: 'loc', weight: 2.2 },
    { term: 'apply', weight: 1.3 },
    { term: 'merge', weight: 1.8 },
    { term: 'concat', weight: 2.4 },
    { term: 'dropna', weight: 3.2 },
    { term: 'fillna', weight: 3.2 },
    { term: 'vectorization', weight: 2.6 },
    { term: 'ndarray', weight: 3.2 },
  ],
  SQL: [
    { term: 'window function', weight: 3.5 },
    { term: 'group by', weight: 3.2 },
    { term: 'order by', weight: 3.0 },
    { term: 'partition by', weight: 3.4 },
    { term: 'left join', weight: 3.4 },
    { term: 'right join', weight: 3.4 },
    { term: 'inner join', weight: 3.4 },
    { term: 'outer join', weight: 3.4 },
    { term: 'primary key', weight: 3.4 },
    { term: 'foreign key', weight: 3.4 },
    { term: 'dense_rank', weight: 3.4 },
    { term: 'row_number', weight: 3.4 },
    { term: 'stored procedure', weight: 3.2 },
    { term: 'subquery', weight: 3.2 },
    { term: 'postgresql', weight: 3.1 },
    { term: 'postgres', weight: 3.0 },
    { term: 'mysql', weight: 3.0 },
    { term: 'sqlite', weight: 3.0 },
    { term: 'sql', weight: 3.3 },
    { term: 'cte', weight: 3.1 },
    { term: 'having', weight: 2.3 },
    { term: 'where clause', weight: 3.0 },
    { term: 'select', weight: 2.0 },
    { term: 'join', weight: 2.4 },
    { term: 'joins', weight: 2.6 },
    { term: 'acid', weight: 2.8 },
    { term: 'normalization', weight: 2.0 },
    { term: 'rdbms', weight: 3.1 },
    { term: 'database', weight: 2.1 },
    { term: 'indexing', weight: 2.5 },
    { term: 'schema', weight: 2.2 },
  ],
  'Artificial Intelligence': [
    { term: 'artificial intelligence', weight: 3.5 },
    { term: 'prompt engineering', weight: 3.4 },
    { term: 'reinforcement learning', weight: 3.3 },
    { term: 'knowledge graph', weight: 3.2 },
    { term: 'hallucination', weight: 3.1 },
    { term: 'agentic', weight: 3.0 },
    { term: 'ai agent', weight: 3.2 },
    { term: 'heuristic', weight: 2.6 },
    { term: 'minimax', weight: 3.2 },
    { term: 'alpha beta', weight: 3.1 },
    { term: 'a* search', weight: 3.2 },
    { term: 'bfs', weight: 2.9 },
    { term: 'dfs', weight: 2.9 },
    { term: 'markov', weight: 3.0 },
    { term: 'mdp', weight: 3.0 },
    { term: 'q-learning', weight: 3.2 },
    { term: 'rag', weight: 3.0 },
    { term: 'llm', weight: 2.9 },
    { term: 'chatbot', weight: 2.5 },
    { term: 'nlp', weight: 2.7 },
    { term: 'generative ai', weight: 3.3 },
    { term: 'ai', weight: 2.3 },
    { term: 'agent', weight: 2.0 },
    { term: 'reasoning', weight: 1.8 },
    { term: 'turing', weight: 2.8 },
  ],
  'Data Science': [
    { term: 'data science', weight: 3.4 },
    { term: 'exploratory data analysis', weight: 3.4 },
    { term: 'data cleaning', weight: 3.1 },
    { term: 'data leakage', weight: 3.2 },
    { term: 'data pipeline', weight: 3.1 },
    { term: 'storytelling', weight: 2.4 },
    { term: 'visualization', weight: 2.6 },
    { term: 'dashboard', weight: 2.3 },
    { term: 'outlier', weight: 2.6 },
    { term: 'outliers', weight: 2.6 },
    { term: 'imputation', weight: 2.9 },
    { term: 'imbalanced', weight: 2.6 },
    { term: 'eda', weight: 3.1 },
    { term: 'etl', weight: 3.0 },
    { term: 'kpi', weight: 2.4 },
    { term: 'metrics', weight: 1.9 },
    { term: 'business problem', weight: 2.6 },
    { term: 'deployment', weight: 2.0 },
    { term: 'monitoring', weight: 1.9 },
    { term: 'analytics', weight: 2.5 },
    { term: 'drift', weight: 2.4 },
  ],
};

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesTerm(lowerText: string, term: string): boolean {
  // Always use word boundaries for short terms or single alphabetic tokens so "ai" != "train"
  if (term.includes(' ') || term.includes('-') || term.includes('/') || term.includes('*')) {
    return lowerText.includes(term);
  }
  const re = new RegExp(`(?<![a-z0-9])${escapeRegex(term)}(?![a-z0-9])`, 'i');
  return re.test(lowerText);
}

/**
 * Legacy flat substring classifier kept solely for before-vs-after benchmark comparison.
 */
export function detectSubjectBaseline(text: string): [string, number] {
  if (!text || !text.trim()) return ['Other', 0];
  const lowered = text.toLowerCase();
  const scores: Array<[string, number]> = [];
  for (const [subject, keywords] of Object.entries(SUBJECT_KEYWORDS)) {
    const score = keywords.filter((kw) => lowered.includes(kw)).length;
    if (score > 0) scores.push([subject, score]);
  }
  if (!scores.length) return ['Other', 0];
  scores.sort((a, b) => b[1] - a[1]);
  return [scores[0][0], 0.5];
}

export function classifySubjectDetailed(text: string): SubjectClassificationResult {
  const trimmed = (text ?? '').trim();
  if (!trimmed) {
    return {
      subject: 'Other',
      confidence: 0,
      candidates: [],
      isMultiSubject: false,
      secondarySubjects: [],
      needsClarification: true,
      clarificationQuestion: 'Which subject is this doubt from — e.g., Machine Learning, SQL, Statistics, or Python?',
    };
  }

  const lower = trimmed.toLowerCase();
  const raw: Array<{ subject: string; score: number; matchedTerms: string[] }> = [];

  for (const [subject, entries] of Object.entries(TOPIC_TAXONOMY)) {
    let score = 0;
    const matchedTerms: string[] = [];
    for (const entry of entries) {
      if (matchesTerm(lower, entry.term)) {
        score += entry.weight;
        matchedTerms.push(entry.term);
      }
    }
    if (score > 0) {
      raw.push({ subject, score: Math.round(score * 100) / 100, matchedTerms });
    }
  }

  if (!raw.length) {
    return {
      subject: 'Other',
      confidence: 0,
      candidates: [],
      isMultiSubject: false,
      secondarySubjects: [],
      needsClarification: true,
      clarificationQuestion: 'I couldn’t map this to a specific subject yet. Is it from Machine Learning, Deep Learning, Statistics, Python, SQL, AI, or Data Science?',
    };
  }

  raw.sort((a, b) => b.score - a.score);
  const total = raw.reduce((s, r) => s + r.score, 0);

  const candidates: SubjectCandidate[] = raw.slice(0, 3).map((r) => ({
    subject: r.subject,
    score: r.score,
    confidence: Math.round((r.score / total) * 100) / 100,
    matchedTerms: r.matchedTerms.slice(0, 4),
  }));

  const top = candidates[0];
  const second = candidates[1];

  // Calibrate confidence using both dominance share and absolute evidence strength
  const evidenceFactor = Math.min(1, top.score / 5.2);
  const calibrated = Math.min(0.98, Math.round((top.confidence * 0.72 + evidenceFactor * 0.28) * 100) / 100);

  const secondarySubjects = candidates
    .slice(1)
    .filter((c) => c.score >= 2.2 && c.confidence >= 0.24)
    .map((c) => c.subject);

  const isMultiSubject = secondarySubjects.length > 0;
  const margin = second ? top.confidence - second.confidence : 1;
  const needsClarification = calibrated < 0.5 || (isMultiSubject && margin < 0.14);

  const clarificationQuestion = needsClarification && second
    ? `Ye doubt ${top.subject} aur ${second.subject} dono ko touch karta hai — kis angle se explain karun?`
    : needsClarification
      ? `Is this mainly about ${top.subject} or another topic? Confirm karke better explanation milega.`
      : null;

  return {
    subject: top.subject,
    confidence: calibrated,
    candidates,
    isMultiSubject,
    secondarySubjects,
    needsClarification,
    clarificationQuestion,
  };
}

export function detectSubject(text: string): [string, number] {
  const result = classifySubjectDetailed(text);
  return [result.subject, result.confidence];
}

export function resolveSubject(selected: string | undefined, question: string): string {
  if (selected && selected !== 'Other') return selected;
  return classifySubjectDetailed(question).subject;
}
