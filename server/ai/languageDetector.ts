import type { Language } from '../constants.ts';

const DEVANAGARI_CHAR_RE = /[\u0900-\u097F]/g;
const LATIN_WORD_RE = /[A-Za-z']+/g;

export interface LanguageDetectionResult {
  language: Language;
  confidence: number; // 0..1
  scores: Record<Language, number>;
  hinglishRatio: number;
  isAmbiguous: boolean;
  signals: string[];
}

// High-weight unambiguous Romanised Hindi grammar / question / auxiliary markers
const STRONG_HINDI_MARKERS = new Set([
  'kya', 'hai', 'hain', 'hota', 'hoti', 'hote', 'hoga', 'hogi', 'honge',
  'nahi', 'nahin', 'nhi', 'kaise', 'kse', 'kyun', 'kyu', 'kyuki', 'kyunki',
  'qki', 'matlab', 'mtlb', 'samjhao', 'samjha', 'samjhaao', 'samjh', 'smjh',
  'smjhao', 'smjha', 'batao', 'bata', 'btado', 'bta', 'batado', 'batade',
  'karo', 'karna', 'krna', 'kro', 'karta', 'karti', 'karte', 'karenge',
  'mein', 'mera', 'meri', 'mere', 'tumhara', 'apna', 'apni', 'apne',
  'chahiye', 'chahie', 'padega', 'padta', 'wala', 'wali', 'wale',
  'raha', 'rahi', 'rahe', 'sakta', 'sakti', 'sakte', 'farak', 'farq',
  'antar', 'bahut', 'zyada', 'jyada', 'thoda', 'thodi', 'thode', 'accha',
  'acha', 'achha', 'bhai', 'yaar', 'yr', 'dost', 'seedha', 'sidha',
  'kuch', 'kch', 'sab', 'koi', 'phir', 'lekin', 'magar', 'warna',
  'kab', 'kahan', 'kaha', 'kaun', 'kitna', 'kitni', 'kitne', 'aisa',
  'aise', 'jaise', 'waise', 'abhi', 'hamesha', 'bilkul', 'zaroor',
  'pata', 'samajh', 'lagta', 'lagti', 'dikhao', 'sikhao', 'likho',
  'dekh', 'dekho', 'suno', 'bina', 'saath', 'liye', 'baare', 'bare',
  'tarah', 'kaam', 'asli', 'galat', 'sahi', 'aasaan', 'asan', 'mushkil',
  'yahan', 'wahan', 'idhar', 'udhar', 'pehle', 'baad', 'andar', 'bahar',
  // Regional North/West/East Indian Hinglish expressions
  'kinna', 'kinni', 'kitthe', 'kithe', 'kadon', 'dasso', 'dass', 'tusi',
  'sada', 'menu', 'tainu', 'lagda', 'hove', 'hoyega', 'bawa', 'bhidu',
  'kaiko', 'apun', 'hamaar', 'hamara', 'humara', 'hum', 'aap', 'bujhao',
  'bujh', 'dijo', 'batla', 'batlao', 'bhat', 'thda', 'bahot', 'karde',
  'karwa', 'sikhado', 'samjhado', 'dena', 'lena', 'jaana', 'aana',
]);

// Moderate markers that help in context without overriding English grammar alone
const MEDIUM_HINDI_MARKERS = new Set([
  'toh', 'aur', 'se', 'ko', 'ka', 'ki', 'ke', 'ek', 'ye', 'yeh',
  'wo', 'woh', 'bhi', 'na', 'ab', 'kal', 'aaj', 'ky', 'kr', 'hn',
  'jb', 'tb', 'agr', 'agar', 'ya', 'jo', 'jab', 'tab', 'tak', 'par',
  'mai', 'main', 'tu', 'tum', 'mujhe', 'mujhko', 'tujhe', 'usko', 'isko',
  'unhe', 'inhe', 'iska', 'uska', 'yahi', 'wahi', 'sirf', 'bas',
  'wala', 'haan', 'han', 'ji', 'arey', 'arre', 'oye', 'kam',
]);

// Words that collide with valid everyday English tokens
const ENGLISH_HOMOGRAPHS = new Set([
  'to', 'hi', 'par', 'main', 'me', 'us', 'is', 'in', 'or', 'do', 'so', 'no', 'on',
  'as', 'at', 'by', 'be', 'are', 'an', 'am', 'go', 'up', 'if', 'it', 'of',
  'my', 'we', 'he', 'per', 'age', 'man', 'tan', 'sun', 'bad', 'ram', 'kam',
  'bare', 'mean', 'are', 'more', 'line', 'mode', 'loss', 'join', 'rank',
]);

// High-signal Romanised Hindi bigram phrases
const HINGLISH_BIGRAMS = [
  'kya hota', 'kya hoti', 'kya hote', 'kya hai', 'kya hain', 'kya difference',
  'kaise kaam', 'kaise karta', 'kaise karti', 'kaise karte', 'kaise banate',
  'samjha do', 'samjhao na', 'bata do', 'batao na', 'farak kya', 'farq kya',
  'difference kya', 'kyun hota', 'kyun hoti', 'kyun use', 'kab use',
  'nahi aa', 'samajh nahi', 'simple mein', 'hindi mein', 'hinglish mein',
  'short mein', 'detail mein', 'example do', 'ek example', 'kya matlab',
  'use hota', 'use hoti', 'use karte', 'use karein', 'use kare',
  'ho raha', 'ho rahi', 'ho jata', 'ho jati', 'aa raha', 'aa rahi',
  'de do', 'kar do', 'kar sakte', 'ho sakta', 'bata sakte', 'samjha sakte',
  'kya kare', 'kya karen', 'kaise solve', 'kya fayda', 'kon sa', 'kaun sa',
  'kitna hota', 'zyada ho', 'kam ho', 'bada ho', 'chhota ho',
];

const ENGLISH_GRAMMAR_MARKERS = new Set([
  'the', 'is', 'are', 'was', 'were', 'what', 'how', 'why', 'when', 'where',
  'which', 'who', 'does', 'did', 'can', 'could', 'would', 'should', 'will',
  'explain', 'define', 'difference', 'between', 'compare', 'with', 'without',
  'for', 'from', 'that', 'this', 'these', 'those', 'their', 'there', 'have',
  'has', 'had', 'being', 'been', 'into', 'about', 'using', 'used', 'work',
  'works', 'please', 'give', 'example', 'examples', 'versus', 'vs', 'and',
  'but', 'because', 'while', 'when', 'then', 'than', 'also', 'very', 'much',
]);

// Technical English tokens excluded from biasing against Hinglish when embedded inside Hinglish grammar
const TECHNICAL_TERMS = new Set([
  'gradient', 'descent', 'learning', 'rate', 'linear', 'logistic', 'regression',
  'classification', 'overfitting', 'underfitting', 'bias', 'variance', 'neural',
  'network', 'backpropagation', 'matrix', 'vector', 'eigenvalue', 'derivative',
  'partial', 'chain', 'rule', 'probability', 'bayes', 'distribution', 'normal',
  'variance', 'mean', 'median', 'mode', 'sql', 'join', 'window', 'function',
  'cte', 'index', 'primary', 'foreign', 'key', 'python', 'pandas', 'numpy',
  'dataframe', 'groupby', 'scaling', 'normalization', 'standardization', 'pca',
  'kmeans', 'svm', 'random', 'forest', 'xgboost', 'transformer', 'attention',
  'embedding', 'token', 'prompt', 'rag', 'llm', 'api', 'epoch', 'batch', 'sgd',
  'adam', 'relu', 'sigmoid', 'softmax', 'loss', 'mse', 'rmse', 'mae', 'cross',
  'entropy', 'precision', 'recall', 'f1', 'roc', 'auc', 'confusion', 'accuracy',
  'regularization', 'lasso', 'ridge', 'dropout', 'hypothesis', 'pvalue', 'anova',
  'knn', 'cnn', 'rnn', 'lstm', 'docker', 'git', 'dataset', 'feature', 'target',
  'model', 'train', 'test', 'validation', 'split', 'data', 'science', 'algorithm',
]);

function tokenize(text: string): string[] {
  const matches = text.match(LATIN_WORD_RE);
  return matches ? matches.map((t) => t.toLowerCase()) : [];
}

function normalizeProbabilities(scores: Record<Language, number>): Record<Language, number> {
  const total = Object.values(scores).reduce((s, v) => s + Math.max(0, v), 0);
  if (total <= 0) {
    return { English: 1, Hindi: 0, Hinglish: 0, Mixed: 0 };
  }
  return {
    English: Math.round((Math.max(0, scores.English) / total) * 1000) / 1000,
    Hindi: Math.round((Math.max(0, scores.Hindi) / total) * 1000) / 1000,
    Hinglish: Math.round((Math.max(0, scores.Hinglish) / total) * 1000) / 1000,
    Mixed: Math.round((Math.max(0, scores.Mixed) / total) * 1000) / 1000,
  };
}

/**
 * Legacy fixed-list heuristic kept solely so the evaluation benchmark can measure
 * real accuracy improvements between baseline and the upgraded weighted detector.
 */
export function detectLanguageBaseline(text: string): Language {
  if (!text || !text.trim()) return 'English';
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const words = tokenize(text);
  const legacySet = new Set([
    'bhai', 'kya', 'hai', 'hain', 'hota', 'hoti', 'hote', 'toh', 'to', 'nahi',
    'kaise', 'kyun', 'kyu', 'kyunki', 'matlab', 'samjhao', 'samjha', 'karo',
    'kar', 'mein', 'main', 'ka', 'ki', 'ke', 'aur', 'ya', 'se', 'ko', 'ek',
    'ye', 'yeh', 'wo', 'woh', 'bahut', 'zyada', 'thoda', 'accha', 'batao',
    'raha', 'rahi', 'rahe', 'chahiye', 'wala', 'wali', 'wale', 'kuch', 'sab',
    'koi', 'phir', 'lekin', 'par', 'bhi', 'hi', 'na', 'jaise',
  ]);
  const hindiCount = words.filter((w) => legacySet.has(w)).length;
  if (hasDevanagari) return words.length > 0 ? 'Mixed' : 'Hindi';
  if (words.length === 0) return 'English';
  if (hindiCount >= 2) return 'Hinglish';
  if (hindiCount === 1 && words.length <= 3) return 'Hinglish';
  return 'English';
}

export function detectLanguageDetailed(text: string): LanguageDetectionResult {
  const trimmed = (text ?? '').trim();
  if (!trimmed) {
    return {
      language: 'English',
      confidence: 1,
      scores: { English: 1, Hindi: 0, Hinglish: 0, Mixed: 0 },
      hinglishRatio: 0,
      isAmbiguous: false,
      signals: ['empty_input'],
    };
  }

  const devMatches = trimmed.match(DEVANAGARI_CHAR_RE) ?? [];
  const devCount = devMatches.length;
  const words = tokenize(trimmed);
  const lowerClean = trimmed.toLowerCase().replace(/[^a-z0-9\s']/g, ' ').replace(/\s+/g, ' ');
  const signals: string[] = [];

  // Script-level detection (Devanagari)
  if (devCount > 0) {
    const latinWords = words.length;
    const latinCharCount = words.reduce((s, w) => s + w.length, 0);
    const devShare = devCount / Math.max(1, devCount + latinCharCount);

    if (latinWords === 0 || devShare >= 0.88) {
      const conf = Math.min(0.99, 0.82 + devShare * 0.17);
      return {
        language: 'Hindi',
        confidence: Math.round(conf * 100) / 100,
        scores: { English: 0, Hindi: Math.round(conf * 1000) / 1000, Hinglish: 0, Mixed: Math.round((1 - conf) * 1000) / 1000 },
        hinglishRatio: 1,
        isAmbiguous: false,
        signals: [`devanagari_script:${Math.round(devShare * 100)}%`],
      };
    }

    const mixedConf = Math.min(0.96, 0.72 + Math.min(devShare, 1 - devShare) * 0.5);
    return {
      language: 'Mixed',
      confidence: Math.round(mixedConf * 100) / 100,
      scores: {
        English: 0.06,
        Hindi: Math.round((devShare * 0.3) * 1000) / 1000,
        Hinglish: 0.08,
        Mixed: Math.round(mixedConf * 1000) / 1000,
      },
      hinglishRatio: Math.round((devShare + 0.25) * 100) / 100,
      isAmbiguous: mixedConf < 0.78,
      signals: [`devanagari_plus_latin:${Math.round(devShare * 100)}%`],
    };
  }

  if (words.length === 0) {
    return {
      language: 'English',
      confidence: 0.55,
      scores: { English: 0.55, Hindi: 0, Hinglish: 0.45, Mixed: 0 },
      hinglishRatio: 0,
      isAmbiguous: true,
      signals: ['no_lexical_tokens'],
    };
  }

  let hindiWeight = 0;
  let strongHindiHits = 0;
  let mediumHindiHits = 0;
  let englishGrammarWeight = 0;
  let techCount = 0;

  for (const w of words) {
    if (TECHNICAL_TERMS.has(w)) {
      techCount += 1;
      continue;
    }
    if (STRONG_HINDI_MARKERS.has(w)) {
      hindiWeight += 2.2;
      strongHindiHits += 1;
    } else if (MEDIUM_HINDI_MARKERS.has(w) && !ENGLISH_HOMOGRAPHS.has(w)) {
      hindiWeight += 1.05;
      mediumHindiHits += 1;
    } else if (ENGLISH_HOMOGRAPHS.has(w)) {
      // Ambiguous homographs contribute almost zero alone
      if (w === 'to' || w === 'hi' || w === 'main' || w === 'par') {
        englishGrammarWeight += 0.25;
      }
    } else if (ENGLISH_GRAMMAR_MARKERS.has(w)) {
      englishGrammarWeight += 1.25;
    } else {
      // Unknown Latin word: weak English prior unless it matches Hindi verb morphology
      if (/(?:aao|aoo|ega|egi|enge|unga|ungi|wala|wali|wale|krna|karna|hota|hoti|hote)$/.test(w)) {
        hindiWeight += 1.5;
        strongHindiHits += 1;
        signals.push(`hindi_suffix:${w}`);
      } else if (w.length >= 3) {
        englishGrammarWeight += 0.3;
      }
    }
  }

  // Bigram phrase evidence (strongest signal for code-switched Hinglish questions)
  let bigramHits = 0;
  for (const phrase of HINGLISH_BIGRAMS) {
    if (lowerClean.includes(phrase)) {
      bigramHits += 1;
      hindiWeight += 2.6;
      if (signals.length < 6) signals.push(`bigram:${phrase}`);
    }
  }

  // Short-utterance boost: e.g., "gradient descent kya?" or "overfitting smjhao"
  const nonTechCount = Math.max(1, words.length - techCount);
  if (strongHindiHits >= 1 && nonTechCount <= 3) {
    hindiWeight += 1.4;
    signals.push('short_hinglish_query');
  }

  // Technical-sentence protection:
  // If a sentence has mostly English ML/CS jargon PLUS at least one strong Hindi grammar cue
  // (e.g. "gradient descent learning rate kya hota hai?"), treat it as Hinglish rather than English.
  if (techCount >= 2 && strongHindiHits >= 1 && englishGrammarWeight <= 2.6) {
    hindiWeight += 1.8;
    signals.push(`technical_hinglish:${strongHindiHits}_cue`);
  }

  // Mixed-English sentence with only 1 weak filler word stays English
  if (strongHindiHits === 0 && bigramHits === 0 && englishGrammarWeight >= 3.0) {
    hindiWeight *= 0.25;
    signals.push('dominant_english_grammar');
  }

  if (strongHindiHits > 0) signals.unshift(`strong_hindi:${strongHindiHits}`);
  if (mediumHindiHits > 0) signals.push(`medium_hindi:${mediumHindiHits}`);
  if (techCount > 0) signals.push(`tech_terms:${techCount}`);

  const rawScores: Record<Language, number> = {
    English: Math.max(0.2, englishGrammarWeight),
    Hindi: 0,
    Hinglish: Math.max(0.05, hindiWeight),
    Mixed: 0,
  };

  const probs = normalizeProbabilities(rawScores);
  let language: Language = probs.Hinglish >= probs.English ? 'Hinglish' : 'English';

  // Edge guard: if a very short query has NO strong Hindi markers and only 1 medium ambiguous token
  if (language === 'Hinglish' && strongHindiHits === 0 && bigramHits === 0 && mediumHindiHits <= 1) {
    language = 'English';
    probs.English = Math.max(probs.English, 0.56);
    probs.Hinglish = Math.round((1 - probs.English) * 1000) / 1000;
  }

  const confidence = Math.round(probs[language] * 100) / 100;
  const isAmbiguous = confidence < 0.66;
  const ratio = Math.round(((strongHindiHits + mediumHindiHits * 0.6) / nonTechCount) * 1000) / 1000;

  return {
    language,
    confidence,
    scores: probs,
    hinglishRatio: Math.min(1, ratio),
    isAmbiguous,
    signals: signals.slice(0, 6),
  };
}

export function detectLanguage(text: string): Language {
  return detectLanguageDetailed(text).language;
}

export function hinglishRatio(text: string): number {
  return detectLanguageDetailed(text).hinglishRatio;
}
