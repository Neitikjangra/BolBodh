import { dbQuery, withDbFallback } from './db.ts';
import {
  getMessagesForConversation,
  listRawConversationsForUser,
  listRawFeedbackMapForUser,
  listRawSavedForUser,
} from './store.ts';

export type ConceptStatus =
  | 'mastered'
  | 'learning'
  | 'misunderstood'
  | 'prerequisite_missing'
  | 'unexplored';

export interface ConceptDefinition {
  id: string;
  label: string;
  subject: string;
  tier: number; // 0 = foundation, 1 = core, 2 = applied, 3 = advanced
  x: number; // SVG logical coordinate (0..920)
  y: number; // SVG logical coordinate (0..460)
  keywords: string[];
  summary: string;
  commonMistakeHint: string;
  prerequisites: string[];
  inOverview?: boolean;
}

export interface ConceptNodeState {
  id: string;
  label: string;
  subject: string;
  tier: number;
  x: number;
  y: number;
  summary: string;
  status: ConceptStatus;
  confidence: number; // 0..100
  attempts: number;
  thumbs_up: number;
  thumbs_down: number;
  followups: number;
  saved_count: number;
  repeated_mistakes: Array<{
    note: string;
    count: number;
    last_seen: string;
  }>;
  prerequisites: string[];
  dependents: string[];
  missing_prerequisites: string[];
  last_activity: string | null;
  source: 'chat' | 'manual' | 'sample' | 'inferred' | 'none';
  in_overview: boolean;
}

export interface GraphEdge {
  from: string;
  to: string;
  relation: 'prerequisite' | 'builds_on';
  is_gap_path: boolean;
}

export interface BridgeInsight {
  id: string;
  mastered_concept_id: string | null;
  mastered_concept_label: string | null;
  struggling_concept_id: string;
  struggling_concept_label: string;
  missing_prerequisite_id: string;
  missing_prerequisite_label: string;
  subject: string;
  headline: string;
  detail: string;
  suggested_prompt: string;
}

export interface LearningDnaResponse {
  has_activity: boolean;
  is_sample: boolean;
  summary: {
    concepts_tracked: number;
    concepts_mastered: number;
    concepts_misunderstood: number;
    concepts_learning: number;
    missing_prerequisites: number;
    repeated_mistakes_total: number;
    average_confidence: number | null;
  };
  insights: BridgeInsight[];
  concepts: ConceptNodeState[];
  edges: GraphEdge[];
  subjects: string[];
  updated_at: string;
}

export interface ManualConceptOverride {
  confidence?: number;
  status?: 'mastered' | 'learning' | 'misunderstood' | 'unexplored';
  mistakes: Array<{ note: string; count: number; lastSeen: string }>;
  updatedAt: string;
  isSample?: boolean;
}

const ONTOLOGY: ConceptDefinition[] = [
  // Tier 0: Foundations
  {
    id: 'linear_algebra',
    label: 'Linear Algebra',
    subject: 'Statistics',
    tier: 0,
    x: 110,
    y: 85,
    keywords: ['matrix', 'matrices', 'vector', 'dot product', 'eigen', 'transpose', 'linear algebra'],
    summary: 'Vectors, matrices, aur dot products — har ML formula ki backbone.',
    commonMistakeHint: 'Matrix multiplication shape mismatch: (m×n) · (n×p) only works when inner dims match.',
    prerequisites: [],
  },
  {
    id: 'derivatives',
    label: 'Derivatives & Chain Rule',
    subject: 'Statistics',
    tier: 0,
    x: 110,
    y: 205,
    keywords: ['derivative', 'partial derivative', 'chain rule', 'slope', 'gradient math', 'calculus', 'differentiation'],
    summary: 'Slope aur rate of change samajhna — bina iske optimization blind ho jata hai.',
    commonMistakeHint: 'Partial derivative nikalte waqt doosre variables ko constant na maan-na.',
    prerequisites: [],
  },
  {
    id: 'probability',
    label: 'Probability Basics',
    subject: 'Statistics',
    tier: 0,
    x: 110,
    y: 325,
    keywords: ['probability', 'distribution', 'normal distribution', 'random variable', 'mean', 'variance', 'std', 'gaussian'],
    summary: 'Uncertainty aur distributions ko measure karne ka mathematical tareeka.',
    commonMistakeHint: 'Independent aur mutually exclusive events ko ek hi cheez samajh lena.',
    prerequisites: [],
  },
  {
    id: 'python_pandas',
    label: 'Python & Pandas',
    subject: 'Python for Data Science',
    tier: 0,
    x: 110,
    y: 425,
    keywords: ['pandas', 'dataframe', 'numpy', 'loc', 'iloc', 'groupby', 'python', 'missing value', 'null'],
    summary: 'Dataframes, cleaning, aur vectorized operations jo har model se pehle chahiye.',
    commonMistakeHint: 'Chained indexing (df[a][b] = x) se SettingWithCopy warning aur silent bugs.',
    prerequisites: [],
  },

  // Tier 1: Core Mechanisms
  {
    id: 'cost_function',
    label: 'Cost Functions',
    subject: 'Machine Learning',
    tier: 1,
    x: 330,
    y: 85,
    keywords: ['cost function', 'loss function', 'mse', 'rmse', 'mae', 'cross entropy', 'log loss', 'error'],
    summary: 'Model kitna galat predict kar raha hai, isko ek single number mein naapna.',
    commonMistakeHint: 'Classification task mein MSE use kar lena instead of Cross-Entropy loss.',
    prerequisites: ['linear_algebra'],
  },
  {
    id: 'gradient_descent',
    label: 'Gradient Descent',
    subject: 'Machine Learning',
    tier: 1,
    x: 330,
    y: 205,
    keywords: ['gradient descent', 'learning rate', 'sgd', 'adam', 'optimizer', 'step size', 'local minima', 'converge'],
    summary: 'Slope ke opposite direction mein chhote steps lekar loss minimize karna.',
    commonMistakeHint: 'Learning rate zyada bada rakhne se loss explode/overshoot kar jata hai.',
    prerequisites: ['derivatives'],
  },
  {
    id: 'bayes_theorem',
    label: 'Bayes Theorem',
    subject: 'Statistics',
    tier: 1,
    x: 330,
    y: 325,
    keywords: ['bayes', 'conditional probability', 'prior', 'posterior', 'naive bayes', 'likelihood'],
    summary: 'Naye evidence ke base par apni belief/probability ko update karna.',
    commonMistakeHint: 'P(A|B) aur P(B|A) ko swap karke base rate neglect kar dena.',
    prerequisites: ['probability'],
  },
  {
    id: 'feature_scaling',
    label: 'Feature Scaling',
    subject: 'Data Science',
    tier: 1,
    x: 330,
    y: 425,
    keywords: ['scaling', 'normalization', 'standardization', 'minmax', 'standardscaler', 'z-score'],
    summary: 'Saare numeric features ko ek comparable range mein laana.',
    commonMistakeHint: 'Train/test split se pehle scaler fit karke data leakage kar dena.',
    prerequisites: ['python_pandas'],
  },

  // Tier 2: Core Models & Concepts
  {
    id: 'linear_regression',
    label: 'Linear Regression',
    subject: 'Machine Learning',
    tier: 2,
    x: 565,
    y: 110,
    keywords: ['linear regression', 'best fit', 'slope intercept', 'ols', 'r-squared', 'r2', 'regression'],
    summary: 'Input aur continuous output ke beech ek best-fit straight line find karna.',
    commonMistakeHint: 'Outliers ke presence mein bina check kiye OLS fit karna.',
    prerequisites: ['linear_algebra', 'cost_function', 'gradient_descent'],
  },
  {
    id: 'logistic_regression',
    label: 'Logistic Regression',
    subject: 'Machine Learning',
    tier: 2,
    x: 565,
    y: 230,
    keywords: ['logistic regression', 'sigmoid', 'binary classification', 'odds', 'threshold', 'decision boundary'],
    summary: 'Linear score ko sigmoid se 0–1 probability mein map karke classification karna.',
    commonMistakeHint: 'Naam regression hai par ye classification model hai — threshold 0.5 hamesha best nahi hota.',
    prerequisites: ['cost_function', 'gradient_descent', 'probability'],
  },
  {
    id: 'overfitting',
    label: 'Overfitting & Regularization',
    subject: 'Machine Learning',
    tier: 2,
    x: 565,
    y: 350,
    keywords: ['overfitting', 'underfitting', 'bias variance', 'regularization', 'l1', 'l2', 'lasso', 'ridge', 'dropout'],
    summary: 'Training data rat lena vs real unseen data par generalize karna.',
    commonMistakeHint: 'Sirf training accuracy dekhkar model ko best declare kar dena.',
    prerequisites: ['linear_regression', 'feature_scaling'],
  },
  {
    id: 'sql_joins',
    label: 'SQL Joins & Windows',
    subject: 'SQL',
    tier: 2,
    x: 565,
    y: 438,
    keywords: ['sql', 'join', 'inner join', 'left join', 'window function', 'rank', 'partition by', 'cte', 'subquery'],
    summary: 'Multiple relational tables ko combine aur rank karna analysis ke liye.',
    commonMistakeHint: 'LEFT JOIN ke baad WHERE clause mein right table filter karke use INNER JOIN bana dena.',
    prerequisites: [],
  },

  // Tier 3: Advanced Deep Learning & Inference
  {
    id: 'backpropagation',
    label: 'Backpropagation',
    subject: 'Deep Learning',
    tier: 3,
    x: 805,
    y: 165,
    keywords: ['backprop', 'backpropagation', 'vanishing gradient', 'exploding gradient', 'neural network', 'mlp', 'activation', 'relu'],
    summary: 'Output error ko chain rule ke through peeche layers tak bhejkar weights update karna.',
    commonMistakeHint: 'Weight gradients ko zero_grad() se reset na karke accumulate kar lena.',
    prerequisites: ['derivatives', 'gradient_descent', 'logistic_regression'],
  },
  {
    id: 'eval_metrics',
    label: 'Evaluation Metrics',
    subject: 'Data Science',
    tier: 3,
    x: 805,
    y: 295,
    keywords: ['precision', 'recall', 'f1', 'roc', 'auc', 'confusion matrix', 'accuracy', 'imbalanced'],
    summary: 'Imbalanced aur real-world datasets par model ko sahi tareeke se judge karna.',
    commonMistakeHint: '99% imbalanced data par sirf accuracy ko celebrate karna jab recall near zero ho.',
    prerequisites: ['bayes_theorem', 'logistic_regression', 'overfitting'],
  },
  {
    id: 'hypothesis_testing',
    label: 'Hypothesis Testing',
    subject: 'Statistics',
    tier: 3,
    x: 805,
    y: 410,
    keywords: ['p-value', 'hypothesis', 't-test', 'chi-square', 'anova', 'null hypothesis', 'confidence interval', 'a/b test'],
    summary: 'Observed difference real hai ya sirf random chance, ye statistically verify karna.',
    commonMistakeHint: 'p-value ko "null hypothesis sahi hone ki probability" samajh lena.',
    prerequisites: ['probability', 'bayes_theorem'],
  },

  // --- Extended per-subject concepts (shown in dedicated subject roadmaps) ---
  // Machine Learning (+1 to reach 6)
  {
    id: 'decision_trees',
    label: 'Trees & Ensembles',
    subject: 'Machine Learning',
    tier: 3,
    x: 805,
    y: 230,
    inOverview: false,
    keywords: ['decision tree', 'random forest', 'xgboost', 'boosting', 'bagging', 'gini', 'entropy', 'ensemble'],
    summary: 'Splits aur multiple weak learners ko combine karke strong non-linear predictions banana.',
    commonMistakeHint: 'Max depth limit na rakh kar decision tree ko training noise rat lene dena.',
    prerequisites: ['logistic_regression', 'overfitting'],
  },

  // Deep Learning (+5 to reach 6)
  {
    id: 'perceptron_basics',
    label: 'Perceptron & Weights',
    subject: 'Deep Learning',
    tier: 0,
    x: 110,
    y: 180,
    inOverview: false,
    keywords: ['perceptron', 'neuron', 'weights', 'weighted sum', 'dot product neuron', 'bias term'],
    summary: 'Single neuron kaise inputs ko weights aur bias ke saath combine karke score banata hai.',
    commonMistakeHint: 'Bias term ko ignore karke decision boundary ko origin (0,0) par lock kar dena.',
    prerequisites: [],
  },
  {
    id: 'activation_functions',
    label: 'Activation Functions',
    subject: 'Deep Learning',
    tier: 1,
    x: 330,
    y: 180,
    inOverview: false,
    keywords: ['activation function', 'relu', 'leaky relu', 'tanh', 'sigmoid', 'softmax', 'non-linearity'],
    summary: 'ReLU, Sigmoid, aur Softmax se network mein non-linearity add karna.',
    commonMistakeHint: 'Output layer aur hidden layers mein galti se same activation function laga dena.',
    prerequisites: ['perceptron_basics'],
  },
  {
    id: 'dl_regularization',
    label: 'Dropout & BatchNorm',
    subject: 'Deep Learning',
    tier: 2,
    x: 565,
    y: 140,
    inOverview: false,
    keywords: ['dropout', 'batchnorm', 'batch normalization', 'layer norm', 'early stopping', 'weight decay'],
    summary: 'Deep networks ko stable train karna aur overfitting se bachana.',
    commonMistakeHint: 'Inference/test time par Dropout band (eval mode) karna bhool jaana.',
    prerequisites: ['activation_functions', 'backpropagation'],
  },
  {
    id: 'cnns_vision',
    label: 'CNNs & Pooling',
    subject: 'Deep Learning',
    tier: 3,
    x: 805,
    y: 130,
    inOverview: false,
    keywords: ['cnn', 'convolution', 'conv2d', 'pooling', 'max pooling', 'kernel', 'filter', 'stride', 'padding'],
    summary: 'Images se edges, textures, aur patterns automatically extract karna.',
    commonMistakeHint: 'Padding aur stride calculation galat karke spatial shape mismatch kar dena.',
    prerequisites: ['backpropagation', 'dl_regularization'],
  },
  {
    id: 'transformers_attention',
    label: 'Transformers & Attention',
    subject: 'Deep Learning',
    tier: 3,
    x: 805,
    y: 300,
    inOverview: false,
    keywords: ['transformer', 'self-attention', 'attention', 'query key value', 'qkv', 'positional encoding', 'token', 'llm'],
    summary: 'Sequence ke har token ko doosre relevant tokens par focus karne dena.',
    commonMistakeHint: 'Self-attention mein sqrt(d_k) scaling bhool jaana jisse softmax saturate ho jata hai.',
    prerequisites: ['backpropagation', 'dl_regularization'],
  },

  // Statistics (+1 to reach 6)
  {
    id: 'correlation_distributions',
    label: 'Correlation & Spread',
    subject: 'Statistics',
    tier: 2,
    x: 565,
    y: 260,
    inOverview: false,
    keywords: ['correlation', 'covariance', 'pearson', 'spearman', 'skewness', 'interquartile', 'iqr', 'z score'],
    summary: 'Do variables saath mein kaise move karte hain aur data kitna spread hai.',
    commonMistakeHint: 'Correlation ko automatically causation maan lena.',
    prerequisites: ['probability'],
  },

  // Python for Data Science (+5 to reach 6)
  {
    id: 'python_basics',
    label: 'Lists, Loops & Control',
    subject: 'Python for Data Science',
    tier: 0,
    x: 110,
    y: 180,
    inOverview: false,
    keywords: ['for loop', 'while loop', 'list comprehension', 'indexing', 'slicing', 'tuple', 'if else'],
    summary: 'Core Python syntax, collections, aur clean loops likhne ki grip.',
    commonMistakeHint: 'List copy karne ke bajay reference assign karke original list mutate kar dena.',
    prerequisites: [],
  },
  {
    id: 'python_functions_data',
    label: 'Functions & Dicts',
    subject: 'Python for Data Science',
    tier: 1,
    x: 330,
    y: 180,
    inOverview: false,
    keywords: ['function', 'def', 'dict', 'dictionary', 'lambda', 'args', 'kwargs', 'set'],
    summary: 'Reusable functions, key-value lookups, aur fast data mapping.',
    commonMistakeHint: 'Mutable default argument (`def f(x=[])`) use karke state leak kar dena.',
    prerequisites: ['python_basics'],
  },
  {
    id: 'numpy_arrays',
    label: 'NumPy & Vectorization',
    subject: 'Python for Data Science',
    tier: 1,
    x: 330,
    y: 330,
    inOverview: false,
    keywords: ['numpy', 'ndarray', 'broadcasting', 'vectorization', 'reshape', 'axis', 'arange'],
    summary: 'Python loops ki jagah fast C-level matrix aur array operations.',
    commonMistakeHint: 'axis=0 (column-wise) aur axis=1 (row-wise) ko Ulta samajh lena.',
    prerequisites: ['python_basics'],
  },
  {
    id: 'data_visualization',
    label: 'Matplotlib & Seaborn',
    subject: 'Python for Data Science',
    tier: 2,
    x: 565,
    y: 280,
    inOverview: false,
    keywords: ['matplotlib', 'seaborn', 'histogram', 'boxplot', 'scatter plot', 'heatmap', 'subplot'],
    summary: 'Distribution, outliers, aur relationships ko clear charts se dekhna.',
    commonMistakeHint: 'Categorical comparison mein line chart bana dena instead of bar chart.',
    prerequisites: ['python_pandas'],
  },
  {
    id: 'python_pipelines',
    label: 'Clean Data Pipelines',
    subject: 'Python for Data Science',
    tier: 3,
    x: 805,
    y: 230,
    inOverview: false,
    keywords: ['apply', 'merge', 'concat', 'pivot_table', 'pipeline', 'method chaining', 'pipe'],
    summary: 'End-to-end reusable cleaning aur transformation workflows likhna.',
    commonMistakeHint: 'DataFrame par row-by-row iterrows() use karke code 100x slow kar dena.',
    prerequisites: ['python_pandas', 'numpy_arrays', 'data_visualization'],
  },

  // SQL (+5 to reach 6)
  {
    id: 'sql_select_where',
    label: 'SELECT & Filtering',
    subject: 'SQL',
    tier: 0,
    x: 110,
    y: 180,
    inOverview: false,
    keywords: ['select', 'where', 'distinct', 'order by', 'limit', 'like', 'is null', 'between'],
    summary: 'Tables se exact rows aur columns filter karke nikalna.',
    commonMistakeHint: '`= NULL` likhna instead of `IS NULL` (SQL three-valued logic).',
    prerequisites: [],
  },
  {
    id: 'sql_group_by',
    label: 'GROUP BY & HAVING',
    subject: 'SQL',
    tier: 1,
    x: 330,
    y: 180,
    inOverview: false,
    keywords: ['group by', 'having', 'count', 'sum', 'avg', 'aggregate', 'min', 'max'],
    summary: 'Rows ko categories mein baant kar metrics aur summaries calculate karna.',
    commonMistakeHint: 'Aggregate filter ke liye `WHERE` use karna jabki `HAVING` lagta hai.',
    prerequisites: ['sql_select_where'],
  },
  {
    id: 'sql_ctes_subqueries',
    label: 'Subqueries & CTEs',
    subject: 'SQL',
    tier: 2,
    x: 565,
    y: 140,
    inOverview: false,
    keywords: ['cte', 'with clause', 'subquery', 'correlated subquery', 'exists', 'in clause'],
    summary: 'Complex multi-step queries ko readable building blocks mein todna.',
    commonMistakeHint: '`NOT IN` mein ek bhi NULL value hone par poora result empty aa jaana.',
    prerequisites: ['sql_group_by', 'sql_joins'],
  },
  {
    id: 'sql_window_functions',
    label: 'Window Functions',
    subject: 'SQL',
    tier: 3,
    x: 805,
    y: 140,
    inOverview: false,
    keywords: ['window function', 'row_number', 'rank', 'dense_rank', 'lag', 'lead', 'over(', 'partition by'],
    summary: 'Rows collapse kiye bina running totals, ranks, aur lag comparisons nikalna.',
    commonMistakeHint: '`RANK()` aur `DENSE_RANK()` ke gap behavior ko confuse kar dena.',
    prerequisites: ['sql_group_by', 'sql_joins'],
  },
  {
    id: 'sql_indexing',
    label: 'Keys & Indexing',
    subject: 'SQL',
    tier: 3,
    x: 805,
    y: 300,
    inOverview: false,
    keywords: ['primary key', 'foreign key', 'index', 'explain', 'query plan', 'btree', 'normalization'],
    summary: 'Relational integrity maintain karna aur slow queries ko fast banana.',
    commonMistakeHint: 'Har column par index laga dena jisse INSERT/UPDATE operations slow ho jate hain.',
    prerequisites: ['sql_joins', 'sql_ctes_subqueries'],
  },

  // Artificial Intelligence (+6)
  {
    id: 'ai_agents',
    label: 'Intelligent Agents',
    subject: 'Artificial Intelligence',
    tier: 0,
    x: 110,
    y: 220,
    inOverview: false,
    keywords: ['intelligent agent', 'rational agent', 'peas', 'environment', 'reflex agent', 'sensor', 'actuator'],
    summary: 'AI systems jo environment perceive karke goal-oriented actions lete hain.',
    commonMistakeHint: 'Environment observability (fully vs partially observable) ko ignore kar dena.',
    prerequisites: [],
  },
  {
    id: 'ai_search',
    label: 'Search (BFS / DFS)',
    subject: 'Artificial Intelligence',
    tier: 1,
    x: 330,
    y: 140,
    inOverview: false,
    keywords: ['bfs', 'dfs', 'breadth first', 'depth first', 'state space', 'uninformed search', 'ucs'],
    summary: 'Problem ko states aur actions ke graph mein badal kar solution path dhoondhna.',
    commonMistakeHint: 'Weighted graph par shortest path ke liye BFS laga dena instead of UCS/Dijkstra.',
    prerequisites: ['ai_agents'],
  },
  {
    id: 'ai_heuristics_minimax',
    label: 'A* & Minimax Search',
    subject: 'Artificial Intelligence',
    tier: 2,
    x: 565,
    y: 140,
    inOverview: false,
    keywords: ['a*', 'a star', 'heuristic', 'admissible', 'minimax', 'alpha beta', 'game tree'],
    summary: 'Heuristics aur pruning ke saath fast optimal paths aur game decisions find karna.',
    commonMistakeHint: 'Non-admissible heuristic use karke A* ki optimality guarantee tod dena.',
    prerequisites: ['ai_search'],
  },
  {
    id: 'ai_logic_kb',
    label: 'Logic & Knowledge Base',
    subject: 'Artificial Intelligence',
    tier: 1,
    x: 330,
    y: 310,
    inOverview: false,
    keywords: ['propositional logic', 'first order logic', 'fol', 'knowledge base', 'inference', 'resolution', 'expert system'],
    summary: 'Facts aur rules represent karke logically naye conclusions infer karna.',
    commonMistakeHint: 'Implication `A -> B` aur biconditional `A <-> B` ko interchange kar dena.',
    prerequisites: ['ai_agents'],
  },
  {
    id: 'ai_mdps_planning',
    label: 'MDPs & Planning',
    subject: 'Artificial Intelligence',
    tier: 2,
    x: 565,
    y: 310,
    inOverview: false,
    keywords: ['mdp', 'markov', 'bellman', 'policy', 'value iteration', 'planning', 'reward', 'discount factor'],
    summary: 'Uncertainty ke beech long-term optimal action sequence plan karna.',
    commonMistakeHint: 'Discount factor gamma=0 aur gamma=1 ke short-sighted vs long-term effect ko ulta samajhna.',
    prerequisites: ['ai_search', 'ai_logic_kb'],
  },
  {
    id: 'ai_reinforcement_learning',
    label: 'Reinforcement Learning',
    subject: 'Artificial Intelligence',
    tier: 3,
    x: 805,
    y: 220,
    inOverview: false,
    keywords: ['reinforcement learning', 'q-learning', 'exploration', 'exploitation', 'epsilon greedy', 'policy gradient', 'rl'],
    summary: 'Trial, error, aur rewards se agent ko autonomous behavior sikhana.',
    commonMistakeHint: 'Exploration band karke agent ko suboptimal greedy policy mein phansa dena.',
    prerequisites: ['ai_heuristics_minimax', 'ai_mdps_planning'],
  },

  // Data Science (+4 to reach 6)
  {
    id: 'ds_eda_cleaning',
    label: 'Data Cleaning & EDA',
    subject: 'Data Science',
    tier: 0,
    x: 110,
    y: 220,
    inOverview: false,
    keywords: ['eda', 'exploratory', 'data cleaning', 'wrangling', 'missing values', 'imputation', 'duplicates', 'outlier'],
    summary: 'Modeling se pehle raw data inspect karna, nulls handle karna, aur anomalies pakadna.',
    commonMistakeHint: 'Missing values ko bina distribution dekhe blindly mean se fill kar dena.',
    prerequisites: [],
  },
  {
    id: 'ds_feature_engineering',
    label: 'Feature Engineering',
    subject: 'Data Science',
    tier: 1,
    x: 330,
    y: 140,
    inOverview: false,
    keywords: ['feature engineering', 'one hot encoding', 'label encoding', 'binning', 'interaction feature', 'categorical'],
    summary: 'Raw columns se informative model-ready signals create karna.',
    commonMistakeHint: 'Unordered categories par Label Encoding laga kar false numeric order bana dena.',
    prerequisites: ['ds_eda_cleaning'],
  },
  {
    id: 'ds_model_selection',
    label: 'Cross-Val & Pipelines',
    subject: 'Data Science',
    tier: 2,
    x: 565,
    y: 220,
    inOverview: false,
    keywords: ['cross validation', 'k-fold', 'train test split', 'data leakage', 'grid search', 'sklearn pipeline', 'hyperparameter'],
    summary: 'Leak-free validation se genuinely best generalizing model select karna.',
    commonMistakeHint: 'Test set ko hyperparameter tuning mein baar-baar dekhkar test score inflate kar dena.',
    prerequisites: ['ds_feature_engineering', 'feature_scaling'],
  },
  {
    id: 'ds_storytelling',
    label: 'Data Storytelling',
    subject: 'Data Science',
    tier: 3,
    x: 805,
    y: 220,
    inOverview: false,
    keywords: ['storytelling', 'dashboard', 'business metric', 'kpi', 'presentation', 'insight', 'executive summary'],
    summary: 'Model outputs aur metrics ko clear business decisions mein translate karna.',
    commonMistakeHint: 'Stakeholders ko F1/ROC dikhana bina business impact (cost/revenue/time) explain kiye.',
    prerequisites: ['eval_metrics', 'ds_model_selection'],
  },
];

const ONTOLOGY_BY_ID = new Map<string, ConceptDefinition>(
  ONTOLOGY.map((c) => [c.id, c]),
);

const DEPENDENTS_BY_ID = new Map<string, string[]>();
for (const c of ONTOLOGY) {
  for (const pre of c.prerequisites) {
    const arr = DEPENDENTS_BY_ID.get(pre) ?? [];
    arr.push(c.id);
    DEPENDENTS_BY_ID.set(pre, arr);
  }
}

// Per-user overrides & sample profile state (in-memory alongside server/store.ts)
const userOverrides = new Map<string, Map<string, ManualConceptOverride>>();
const userSampleMode = new Map<string, boolean>();
// Track follow-up actions ('explain_more' / 'more_example') per assistant message id
const followupSignalsByMessage = new Map<string, number>();

export async function recordFollowupSignal(messageId: string): Promise<void> {
  return withDbFallback(
    async () => {
      await dbQuery(
        `INSERT INTO bb_followup_signals (message_id, count)
         VALUES ($1, 1)
         ON CONFLICT (message_id)
         DO UPDATE SET count = bb_followup_signals.count + 1`,
        [messageId],
      );
    },
    () => {
      followupSignalsByMessage.set(
        messageId,
        (followupSignalsByMessage.get(messageId) ?? 0) + 1,
      );
    },
  );
}

async function getFollowupMapForUser(userId: string): Promise<ReadonlyMap<string, number>> {
  return withDbFallback(
    async () => {
      const res = await dbQuery(
        `SELECT fs.message_id, fs.count
           FROM bb_followup_signals fs
           JOIN bb_messages m ON m.id = fs.message_id
           JOIN bb_conversations c ON c.id = m.conversation_id
          WHERE c.user_id = $1`,
        [userId],
      );
      const map = new Map<string, number>();
      for (const row of res.rows) {
        map.set(String(row.message_id), Number(row.count));
      }
      return map;
    },
    () => followupSignalsByMessage,
  );
}

function getUserOverrideMap(userId: string): Map<string, ManualConceptOverride> {
  let map = userOverrides.get(userId);
  if (!map) {
    map = new Map();
    userOverrides.set(userId, map);
  }
  return map;
}

async function loadUserOverridesFromDb(
  userId: string,
): Promise<Map<string, ManualConceptOverride>> {
  const res = await dbQuery(
    `SELECT concept_id, confidence, status, mistakes, is_sample, updated_at
       FROM bb_learning_dna_overrides
      WHERE user_id = $1`,
    [userId],
  );
  const map = new Map<string, ManualConceptOverride>();
  for (const row of res.rows) {
    const mistakes = Array.isArray(row.mistakes) ? row.mistakes : [];
    map.set(String(row.concept_id), {
      confidence:
        row.confidence !== null && row.confidence !== undefined
          ? Number(row.confidence)
          : undefined,
      status: row.status
        ? (String(row.status) as ManualConceptOverride['status'])
        : undefined,
      mistakes: mistakes.map((m) => ({
        note: String((m as { note?: unknown }).note ?? ''),
        count: Number((m as { count?: unknown }).count ?? 1),
        lastSeen: String((m as { lastSeen?: unknown }).lastSeen ?? row.updated_at),
      })),
      isSample: Boolean(row.is_sample),
      updatedAt: String(row.updated_at),
    });
  }
  return map;
}

async function loadUserSampleFlagFromDb(userId: string): Promise<boolean> {
  const res = await dbQuery(
    `SELECT is_sample FROM bb_learning_dna_meta WHERE user_id = $1`,
    [userId],
  );
  return Boolean(res.rows[0]?.is_sample);
}

export async function updateConceptOverride(
  userId: string,
  params: {
    conceptId: string;
    confidence?: number;
    status?: 'mastered' | 'learning' | 'misunderstood' | 'unexplored';
    mistake?: string;
  },
): Promise<ConceptDefinition> {
  const def = ONTOLOGY_BY_ID.get(params.conceptId);
  if (!def) {
    throw new Error(`Unknown concept_id: ${params.conceptId}`);
  }
  const applyOverride = (map: Map<string, ManualConceptOverride>): ManualConceptOverride => {
    const existing = map.get(def.id) ?? {
      mistakes: [],
      updatedAt: new Date().toISOString(),
    };

    if (typeof params.confidence === 'number' && Number.isFinite(params.confidence)) {
      existing.confidence = Math.max(0, Math.min(100, Math.round(params.confidence)));
    }
    if (params.status) {
      existing.status = params.status;
      if (params.confidence === undefined) {
        if (params.status === 'mastered') existing.confidence = Math.max(existing.confidence ?? 84, 80);
        if (params.status === 'learning') existing.confidence = existing.confidence ?? 58;
        if (params.status === 'misunderstood') existing.confidence = Math.min(existing.confidence ?? 32, 42);
        if (params.status === 'unexplored') existing.confidence = 0;
      }
    }
    if (params.mistake && params.mistake.trim()) {
      const note = params.mistake.trim().slice(0, 220);
      const match = existing.mistakes.find(
        (m) => m.note.toLowerCase() === note.toLowerCase(),
      );
      const now = new Date().toISOString();
      if (match) {
        match.count += 1;
        match.lastSeen = now;
      } else {
        existing.mistakes.unshift({ note, count: 1, lastSeen: now });
      }
      if (!params.status && (existing.confidence ?? 50) > 45) {
        existing.confidence = Math.max(20, (existing.confidence ?? 55) - 10);
      }
    }

    existing.updatedAt = new Date().toISOString();
    existing.isSample = false;
    return existing;
  };

  await withDbFallback(
    async () => {
      const dbMap = await loadUserOverridesFromDb(userId);
      const existing = applyOverride(dbMap);
      await dbQuery(
        `INSERT INTO bb_learning_dna_overrides (user_id, concept_id, confidence, status, mistakes, is_sample, updated_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)
         ON CONFLICT (user_id, concept_id)
         DO UPDATE SET
           confidence = EXCLUDED.confidence,
           status = EXCLUDED.status,
           mistakes = EXCLUDED.mistakes,
           is_sample = EXCLUDED.is_sample,
           updated_at = EXCLUDED.updated_at`,
        [
          userId,
          def.id,
          existing.confidence ?? null,
          existing.status ?? null,
          JSON.stringify(existing.mistakes),
          false,
          existing.updatedAt,
        ],
      );
    },
    () => {
      const memMap = getUserOverrideMap(userId);
      memMap.set(def.id, applyOverride(memMap));
    },
  );
  return def;
}

export async function loadSampleLearningDna(userId: string): Promise<void> {
  const now = new Date().toISOString();
  const map = new Map<string, ManualConceptOverride>([
    [
      'linear_algebra',
      { confidence: 82, status: 'mastered', mistakes: [], updatedAt: now, isSample: true },
    ],
    [
      'cost_function',
      { confidence: 79, status: 'mastered', mistakes: [], updatedAt: now, isSample: true },
    ],
    [
      'linear_regression',
      { confidence: 86, status: 'mastered', mistakes: [], updatedAt: now, isSample: true },
    ],
    [
      'derivatives',
      {
        confidence: 26,
        status: 'unexplored',
        mistakes: [
          {
            note: 'Confuses partial derivative with ordinary derivative during multi-weight updates',
            count: 2,
            lastSeen: now,
          },
        ],
        updatedAt: now,
        isSample: true,
      },
    ],
    [
      'gradient_descent',
      {
        confidence: 34,
        status: 'misunderstood',
        mistakes: [
          {
            note: 'Sets learning rate too high causing loss divergence on every epoch',
            count: 3,
            lastSeen: now,
          },
          {
            note: 'Moves weights in +gradient direction instead of subtracting gradient',
            count: 2,
            lastSeen: now,
          },
        ],
        updatedAt: now,
        isSample: true,
      },
    ],
    [
      'probability',
      { confidence: 74, status: 'learning', mistakes: [], updatedAt: now, isSample: true },
    ],
    [
      'python_pandas',
      { confidence: 88, status: 'mastered', mistakes: [], updatedAt: now, isSample: true },
    ],
    [
      'feature_scaling',
      {
        confidence: 48,
        status: 'misunderstood',
        mistakes: [
          {
            note: 'Applies StandardScaler before train-test split causing data leakage',
            count: 2,
            lastSeen: now,
          },
        ],
        updatedAt: now,
        isSample: true,
      },
    ],
    [
      'ds_eda_cleaning',
      { confidence: 86, status: 'mastered', mistakes: [], updatedAt: now, isSample: true },
    ],
    [
      'ds_feature_engineering',
      { confidence: 58, status: 'learning', mistakes: [], updatedAt: now, isSample: true },
    ],
    [
      'backpropagation',
      {
        confidence: 28,
        status: 'misunderstood',
        mistakes: [
          {
            note: 'Forgets chain rule factor when propagating error across hidden layers',
            count: 1,
            lastSeen: now,
          },
        ],
        updatedAt: now,
        isSample: true,
      },
    ],
  ]);

  await withDbFallback(
    async () => {
      await dbQuery(`DELETE FROM bb_learning_dna_overrides WHERE user_id = $1`, [userId]);
      for (const [conceptId, entry] of map.entries()) {
        await dbQuery(
          `INSERT INTO bb_learning_dna_overrides (user_id, concept_id, confidence, status, mistakes, is_sample, updated_at)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)`,
          [
            userId,
            conceptId,
            entry.confidence ?? null,
            entry.status ?? null,
            JSON.stringify(entry.mistakes),
            true,
            entry.updatedAt,
          ],
        );
      }
      await dbQuery(
        `INSERT INTO bb_learning_dna_meta (user_id, is_sample, updated_at)
         VALUES ($1, TRUE, $2)
         ON CONFLICT (user_id)
         DO UPDATE SET is_sample = TRUE, updated_at = EXCLUDED.updated_at`,
        [userId, now],
      );
    },
    () => {
      userOverrides.set(userId, map);
      userSampleMode.set(userId, true);
    },
  );
}

export async function resetLearningDna(userId: string): Promise<void> {
  await withDbFallback(
    async () => {
      await dbQuery(`DELETE FROM bb_learning_dna_overrides WHERE user_id = $1`, [userId]);
      await dbQuery(
        `INSERT INTO bb_learning_dna_meta (user_id, is_sample, updated_at)
         VALUES ($1, FALSE, $2)
         ON CONFLICT (user_id)
         DO UPDATE SET is_sample = FALSE, updated_at = EXCLUDED.updated_at`,
        [userId, new Date().toISOString()],
      );
    },
    () => {
      userOverrides.delete(userId);
      userSampleMode.set(userId, false);
    },
  );
}

function matchesKeyword(textLower: string, kw: string): boolean {
  const k = kw.toLowerCase();
  if (k.length <= 4 && /^[a-z0-9]+$/.test(k)) {
    const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(textLower);
  }
  return textLower.includes(k);
}

function matchConceptsInText(text: string): ConceptDefinition[] {
  const lower = text.toLowerCase();
  const hits: ConceptDefinition[] = [];
  for (const def of ONTOLOGY) {
    if (def.keywords.some((kw) => matchesKeyword(lower, kw))) {
      hits.push(def);
    }
  }
  return hits;
}

export async function buildLearningDna(userId: string): Promise<LearningDnaResponse> {
  const [conversations, feedbackMap, savedItems, followupMap, overrides, isSample] =
    await Promise.all([
      listRawConversationsForUser(userId),
      listRawFeedbackMapForUser(userId),
      listRawSavedForUser(userId),
      getFollowupMapForUser(userId),
      withDbFallback(
        () => loadUserOverridesFromDb(userId),
        () => userOverrides.get(userId) ?? new Map<string, ManualConceptOverride>(),
      ),
      withDbFallback(
        () => loadUserSampleFlagFromDb(userId),
        () => Boolean(userSampleMode.get(userId)),
      ),
    ]);
  const savedMsgIds = new Set(savedItems.map((s) => s.messageId));

  // Aggregate organic signals per concept from real conversations
  const signals = new Map<
    string,
    {
      attempts: number;
      thumbsUp: number;
      thumbsDown: number;
      followups: number;
      savedCount: number;
      lastActivity: string | null;
      autoMistakes: Array<{ note: string; count: number; lastSeen: string }>;
    }
  >();

  const ensureSignal = (id: string) => {
    let s = signals.get(id);
    if (!s) {
      s = {
        attempts: 0,
        thumbsUp: 0,
        thumbsDown: 0,
        followups: 0,
        savedCount: 0,
        lastActivity: null,
        autoMistakes: [],
      };
      signals.set(id, s);
    }
    return s;
  };

  for (const conv of conversations) {
    const msgs = await getMessagesForConversation(conv.id);
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i];
      if (m.role !== 'user') continue;
      const hits = matchConceptsInText(m.content);
      if (!hits.length) continue;

      const reply = msgs.slice(i + 1).find((x) => x.role === 'assistant');
      const fb = reply ? feedbackMap.get(reply.id) : undefined;
      const fu = reply ? followupMap.get(reply.id) ?? 0 : 0;
      const saved = reply ? savedMsgIds.has(reply.id) : false;

      for (const hit of hits) {
        const s = ensureSignal(hit.id);
        s.attempts += 1;
        if (fb?.rating === 1) s.thumbsUp += 1;
        if (fb?.rating === -1) s.thumbsDown += 1;
        s.followups += fu;
        if (saved) s.savedCount += 1;
        if (!s.lastActivity || m.createdAt > s.lastActivity) {
          s.lastActivity = m.createdAt;
        }
        if (fb?.rating === -1 || fu >= 2) {
          const existingM = s.autoMistakes.find((am) => am.note === hit.commonMistakeHint);
          if (existingM) {
            existingM.count += 1;
            existingM.lastSeen = m.createdAt;
          } else {
            s.autoMistakes.push({
              note: hit.commonMistakeHint,
              count: 1,
              lastSeen: m.createdAt,
            });
          }
        }
      }
    }
  }

  // First pass: compute base status & confidence for every concept
  const nodeMap = new Map<string, ConceptNodeState>();
  let anyActivity = false;

  for (const def of ONTOLOGY) {
    const sig = signals.get(def.id);
    const ov = overrides.get(def.id);

    const attempts = sig?.attempts ?? 0;
    const thumbsUp = sig?.thumbsUp ?? 0;
    const thumbsDown = sig?.thumbsDown ?? 0;
    const followups = sig?.followups ?? 0;
    const savedCount = sig?.savedCount ?? 0;

    // Combine mistakes (manual + inferred from repeated confusion)
    const mistakes = [...(ov?.mistakes ?? [])].map((m) => ({
      note: m.note,
      count: m.count,
      last_seen: m.lastSeen,
    }));
    if (sig?.autoMistakes) {
      for (const am of sig.autoMistakes) {
        if (!mistakes.some((m) => m.note.toLowerCase() === am.note.toLowerCase())) {
          mistakes.push({ note: am.note, count: am.count, last_seen: am.lastSeen });
        }
      }
    }

    let confidence = 0;
    let status: ConceptStatus = 'unexplored';
    let source: ConceptNodeState['source'] = 'none';

    if (ov && typeof ov.confidence === 'number') {
      confidence = ov.confidence;
      source = ov.isSample ? 'sample' : 'manual';
      if (ov.status) {
        status = ov.status;
      } else if (confidence >= 75) {
        status = 'mastered';
      } else if (confidence <= 45 && (mistakes.length > 0 || thumbsDown > 0)) {
        status = 'misunderstood';
      } else if (confidence > 0) {
        status = 'learning';
      }
      if (attempts > 0 || ov.confidence > 0 || mistakes.length > 0) {
        anyActivity = true;
      }
    } else if (attempts > 0) {
      // Derive confidence honestly from real chat interactions
      let score = 56;
      score += Math.min(24, attempts * 6);
      score += thumbsUp * 12;
      score -= thumbsDown * 18;
      score -= Math.min(18, followups * 7);
      score += savedCount * 4;
      confidence = Math.max(12, Math.min(96, Math.round(score)));
      source = 'chat';
      anyActivity = true;

      if (thumbsDown > 0 || followups >= 2 || confidence < 48) {
        status = 'misunderstood';
      } else if (confidence >= 75) {
        status = 'mastered';
      } else {
        status = 'learning';
      }
    }

    nodeMap.set(def.id, {
      id: def.id,
      label: def.label,
      subject: def.subject,
      tier: def.tier,
      x: def.x,
      y: def.y,
      summary: def.summary,
      status,
      confidence,
      attempts,
      thumbs_up: thumbsUp,
      thumbs_down: thumbsDown,
      followups,
      saved_count: savedCount,
      repeated_mistakes: mistakes,
      prerequisites: [...def.prerequisites],
      dependents: [...(DEPENDENTS_BY_ID.get(def.id) ?? [])],
      missing_prerequisites: [],
      last_activity: sig?.lastActivity ?? ov?.updatedAt ?? null,
      source,
      in_overview: def.inOverview !== false,
    });
  }

  // Second pass: infer missing prerequisites from every struggling/misunderstood node
  const gapEdgeKeys = new Set<string>();
  const insights: BridgeInsight[] = [];

  for (const node of nodeMap.values()) {
    if (node.status !== 'misunderstood') continue;

    for (const preId of node.prerequisites) {
      const preNode = nodeMap.get(preId);
      if (!preNode) continue;

      if (preNode.confidence < 60 && preNode.status !== 'mastered') {
        node.missing_prerequisites.push(preId);
        if (preNode.status === 'unexplored' || preNode.status === 'learning') {
          preNode.status = 'prerequisite_missing';
          if (preNode.source === 'none') preNode.source = 'inferred';
        }
        gapEdgeKeys.add(`${preId}->${node.id}`);

        // Check if there is a mastered dependent/sibling connected to this struggling node
        const masteredSibling = node.dependents
          .map((dId) => nodeMap.get(dId))
          .find((d) => d && d.status === 'mastered');

        if (masteredSibling) {
          gapEdgeKeys.add(`${node.id}->${masteredSibling.id}`);
        }

        const masteredLabel = masteredSibling ? masteredSibling.label : null;
        const mistakeTotal = node.repeated_mistakes.reduce((sum, m) => sum + m.count, 0);

        insights.push({
          id: `${preId}__${node.id}`,
          mastered_concept_id: masteredSibling?.id ?? null,
          mastered_concept_label: masteredLabel,
          struggling_concept_id: node.id,
          struggling_concept_label: node.label,
          missing_prerequisite_id: preId,
          missing_prerequisite_label: preNode.label,
          subject: preNode.subject,
          headline: masteredLabel
            ? `${masteredLabel} mastered, but ${node.label} needs ${preNode.label}`
            : `Missing prerequisite for ${node.label}: ${preNode.label}`,
          detail: masteredLabel
            ? `You understand ${masteredLabel} (${masteredSibling?.confidence}% confidence), yet ${node.label} is at ${node.confidence}%${mistakeTotal ? ` with ${mistakeTotal} repeated mistake${mistakeTotal > 1 ? 's' : ''}` : ''}. Strengthening ${preNode.label} directly unlocks it.`
            : `${node.label} is currently at ${node.confidence}% confidence${mistakeTotal ? ` with ${mistakeTotal} repeated mistake${mistakeTotal > 1 ? 's' : ''}` : ''}. Reviewing ${preNode.label} will fill the foundation gap.`,
          suggested_prompt: masteredLabel
            ? `Mujhe ${masteredLabel} samajh aa gaya hai, par ${node.label} mein baar-baar confusion hoti hai. Kya tum ${preNode.label} ko simple Hinglish mein samjha sakte ho taaki ${node.label} crystal clear ho jaye?`
            : `Mujhe ${node.label} samajhne mein problem ho rahi hai. Pehle iska missing prerequisite ${preNode.label} simple Hinglish example ke saath samjhao.`,
        });
      }
    }
  }

  // Sort insights prioritizing those connecting a mastered concept
  insights.sort((a, b) => {
    const aScore = (a.mastered_concept_id ? 10 : 0) + (nodeMap.get(a.struggling_concept_id)?.repeated_mistakes.length ?? 0);
    const bScore = (b.mastered_concept_id ? 10 : 0) + (nodeMap.get(b.struggling_concept_id)?.repeated_mistakes.length ?? 0);
    return bScore - aScore;
  });

  // Build graph edges
  const edges: GraphEdge[] = [];
  for (const def of ONTOLOGY) {
    for (const preId of def.prerequisites) {
      const key = `${preId}->${def.id}`;
      edges.push({
        from: preId,
        to: def.id,
        relation: def.tier - (ONTOLOGY_BY_ID.get(preId)?.tier ?? 0) === 1 ? 'prerequisite' : 'builds_on',
        is_gap_path: gapEdgeKeys.has(key),
      });
    }
  }

  const concepts = Array.from(nodeMap.values());
  const tracked = concepts.filter((c) => c.status !== 'unexplored');
  const masteredCount = concepts.filter((c) => c.status === 'mastered').length;
  const misunderstoodCount = concepts.filter((c) => c.status === 'misunderstood').length;
  const learningCount = concepts.filter((c) => c.status === 'learning').length;
  const missingCount = concepts.filter((c) => c.status === 'prerequisite_missing').length;
  const repeatedMistakesTotal = concepts.reduce(
    (sum, c) => sum + c.repeated_mistakes.reduce((s, m) => s + m.count, 0),
    0,
  );

  const scoredNodes = concepts.filter((c) => c.confidence > 0);
  const avgConfidence = scoredNodes.length
    ? Math.round(scoredNodes.reduce((s, c) => s + c.confidence, 0) / scoredNodes.length)
    : null;

  const subjects = Array.from(new Set(ONTOLOGY.map((c) => c.subject)));

  return {
    has_activity: anyActivity,
    is_sample: isSample,
    summary: {
      concepts_tracked: tracked.length,
      concepts_mastered: masteredCount,
      concepts_misunderstood: misunderstoodCount,
      concepts_learning: learningCount,
      missing_prerequisites: missingCount,
      repeated_mistakes_total: repeatedMistakesTotal,
      average_confidence: avgConfidence,
    },
    insights,
    concepts,
    edges,
    subjects,
    updated_at: new Date().toISOString(),
  };
}
