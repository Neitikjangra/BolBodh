export const SUBJECTS = [
  'Machine Learning',
  'Deep Learning',
  'Statistics',
  'Python for Data Science',
  'SQL',
  'Artificial Intelligence',
  'Data Science',
  'Other',
] as const;

export type Subject = (typeof SUBJECTS)[number];

export const STUDENT_LEVELS = [
  'Beginner',
  'Intermediate',
  'Exam Revision',
] as const;

export type StudentLevel = (typeof STUDENT_LEVELS)[number];

export type ModelMode = 'live' | 'finetuned' | 'seed';
export type Language = 'English' | 'Hindi' | 'Hinglish' | 'Mixed';
export type FeedbackType =
  | 'thumbs_up'
  | 'thumbs_down'
  | 'explain_more'
  | 'more_example';

export const ANSWER_SECTIONS = [
  'explanation',
  'example',
  'common_mistake',
  'practice_question',
] as const;

export type AnswerSectionKey = (typeof ANSWER_SECTIONS)[number];

export const SECTION_HEADINGS: Record<AnswerSectionKey, string> = {
  explanation: 'Simple Hinglish Explanation',
  example: 'One Practical Example',
  common_mistake: 'One Common Mistake',
  practice_question: 'One Practice Question',
};

export const PROTECTED_TERMS: string[] = [
  'Gradient Descent',
  'Learning Rate',
  'Overfitting',
  'Underfitting',
  'Loss Function',
  'Neural Network',
  'Backpropagation',
  'Regression',
  'Classification',
  'Probability',
  'Standard Deviation',
  'Bias',
  'Variance',
  'Epoch',
  'Batch Size',
  'Activation Function',
  'Confusion Matrix',
  'Precision',
  'Recall',
  'F1 Score',
  'Regularization',
  'Dropout',
  'Convolution',
  'Pooling',
  'Transformer',
  'Attention',
  'Embedding',
  'Normalization',
  'Mean',
  'Median',
  'Mode',
  'Variance Inflation Factor',
  'Hypothesis Testing',
  'Null Hypothesis',
  'P-value',
  'Correlation',
  'Covariance',
  'DataFrame',
  'NumPy',
  'Pandas',
  'JOIN',
  'GROUP BY',
  'Primary Key',
  'Foreign Key',
  'Index',
];

export const SUBJECT_KEYWORDS: Record<string, string[]> = {
  'Machine Learning': [
    'overfitting', 'underfitting', 'regression', 'classification',
    'gradient descent', 'learning rate', 'supervised', 'unsupervised',
    'svm', 'decision tree', 'random forest', 'cross validation',
    'loss function', 'feature', 'label', 'training', 'knn',
  ],
  'Deep Learning': [
    'neural network', 'cnn', 'rnn', 'lstm', 'transformer', 'backpropagation',
    'activation', 'relu', 'sigmoid', 'softmax', 'dropout', 'epoch',
    'batch', 'convolution', 'pooling', 'attention', 'embedding', 'gan',
  ],
  Statistics: [
    'mean', 'median', 'mode', 'standard deviation', 'variance',
    'probability', 'distribution', 'hypothesis', 'p-value', 'correlation',
    'covariance', 'bayes', 'normal distribution', 'sampling',
  ],
  'Python for Data Science': [
    'python', 'pandas', 'numpy', 'dataframe', 'list', 'dict', 'lambda',
    'matplotlib', 'seaborn', 'series', 'index', 'apply', 'groupby',
  ],
  SQL: [
    'sql', 'select', 'join', 'where', 'group by', 'order by', 'primary key',
    'foreign key', 'index', 'having', 'subquery', 'cte', 'transaction',
  ],
  'Artificial Intelligence': [
    'artificial intelligence', 'search', 'heuristic', 'agent', 'logic',
    'knowledge representation', 'minimax', 'a*', 'reasoning', 'expert system',
  ],
  'Data Science': [
    'data science', 'eda', 'feature engineering', 'pipeline', 'etl',
    'visualization', 'cleaning', 'wrangling', 'outlier', 'scaling',
  ],
};
