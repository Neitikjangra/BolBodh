import { randomUUID } from 'node:crypto';
import { classifySubjectDetailed } from './ai/subjectDetector.ts';
import { dbQuery, withDbFallback } from './db.ts';
import { updateConceptOverride } from './learningDnaService.ts';

export interface DiagnosticOption {
  id: string;
  label: string;
  knowledgeGapTitle: string;
  knowledgeGapDetail: string;
  missingPrerequisiteId: string;
  missingPrerequisiteLabel: string;
  wrongMentalModel: string;
  rightIntuition: string;
  microLesson: string;
  miniExample: string;
}

export interface RetestOption {
  id: string;
  label: string;
  isCorrect: boolean;
  explanation: string;
}

export interface AutopsyCase {
  id: string;
  subject: string;
  conceptId: string;
  conceptLabel: string;
  title: string;
  question: string;
  sampleWrongAnswer: string;
  keywords: string[];
  misconceptionHeadline: string;
  misconceptionExplanation: string;
  diagnosticQuestion: string;
  diagnosticOptions: DiagnosticOption[];
  retestQuestion: string;
  retestOptions: RetestOption[];
}

export interface AutopsySessionRecord {
  id: string;
  userId: string;
  caseId: string;
  subject: string;
  conceptId: string;
  conceptLabel: string;
  question: string;
  studentAnswer: string;
  stage: 'diagnosed_misconception' | 'gap_found' | 'resolved' | 'needs_review';
  misconceptionHeadline: string;
  misconceptionExplanation: string;
  diagnosticQuestion: string;
  diagnosticOptions: Array<{ id: string; label: string }>;
  selectedDiagnosticId: string | null;
  gapResult: {
    knowledge_gap_title: string;
    knowledge_gap_detail: string;
    missing_prerequisite_id: string;
    missing_prerequisite_label: string;
    wrong_mental_model: string;
    right_intuition: string;
    micro_lesson: string;
    mini_example: string;
  } | null;
  retestQuestion: string | null;
  retestOptions: Array<{ id: string; label: string }> | null;
  selectedRetestId: string | null;
  retestOutcome: {
    is_correct: boolean;
    explanation: string;
    correct_option_label: string;
    dna_updated: boolean;
    dna_action: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

const AUTOPSY_CASES: AutopsyCase[] = [
  {
    id: 'gd_learning_rate',
    subject: 'Machine Learning',
    conceptId: 'gradient_descent',
    conceptLabel: 'Gradient Descent',
    title: 'Learning rate & gradient sign confusion',
    question: 'In gradient descent, what happens if the learning rate is set way too high?',
    sampleWrongAnswer: 'The model reaches the global minimum much faster and gives 100% accuracy.',
    keywords: ['gradient descent', 'learning rate', 'step size', 'overshoot', 'minima', 'explode'],
    misconceptionHeadline: 'Treating step size as pure speed instead of stability',
    misconceptionExplanation:
      'You assumed a bigger step always gets you to the bottom faster—ignoring that on a curved loss valley, jumping too far sends weights bouncing higher up the opposite wall.',
    diagnosticQuestion:
      'If your current weight is on the left slope of a U-shaped bowl (negative slope = −4) and learning rate = 2.0, which update happens?',
    diagnosticOptions: [
      {
        id: 'opt_sign',
        label: 'We subtract the negative slope, so the weight moves slightly right and stops at 0.',
        knowledgeGapTitle: 'Underestimating step magnitude (lr × gradient)',
        knowledgeGapDetail:
          'You got the direction right (moving right when slope is negative), but skipped multiplying lr × slope (2.0 × 4 = 8.0 jump!), which overshoots straight past the minimum.',
        missingPrerequisiteId: 'derivatives',
        missingPrerequisiteLabel: 'Derivatives & Chain Rule',
        wrongMentalModel: 'Slope only tells left vs right, not how steep the jump is.',
        rightIntuition: 'Update step = learning_rate × slope. Steep slope + big learning rate = giant overshoot.',
        microLesson:
          'Socho tum ek curved bowl mein blindfolded khade ho. Pair ke neeche slope sirf ye batata hai ki kittni dhalan hai. Agar slope −4 hai aur step size 2.0, toh ek hi chhalang +8.0 ki lagegi — bottom ke upar se seedha doosri taraf upar pahunch jaoge!',
        miniExample: 'w_new = w − lr · gradient → agar w = 2, lr = 2, grad = −4 ⇒ w_new = 2 − 2(−4) = +10 (overshoot!).',
      },
      {
        id: 'opt_add',
        label: 'We add the gradient to the weight so it climbs toward the lowest loss.',
        knowledgeGapTitle: 'Reversed derivative sign intuition',
        knowledgeGapDetail:
          'Adding the positive gradient pushes you uphill (maximizing loss). To go downhill we must always step opposite to the slope.',
        missingPrerequisiteId: 'derivatives',
        missingPrerequisiteLabel: 'Derivatives & Chain Rule',
        wrongMentalModel: 'Weight update moves in the same direction as the gradient.',
        rightIntuition: 'Gradient points uphill (fastest increase), so we subtract it to descend.',
        microLesson:
          'Derivative hamesha chadhai (uphill) ki direction batata hai. Loss kam karne ke liye neeche utarna padta hai — isliye formula mein minus sign hota hai: w_new = w − lr · gradient.',
        miniExample: 'Right slope par grad = +5 hai. Minus lagane se w − lr·5 left (bottom ki taraf) move karega.',
      },
      {
        id: 'opt_acc',
        label: 'A high learning rate changes weights aggressively, which locks in higher training accuracy.',
        knowledgeGapTitle: 'Confusing oscillation with convergence',
        knowledgeGapDetail:
          'Aggressive jumps do not settle into the minimum—loss oscillates wildly or diverges to NaN instead of improving accuracy.',
        missingPrerequisiteId: 'cost_function',
        missingPrerequisiteLabel: 'Cost Functions',
        wrongMentalModel: 'Bigger parameter updates always push loss closer to zero.',
        rightIntuition: 'Loss only decreases smoothly when each step lands lower on the cost surface than the previous step.',
        microLesson:
          'Agar har step par loss pichle step se kam hone ke bajaye jump kar raha hai, toh model seekh nahi raha — balki bounce kar raha hai. High learning rate se training loss kabhi-kabhi NaN tak explode ho jata hai.',
        miniExample: 'Loss log: 1.2 → 0.8 → 2.9 → 14.4 → NaN ⇒ clear sign that learning rate is too high.',
      },
    ],
    retestQuestion:
      'Quick check: Loss went 0.9 → 0.5 → 1.8 → 9.4 → NaN across epochs. What is the FIRST fix you should try?',
    retestOptions: [
      {
        id: 'rt_lower',
        label: 'Reduce the learning rate (e.g., 10× smaller) so steps stay inside the valley.',
        isCorrect: true,
        explanation:
          'Exact! Diverging loss (growing toward NaN) is the classic signature of overshooting — shrinking the learning rate restores smooth downhill steps.',
      },
      {
        id: 'rt_higher',
        label: 'Double the learning rate so the model escapes the valley faster.',
        isCorrect: false,
        explanation:
          'Doubling lr amplifies the overshoot even further and causes faster divergence.',
      },
      {
        id: 'rt_flip',
        label: 'Replace minus with plus in w_new = w + lr · gradient.',
        isCorrect: false,
        explanation:
          'Adding the gradient performs gradient ascent (climbing uphill), increasing loss intentionally.',
      },
    ],
  },
  {
    id: 'overfitting_accuracy',
    subject: 'Machine Learning',
    conceptId: 'overfitting',
    conceptLabel: 'Overfitting & Regularization',
    title: 'Trusting training accuracy as proof of quality',
    question: 'My model has 99% training accuracy and 62% test accuracy. Is it ready to deploy?',
    sampleWrongAnswer: 'Yes, 99% accuracy means it learned the problem extremely well.',
    keywords: ['overfitting', 'underfitting', 'training accuracy', 'test accuracy', 'generalize', 'regularization', 'bias variance'],
    misconceptionHeadline: 'Equating memorization with genuine learning',
    misconceptionExplanation:
      'You judged model quality by how well it remembers past answers (training set) rather than how reliably it predicts unseen data (test set).',
    diagnosticQuestion:
      'Suppose a student memorizes last year’s 50 solved questions word-for-word, scores 99% on that exact sheet, but gets 62% on the real exam. What happened?',
    diagnosticOptions: [
      {
        id: 'opt_bias',
        label: 'The student has high bias (underfitting) and needs a much more complex syllabus.',
        knowledgeGapTitle: 'Mixing up bias (underfitting) and variance (overfitting)',
        knowledgeGapDetail:
          'High bias would produce LOW scores on BOTH training and test sheets. 99% train vs 62% test is the textbook signature of high variance (overfitting).',
        missingPrerequisiteId: 'linear_regression',
        missingPrerequisiteLabel: 'Linear Regression',
        wrongMentalModel: 'Any bad exam score means the model is too simple.',
        rightIntuition: 'Train LOW + Test LOW = Underfitting (High Bias). Train HIGH + Test LOW = Overfitting (High Variance).',
        microLesson:
          'Simple rule yaad rakho: agar dono score kam hain toh model too simple (underfitting) hai. Agar train 99% aur test 62% hai, toh model ne noise tak rat liya hai — isse high variance (overfitting) kehte hain.',
        miniExample: 'Train 99% / Test 62% ⇒ 37% gap! Fix with regularization (L2/Dropout), simpler model, or more data.',
      },
      {
        id: 'opt_split',
        label: 'The test score is just unlucky; averaging train and test gives ~81% real accuracy.',
        knowledgeGapTitle: 'Ignoring the generalization gap',
        knowledgeGapDetail:
          'Never average train and test accuracy — only unseen test performance estimates how the model behaves in the real world.',
        missingPrerequisiteId: 'feature_scaling',
        missingPrerequisiteLabel: 'Feature Scaling',
        wrongMentalModel: 'Training accuracy contributes to real-world performance.',
        rightIntuition: 'Real-world users are unseen data. Train accuracy only diagnoses memorization.',
        microLesson:
          'Production mein users hamesha unseen data bhejte hain. Train accuracy ka kaam sirf diagnostic check hai — kabhi bhi train aur test ko average mat karo.',
        miniExample: 'Deploy decision hamesha held-out validation/test metrics par hota hai (62%, not 81%).',
      },
    ],
    retestQuestion:
      'Quick check: A decision tree gets 98% train accuracy and 64% validation accuracy. Which action directly targets the root cause?',
    retestOptions: [
      {
        id: 'rt_prune',
        label: 'Limit tree depth (pruning) or add regularization to reduce variance.',
        isCorrect: true,
        explanation:
          'Spot on! Constraining complexity prevents the tree from memorizing noise in the training set.',
      },
      {
        id: 'rt_deeper',
        label: 'Allow unlimited tree depth so train accuracy hits 100%.',
        isCorrect: false,
        explanation:
          'More depth increases memorization (variance) and usually drops validation accuracy even further.',
      },
      {
        id: 'rt_merge',
        label: 'Combine train and test into one set and report the higher score.',
        isCorrect: false,
        explanation:
          'That causes data leakage and destroys any honest measure of unseen performance.',
      },
    ],
  },
  {
    id: 'logistic_threshold',
    subject: 'Machine Learning',
    conceptId: 'logistic_regression',
    conceptLabel: 'Logistic Regression',
    title: 'Treating 0.5 threshold as universal for imbalanced classes',
    question: 'In fraud detection (1% fraud cases), why did our logistic regression miss almost all fraud at threshold 0.5?',
    sampleWrongAnswer: 'Because logistic regression only outputs 0 or 1 and cannot handle probabilities.',
    keywords: ['logistic regression', 'sigmoid', 'threshold', 'imbalanced', 'precision', 'recall', 'fraud'],
    misconceptionHeadline: 'Confusing probability prediction with the final decision rule',
    misconceptionExplanation:
      'Logistic regression actually outputs smooth probabilities between 0 and 1 via sigmoid; missing fraud happens when we leave the decision cutoff blindly at 0.5 on rare events.',
    diagnosticQuestion:
      'If a model predicts fraud probability = 0.35 on a suspicious ₹80,000 transaction when baseline fraud rate is only 1%, what does threshold = 0.5 label it?',
    diagnosticOptions: [
      {
        id: 'opt_label',
        label: 'Safe (0) — because 0.35 is below 0.5 even though 35% risk is 35× higher than normal!',
        knowledgeGapTitle: 'Default threshold blindly ignores class imbalance & business cost',
        knowledgeGapDetail:
          'At 1% base rate, a 0.35 probability is a massive warning signal. Threshold tuning (e.g., 0.25) raises recall so real fraud isn’t silently waved through.',
        missingPrerequisiteId: 'bayes_theorem',
        missingPrerequisiteLabel: 'Bayes Theorem',
        wrongMentalModel: '0.5 is always the mathematically optimal cutoff.',
        rightIntuition: 'Probability is the model’s belief; threshold is your business decision knob.',
        microLesson:
          'Sigmoid hamesha 0 se 1 ke beech probability deta hai. Jab class rare ho (1% fraud), toh 0.35 bhi bahut high risk hota hai! Threshold ko 0.5 se neeche laane se recall dramatically badh jata hai.',
        miniExample: 'Lower threshold 0.5 → 0.25 ⇒ zyada fraud pakda jayega (higher recall), Precision-Recall curve dekh kar tune karo.',
      },
      {
        id: 'opt_linear',
        label: 'Logistic regression uses a straight line like linear regression, so it outputs negative numbers.',
        knowledgeGapTitle: 'Missing how sigmoid squashes raw scores into probabilities',
        knowledgeGapDetail:
          'The linear part (wx + b) can be any real number, then sigmoid maps (−∞, +∞) smoothly into (0, 1).',
        missingPrerequisiteId: 'probability',
        missingPrerequisiteLabel: 'Probability Basics',
        wrongMentalModel: 'Logistic regression outputs raw unbounded predictions.',
        rightIntuition: 'σ(z) = 1 / (1 + e^(−z)) squeezes every score cleanly into a valid probability.',
        microLesson:
          'Naam mein "regression" zaroor hai, par ye classification model hai. Andar wx+b score nikalta hai, phir Sigmoid use 0 se 1 ke beech probability mein squeeze kar deta hai.',
        miniExample: 'z = 0 ⇒ σ(0) = 0.5 · z = +3 ⇒ 0.95 · z = −3 ⇒ 0.05.',
      },
    ],
    retestQuestion:
      'Quick check: In cancer screening where missing a positive case is very costly, how should you adjust the logistic regression threshold?',
    retestOptions: [
      {
        id: 'rt_lower_t',
        label: 'Lower the threshold (below 0.5) to catch more true positives (higher recall).',
        isCorrect: true,
        explanation:
          'Exactly right! Lowering the cutoff increases sensitivity/recall so fewer dangerous positive cases are missed.',
      },
      {
        id: 'rt_raise_t',
        label: 'Raise the threshold to 0.9 so only extremely certain cases are flagged.',
        isCorrect: false,
        explanation:
          'Raising to 0.9 maximizes precision but misses many actual patients (terrible recall).',
      },
      {
        id: 'rt_mse',
        label: 'Switch cross-entropy loss to MSE while keeping threshold 0.5.',
        isCorrect: false,
        explanation:
          'Loss choice does not fix a mismatched decision threshold on imbalanced outcomes.',
      },
    ],
  },
  {
    id: 'pvalue_myth',
    subject: 'Statistics',
    conceptId: 'hypothesis_testing',
    conceptLabel: 'Hypothesis Testing',
    title: 'Misreading what p-value actually means',
    question: 'An A/B test got p-value = 0.03. What does that mean?',
    sampleWrongAnswer: 'There is a 97% probability that our new feature is genuinely better.',
    keywords: ['p-value', 'pvalue', 'hypothesis', 'null hypothesis', 'a/b test', 'significance', 'statistically significant'],
    misconceptionHeadline: 'Flipping conditional probability P(data | H0) into P(H0 | data)',
    misconceptionExplanation:
      'This is the #1 statistics trap: p-value assumes the null hypothesis (no effect) is true and tells how surprising the data is—NOT the probability that your hypothesis is true.',
    diagnosticQuestion:
      'Which statement accurately matches the mathematical definition of p-value = 0.03?',
    diagnosticOptions: [
      {
        id: 'opt_correct_def',
        label: 'If there were truly NO real effect (H0 true), we’d see results this extreme only 3% of the time.',
        knowledgeGapTitle: 'Conditional probability reversal (Prosecutor’s fallacy)',
        knowledgeGapDetail:
          'You actually understood the data was surprising, you just inverted the condition: p-value is P(data | H0 true), never P(H0 true | data).',
        missingPrerequisiteId: 'bayes_theorem',
        missingPrerequisiteLabel: 'Bayes Theorem',
        wrongMentalModel: 'p = 0.03 means 3% chance H0 is true, 97% chance H1 is true.',
        rightIntuition: 'p-value starts by assuming H0 is true and measures how unlikely your observed sample looks.',
        microLesson:
          'Bayes yaad rakho: P(A|B) ≠ P(B|A)! p-value sirf ye batata hai: "agar koi real farq na hota, toh itna bada difference random chance se sirf 3% baar aata." Effect size aur confidence interval hamesha saath dekho.',
        miniExample: 'p = 0.03 + 0.01% revenue lift ⇒ statistically significant, par practically useless!',
      },
      {
        id: 'opt_certain',
        label: 'It guarantees the effect is huge and cannot be caused by sample size.',
        knowledgeGapTitle: 'Confusing statistical significance with practical effect size',
        knowledgeGapDetail:
          'With millions of users, even a microscopic meaningless difference produces tiny p-values.',
        missingPrerequisiteId: 'probability',
        missingPrerequisiteLabel: 'Probability Basics',
        wrongMentalModel: 'Smaller p-value always means a bigger real-world improvement.',
        rightIntuition: 'p-value shrinks with larger sample size even when the real effect is tiny.',
        microLesson:
          'Agar sample size 10 million ho, toh +0.02% click change ka bhi p-value 0.001 aa sakta hai. Isliye hamesha Effect Size + Confidence Interval check karo, sirf p-value nahi.',
        miniExample: 'Report: "+2.4% lift (95% CI: [+0.8%, +4.0%], p = 0.004)" — complete picture!',
      },
    ],
    retestQuestion:
      'Quick check: You run an A/B test on 5 million visits and get p = 0.01 for a +0.05% click increase. What should you conclude?',
    retestOptions: [
      {
        id: 'rt_effect',
        label: 'Unlikely due to chance under H0, but check effect size/cost — 0.05% may not matter practically.',
        isCorrect: true,
        explanation:
          'Nailed it! You cleanly separated statistical significance from real-world impact.',
      },
      {
        id: 'rt_99',
        label: 'There is a 99% chance our change gives a massive business boost.',
        isCorrect: false,
        explanation:
          'That commits both the conditional-inversion fallacy and ignores the tiny 0.05% lift.',
      },
    ],
  },
  {
    id: 'sql_left_join_trap',
    subject: 'SQL',
    conceptId: 'sql_joins',
    conceptLabel: 'SQL Joins & Windows',
    title: 'Accidentally turning LEFT JOIN into INNER JOIN',
    question: 'Why did my LEFT JOIN query drop all students who never submitted an assignment?',
    sampleWrongAnswer: 'LEFT JOIN naturally hides rows where the right table has no matching record.',
    keywords: ['sql', 'left join', 'where', 'null', 'inner join', 'join', 'missing rows'],
    misconceptionHeadline: 'Filtering the right table in WHERE instead of ON',
    misconceptionExplanation:
      'LEFT JOIN actually keeps unmatched left rows with NULLs on the right—until a WHERE condition on the right table throws those NULL rows straight out!',
    diagnosticQuestion:
      'In: `SELECT * FROM students s LEFT JOIN subs x ON s.id = x.sid WHERE x.status = "graded"` — what happens to a student with NO submission (so x.status is NULL)?',
    diagnosticOptions: [
      {
        id: 'opt_where',
        label: 'NULL = "graded" evaluates to UNKNOWN (falsy), so WHERE silently deletes that student!',
        knowledgeGapTitle: 'SQL execution order: WHERE runs AFTER the LEFT JOIN',
        knowledgeGapDetail:
          'Because WHERE filters the joined result, checking a right-table column removes all NULL-padded rows and converts LEFT JOIN into INNER JOIN.',
        missingPrerequisiteId: 'sql_joins',
        missingPrerequisiteLabel: 'SQL Joins & Windows',
        wrongMentalModel: 'WHERE filters only before joining tables.',
        rightIntuition: 'Put right-table filter conditions inside ON so unmatched left rows stay preserved with NULLs.',
        microLesson:
          'SQL order yaad rakho: FROM/JOIN pehle chalta hai, WHERE uske baad! Agar tum WHERE x.status = "graded" likhoge, toh jahan submission nahi tha (NULL), woh row delete ho jayegi.',
        miniExample: 'Fix: `LEFT JOIN subs x ON s.id = x.sid AND x.status = "graded"` — saare students rahenge!',
      },
      {
        id: 'opt_join_def',
        label: 'Only FULL OUTER JOIN keeps unmatched students from the left table.',
        knowledgeGapTitle: 'Confusing LEFT JOIN with INNER JOIN semantics',
        knowledgeGapDetail:
          'LEFT JOIN preserves every row from the left table; INNER JOIN keeps only matches.',
        missingPrerequisiteId: 'sql_joins',
        missingPrerequisiteLabel: 'SQL Joins & Windows',
        wrongMentalModel: 'LEFT JOIN behaves like INNER JOIN for NULL rows.',
        rightIntuition: 'LEFT JOIN keeps ALL left rows + matching right rows (NULLs when missing).',
        microLesson:
          'LEFT JOIN ka matlab hi hai: left table ke 100% rows rakhne hain. Agar right match na mile toh NULL bhar do. Row tabhi gayab hoti hai jab WHERE clause us NULL ko reject kar de.',
        miniExample: 'Unmatched student check: `WHERE x.sid IS NULL` se wahi students milenge jinhone submit nahi kiya.',
      },
    ],
    retestQuestion:
      'Quick check: How do you list ALL customers and only their 2025 orders (keeping customers with 0 orders)?',
    retestOptions: [
      {
        id: 'rt_on',
        label: 'LEFT JOIN orders o ON c.id = o.cid AND o.year = 2025',
        isCorrect: true,
        explanation:
          'Exact! Putting `o.year = 2025` inside ON keeps every customer and shows NULL for those without 2025 orders.',
      },
      {
        id: 'rt_where_yr',
        label: 'LEFT JOIN orders o ON c.id = o.cid WHERE o.year = 2025',
        isCorrect: false,
        explanation:
          'Filtering `o.year = 2025` in WHERE drops every customer with NULL (0 orders), turning it into an INNER JOIN.',
      },
    ],
  },
  {
    id: 'backprop_chain_rule',
    subject: 'Deep Learning',
    conceptId: 'backpropagation',
    conceptLabel: 'Backpropagation',
    title: 'Missing how chain rule multiplies gradients backward',
    question: 'Why do gradients vanish in very deep neural networks with sigmoid activation?',
    sampleWrongAnswer: 'Because the network forgets to save weights from earlier epochs.',
    keywords: ['backprop', 'backpropagation', 'vanishing gradient', 'sigmoid', 'chain rule', 'deep learning', 'neural network'],
    misconceptionHeadline: 'Treating gradient updates as independent per layer',
    misconceptionExplanation:
      'Backpropagation multiplies local derivatives backward across every layer via the chain rule. Repeatedly multiplying numbers ≤ 0.25 collapses the gradient near zero.',
    diagnosticQuestion:
      'Maximum slope of the sigmoid function is 0.25. Across 10 layers multiplied together, roughly what happens to the gradient signal?',
    diagnosticOptions: [
      {
        id: 'opt_mul',
        label: '0.25¹⁰ ≈ 0.0000009 — the signal shrinks almost to zero before reaching early layers!',
        knowledgeGapTitle: 'Chain rule product shrinkage (vanishing gradient)',
        knowledgeGapDetail:
          'Early layers barely receive any update signal because chain rule multiplies small sigmoid derivatives repeatedly.',
        missingPrerequisiteId: 'derivatives',
        missingPrerequisiteLabel: 'Derivatives & Chain Rule',
        wrongMentalModel: 'Each layer computes its gradient independently without earlier layers.',
        rightIntuition: 'Backprop = chain of multiplications from output back to input. Factors < 1 decay exponentially.',
        microLesson:
          'Socho whisper game: 10 log line mein khade hain aur har banda message 25% awaaz mein pass karta hai. 10th person tak awaaz 0.25¹⁰ (almost zero!) reh jaati hai. Isliye deep nets mein ReLU use karte hain!',
        miniExample: 'Sigmoid max derivative = 0.25 vs ReLU derivative = 1 (for x > 0) ⇒ gradient flows smoothly.',
      },
      {
        id: 'opt_weights',
        label: 'PyTorch/TensorFlow deletes early-layer weights to save memory.',
        knowledgeGapTitle: 'Separating memory management from calculus flow',
        knowledgeGapDetail:
          'All weights stay stored; the problem is strictly tiny multiplied gradients causing negligible weight updates.',
        missingPrerequisiteId: 'derivatives',
        missingPrerequisiteLabel: 'Derivatives & Chain Rule',
        wrongMentalModel: 'Missing updates mean missing weight storage.',
        rightIntuition: 'Weights exist, but Δw = lr × tiny_gradient ≈ 0 so early layers stop learning.',
        microLesson:
          'Weights delete nahi hote! Unhe milne wala gradient signal itna chhota (≈ 10⁻⁶) ho jata hai ki update `w = w − lr · grad` virtually zero rehta hai — isliye network freeze ho jata hai.',
        miniExample: 'Fixes: ReLU activation, residual/skip connections (ResNet), LayerNorm/BatchNorm.',
      },
    ],
    retestQuestion:
      'Quick check: Which architectural change MOST directly prevents vanishing gradients in deep networks?',
    retestOptions: [
      {
        id: 'rt_relu',
        label: 'Using ReLU activations and skip (residual) connections so gradient factor stays near 1.',
        isCorrect: true,
        explanation:
          'Spot on! ReLU avoids saturating derivatives < 0.25 and skip connections give gradients a clean highway.',
      },
      {
        id: 'rt_more_sig',
        label: 'Stacking 20 more sigmoid layers to give the model extra memory.',
        isCorrect: false,
        explanation:
          'More sigmoid layers multiply even more ≤ 0.25 terms together, making vanishing gradients exponentially worse.',
      },
    ],
  },
];

const sessions = new Map<string, AutopsySessionRecord>();

function matchBestCase(question: string, studentAnswer: string): AutopsyCase {
  const combined = `${question} ${studentAnswer}`.toLowerCase();
  let best = AUTOPSY_CASES[0];
  let bestScore = -1;

  for (const c of AUTOPSY_CASES) {
    let score = 0;
    for (const kw of c.keywords) {
      if (combined.includes(kw)) score += kw.includes(' ') ? 2.5 : 1.5;
    }
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

function serializeSession(s: AutopsySessionRecord) {
  return {
    id: s.id,
    case_id: s.caseId,
    subject: s.subject,
    concept_id: s.conceptId,
    concept_label: s.conceptLabel,
    question: s.question,
    student_answer: s.studentAnswer,
    stage: s.stage,
    misconception_headline: s.misconceptionHeadline,
    misconception_explanation: s.misconceptionExplanation,
    diagnostic_question: s.diagnosticQuestion,
    diagnostic_options: s.diagnosticOptions,
    selected_diagnostic_id: s.selectedDiagnosticId,
    gap_result: s.gapResult,
    retest_question: s.retestQuestion,
    retest_options: s.retestOptions,
    selected_retest_id: s.selectedRetestId,
    retest_outcome: s.retestOutcome,
    created_at: s.createdAt,
    updated_at: s.updatedAt,
  };
}

export function listAutopsyCases() {
  return AUTOPSY_CASES.map((c) => ({
    id: c.id,
    subject: c.subject,
    concept_id: c.conceptId,
    concept_label: c.conceptLabel,
    title: c.title,
    question: c.question,
    sample_wrong_answer: c.sampleWrongAnswer,
  }));
}

async function saveSession(session: AutopsySessionRecord): Promise<void> {
  return withDbFallback(
    async () => {
      await dbQuery(
        `INSERT INTO bb_autopsy_sessions
          (id, user_id, case_id, subject, concept_id, concept_label, question, student_answer, stage, payload, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12)
         ON CONFLICT (id)
         DO UPDATE SET
           stage = EXCLUDED.stage,
           payload = EXCLUDED.payload,
           updated_at = EXCLUDED.updated_at`,
        [
          session.id,
          session.userId,
          session.caseId,
          session.subject,
          session.conceptId,
          session.conceptLabel,
          session.question,
          session.studentAnswer,
          session.stage,
          JSON.stringify(session),
          session.createdAt,
          session.updatedAt,
        ],
      );
    },
    () => {
      sessions.set(session.id, session);
    },
  );
}

async function loadSession(
  sessionId: string,
  userId: string,
): Promise<AutopsySessionRecord | null> {
  return withDbFallback(
    async () => {
      const res = await dbQuery(
        `SELECT payload FROM bb_autopsy_sessions WHERE id = $1 AND user_id = $2`,
        [sessionId, userId],
      );
      if (res.rowCount === 0) return null;
      return res.rows[0].payload as AutopsySessionRecord;
    },
    () => {
      const existing = sessions.get(sessionId);
      if (!existing || existing.userId !== userId) return null;
      return existing;
    },
  );
}

export async function startAutopsySession(params: {
  userId: string;
  caseId?: string | null;
  question?: string | null;
  studentAnswer?: string | null;
}) {
  let targetCase = params.caseId
    ? AUTOPSY_CASES.find((c) => c.id === params.caseId)
    : undefined;

  const rawQ = (params.question ?? '').trim();
  const rawA = (params.studentAnswer ?? '').trim();

  if (!targetCase) {
    if (!rawQ && !rawA) {
      throw new Error('Provide a case_id or your question and attempted answer.');
    }
    targetCase = matchBestCase(rawQ, rawA);
  }

  const detectedSubj = rawQ ? classifySubjectDetailed(rawQ).subject : targetCase.subject;
  const now = new Date().toISOString();
  const session: AutopsySessionRecord = {
    id: randomUUID(),
    userId: params.userId,
    caseId: targetCase.id,
    subject: targetCase.subject || detectedSubj,
    conceptId: targetCase.conceptId,
    conceptLabel: targetCase.conceptLabel,
    question: rawQ || targetCase.question,
    studentAnswer: rawA || targetCase.sampleWrongAnswer,
    stage: 'diagnosed_misconception',
    misconceptionHeadline: targetCase.misconceptionHeadline,
    misconceptionExplanation: targetCase.misconceptionExplanation,
    diagnosticQuestion: targetCase.diagnosticQuestion,
    diagnosticOptions: targetCase.diagnosticOptions.map((o) => ({ id: o.id, label: o.label })),
    selectedDiagnosticId: null,
    gapResult: null,
    retestQuestion: null,
    retestOptions: null,
    selectedRetestId: null,
    retestOutcome: null,
    createdAt: now,
    updatedAt: now,
  };
  await saveSession(session);
  return serializeSession(session);
}

export async function submitDiagnosticChoice(params: {
  userId: string;
  sessionId: string;
  optionId: string;
}) {
  const session = await loadSession(params.sessionId, params.userId);
  if (!session) {
    throw new Error('Autopsy session not found.');
  }
  const targetCase = AUTOPSY_CASES.find((c) => c.id === session.caseId);
  if (!targetCase) throw new Error('Case definition missing.');

  const opt = targetCase.diagnosticOptions.find((o) => o.id === params.optionId);
  if (!opt) throw new Error('Invalid diagnostic option.');

  session.selectedDiagnosticId = opt.id;
  session.stage = 'gap_found';
  session.gapResult = {
    knowledge_gap_title: opt.knowledgeGapTitle,
    knowledge_gap_detail: opt.knowledgeGapDetail,
    missing_prerequisite_id: opt.missingPrerequisiteId,
    missing_prerequisite_label: opt.missingPrerequisiteLabel,
    wrong_mental_model: opt.wrongMentalModel,
    right_intuition: opt.rightIntuition,
    micro_lesson: opt.microLesson,
    mini_example: opt.miniExample,
  };
  session.retestQuestion = targetCase.retestQuestion;
  session.retestOptions = targetCase.retestOptions.map((o) => ({ id: o.id, label: o.label }));
  session.updatedAt = new Date().toISOString();

  await saveSession(session);

  // Log the detected misconception directly into Learning DNA
  try {
    await updateConceptOverride(params.userId, {
      conceptId: session.conceptId,
      status: 'misunderstood',
      mistake: opt.knowledgeGapTitle,
    });
  } catch {
    // Non-fatal if concept id is outside ontology
  }

  return serializeSession(session);
}

export async function submitRetestChoice(params: {
  userId: string;
  sessionId: string;
  optionId: string;
}) {
  const session = await loadSession(params.sessionId, params.userId);
  if (!session) {
    throw new Error('Autopsy session not found.');
  }
  const targetCase = AUTOPSY_CASES.find((c) => c.id === session.caseId);
  if (!targetCase) throw new Error('Case definition missing.');

  const opt = targetCase.retestOptions.find((o) => o.id === params.optionId);
  if (!opt) throw new Error('Invalid re-test option.');
  const correctOpt = targetCase.retestOptions.find((o) => o.isCorrect);

  session.selectedRetestId = opt.id;
  session.stage = opt.isCorrect ? 'resolved' : 'needs_review';
  session.updatedAt = new Date().toISOString();

  let dnaAction = 'Logged repeated mistake in Learning DNA for extra practice.';
  try {
    if (opt.isCorrect) {
      await updateConceptOverride(params.userId, {
        conceptId: session.conceptId,
        status: 'mastered',
        confidence: 82,
      });
      if (session.gapResult) {
        await updateConceptOverride(params.userId, {
          conceptId: session.gapResult.missing_prerequisite_id,
          status: 'learning',
          confidence: 68,
        });
      }
      dnaAction = `${session.conceptLabel} boosted to Mastered (82%) in Learning DNA.`;
    } else {
      await updateConceptOverride(params.userId, {
        conceptId: session.conceptId,
        status: 'misunderstood',
        confidence: 30,
        mistake: `Missed re-test on ${session.conceptLabel}`,
      });
    }
  } catch {
    // non-fatal
  }

  session.retestOutcome = {
    is_correct: opt.isCorrect,
    explanation: opt.explanation,
    correct_option_label: correctOpt?.label ?? '',
    dna_updated: true,
    dna_action: dnaAction,
  };

  await saveSession(session);
  return serializeSession(session);
}

export async function listAutopsyHistory(userId: string) {
  return withDbFallback(
    async () => {
      const res = await dbQuery(
        `SELECT payload
           FROM bb_autopsy_sessions
          WHERE user_id = $1
          ORDER BY updated_at DESC
          LIMIT 20`,
        [userId],
      );
      return res.rows.map((row) => serializeSession(row.payload as AutopsySessionRecord));
    },
    () =>
      Array.from(sessions.values())
        .filter((s) => s.userId === userId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 20)
        .map(serializeSession),
  );
}
