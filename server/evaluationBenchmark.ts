import type { Language } from './constants.ts';

export interface HeldOutExample {
  id: string;
  question: string;
  expectedLanguage: Language;
  expectedSubject: string;
  expectedSecondarySubjects?: string[];
  level: 'Beginner' | 'Intermediate' | 'Exam Revision';
  protectedTerms: string[];
  category:
    | 'short_hinglish'
    | 'regional'
    | 'technical_mixed'
    | 'multi_subject'
    | 'devanagari'
    | 'english'
    | 'standard_hinglish';
}

export const HELD_OUT_BENCHMARK_VERSION = 'v2.0-curated-28';

export const HELD_OUT_BENCHMARK: HeldOutExample[] = [
  // Short Hinglish & SMS contractions
  {
    id: 'sh_01',
    question: 'overfitting kya?',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Machine Learning',
    level: 'Beginner',
    protectedTerms: ['overfitting'],
    category: 'short_hinglish',
  },
  {
    id: 'sh_02',
    question: 'joins smjhao',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'SQL',
    level: 'Beginner',
    protectedTerms: ['joins'],
    category: 'short_hinglish',
  },
  {
    id: 'sh_03',
    question: 'p-value mtlb?',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Statistics',
    level: 'Exam Revision',
    protectedTerms: ['p-value'],
    category: 'short_hinglish',
  },
  {
    id: 'sh_04',
    question: 'backprop bta do',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Deep Learning',
    level: 'Intermediate',
    protectedTerms: ['backprop'],
    category: 'short_hinglish',
  },

  // Regional Hinglish expressions
  {
    id: 'rg_01',
    question: 'Bhai kinna learning rate rakhna chahie gradient descent vich? Dasso zara.',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Machine Learning',
    level: 'Intermediate',
    protectedTerms: ['learning rate', 'gradient descent'],
    category: 'regional',
  },
  {
    id: 'rg_02',
    question: 'Bawa ye regularization kaiko lagate hai linear regression mein?',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Machine Learning',
    level: 'Beginner',
    protectedTerms: ['regularization', 'linear regression'],
    category: 'regional',
  },
  {
    id: 'rg_03',
    question: 'Hamaar SQL query mein LEFT JOIN slow lagta, index kaise lagayein?',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'SQL',
    level: 'Intermediate',
    protectedTerms: ['SQL', 'LEFT JOIN'],
    category: 'regional',
  },
  {
    id: 'rg_04',
    question: 'Tusi pandas groupby aur pivot mein farak dasso simple example naal.',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Python for Data Science',
    level: 'Beginner',
    protectedTerms: ['pandas', 'groupby'],
    category: 'regional',
  },

  // Technical English sentences containing brief Hindi cues
  {
    id: 'tm_01',
    question: 'In neural network backpropagation, vanishing gradient kya hota hai?',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Deep Learning',
    level: 'Intermediate',
    protectedTerms: ['neural network', 'backpropagation', 'vanishing gradient'],
    category: 'technical_mixed',
  },
  {
    id: 'tm_02',
    question: 'Random forest vs XGBoost mein overfitting control kaise karte hain?',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Machine Learning',
    level: 'Exam Revision',
    protectedTerms: ['Random forest', 'XGBoost', 'overfitting'],
    category: 'technical_mixed',
  },
  {
    id: 'tm_03',
    question: 'Central limit theorem aur normal distribution ka connection batao.',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Statistics',
    level: 'Intermediate',
    protectedTerms: ['Central limit theorem', 'normal distribution'],
    category: 'technical_mixed',
  },
  {
    id: 'tm_04',
    question: 'Explain why we need to split data carefully to avoid data leakage.',
    expectedLanguage: 'English',
    expectedSubject: 'Data Science',
    level: 'Intermediate',
    protectedTerms: ['data leakage'],
    category: 'english',
  },
  {
    id: 'tm_05',
    question: 'How does the main training loop handle Adam optimizer epochs in PyTorch?',
    expectedLanguage: 'English',
    expectedSubject: 'Deep Learning',
    level: 'Intermediate',
    protectedTerms: ['Adam', 'PyTorch'],
    category: 'english',
  },

  // Multi-subject cross-cutting questions
  {
    id: 'ms_01',
    question: 'Pandas dataframe aur SQL window function mein rank calculation kaise compare karein?',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'SQL',
    expectedSecondarySubjects: ['Python for Data Science'],
    level: 'Intermediate',
    protectedTerms: ['Pandas', 'dataframe', 'SQL', 'window function'],
    category: 'multi_subject',
  },
  {
    id: 'ms_02',
    question: 'Bayes theorem aur logistic regression probability threshold kaise relate karte hain?',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Statistics',
    expectedSecondarySubjects: ['Machine Learning'],
    level: 'Exam Revision',
    protectedTerms: ['Bayes theorem', 'logistic regression'],
    category: 'multi_subject',
  },
  {
    id: 'ms_03',
    question: 'Using Python pandas fillna and EDA to handle outliers before linear regression.',
    expectedLanguage: 'English',
    expectedSubject: 'Python for Data Science',
    expectedSecondarySubjects: ['Data Science', 'Machine Learning'],
    level: 'Intermediate',
    protectedTerms: ['pandas', 'fillna', 'EDA', 'linear regression'],
    category: 'multi_subject',
  },
  {
    id: 'ms_04',
    question: 'Explain how RAG hallucinations relate to LLM attention mechanism and prompt engineering.',
    expectedLanguage: 'English',
    expectedSubject: 'Artificial Intelligence',
    expectedSecondarySubjects: ['Deep Learning'],
    level: 'Intermediate',
    protectedTerms: ['RAG', 'attention mechanism', 'prompt engineering'],
    category: 'multi_subject',
  },

  // Devanagari Hindi & Mixed scripts
  {
    id: 'dv_01',
    question: 'ग्रेडिएंट डिसेंट क्या होता है और इसका उपयोग कहाँ किया जाता है?',
    expectedLanguage: 'Hindi',
    expectedSubject: 'Other',
    level: 'Beginner',
    protectedTerms: [],
    category: 'devanagari',
  },
  {
    id: 'dv_02',
    question: 'SQL में primary key और foreign key का अंतर समझाइए।',
    expectedLanguage: 'Mixed',
    expectedSubject: 'SQL',
    level: 'Beginner',
    protectedTerms: ['SQL', 'primary key', 'foreign key'],
    category: 'devanagari',
  },
  {
    id: 'dv_03',
    question: 'Machine learning में overfitting को dropout या regularization से कैसे रोकते हैं?',
    expectedLanguage: 'Mixed',
    expectedSubject: 'Machine Learning',
    level: 'Intermediate',
    protectedTerms: ['Machine learning', 'overfitting', 'dropout', 'regularization'],
    category: 'devanagari',
  },

  // Standard Hinglish & English coverage across remaining subjects
  {
    id: 'st_01',
    question: 'Bhai, chain rule aur partial derivative kyun zaroori hai gradient descent samajhne ke liye?',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Statistics',
    expectedSecondarySubjects: ['Machine Learning'],
    level: 'Beginner',
    protectedTerms: ['chain rule', 'partial derivative', 'gradient descent'],
    category: 'standard_hinglish',
  },
  {
    id: 'st_02',
    question: 'Explain the difference between a primary key and foreign key in PostgreSQL.',
    expectedLanguage: 'English',
    expectedSubject: 'SQL',
    level: 'Beginner',
    protectedTerms: ['primary key', 'foreign key', 'PostgreSQL'],
    category: 'english',
  },
  {
    id: 'st_03',
    question: 'NumPy vectorization loop se itni fast kyun hoti hai Python mein?',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Python for Data Science',
    level: 'Intermediate',
    protectedTerms: ['NumPy', 'vectorization', 'Python'],
    category: 'standard_hinglish',
  },
  {
    id: 'st_04',
    question: 'What is the difference between AI agents, minimax search, and prompt engineering?',
    expectedLanguage: 'English',
    expectedSubject: 'Artificial Intelligence',
    level: 'Exam Revision',
    protectedTerms: ['AI agents', 'minimax', 'prompt engineering'],
    category: 'english',
  },
  {
    id: 'st_05',
    question: 'Exploratory data analysis mein outliers detect karne aur imputation ka best tareeka kya hai?',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Data Science',
    level: 'Intermediate',
    protectedTerms: ['Exploratory data analysis', 'outliers', 'imputation'],
    category: 'standard_hinglish',
  },
  {
    id: 'st_06',
    question: 'Self attention mechanism transformer mein RNN se better kaise kaam karta hai?',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Deep Learning',
    level: 'Exam Revision',
    protectedTerms: ['attention', 'transformer', 'RNN'],
    category: 'standard_hinglish',
  },
  {
    id: 'st_07',
    question: 'Kya tum explain kar sakte ho ki train par high accuracy aur test par low accuracy kyun aati hai?',
    expectedLanguage: 'Hinglish',
    expectedSubject: 'Other',
    level: 'Beginner',
    protectedTerms: ['train', 'test', 'accuracy'],
    category: 'standard_hinglish',
  },
  {
    id: 'st_08',
    question: 'What is the difference between precision, recall, and bias variance tradeoff in classification?',
    expectedLanguage: 'English',
    expectedSubject: 'Machine Learning',
    level: 'Exam Revision',
    protectedTerms: ['precision', 'recall', 'bias variance'],
    category: 'english',
  },
];
