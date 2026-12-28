"""Author the held-out evaluation set (200 unique questions).

Produces ``dataset/test/held_out_test.jsonl`` with **exactly 200 unique**
genuine conceptual study questions spread across every supported subject and all
three student levels. Each record is::

    {"id", "question", "subject", "level", "language", "expected_terms": [...]}

No answers are stored here: the held-out set is used only to *evaluate* answers
produced by the pipeline.

The questions are persisted below as a structured Python data bank so the file
is fully reproducible. They are deliberately:

* **genuine** conceptual doubts (theory / "why" / "difference between" / applied
  reasoning) - never random filler;
* **distinct** from ``ai/few_shot_examples.py`` so evaluation is not contaminated
  by the prompt-builder's style examples.

The script asserts ``len == 200`` and uniqueness; if it ever cannot reach 200 it
prints the shortfall and exits non-zero rather than padding with filler.

Usage::

    python scripts/make_eval_dataset.py --help
    python scripts/make_eval_dataset.py                 # writes the JSONL
    python scripts/make_eval_dataset.py --dry-run       # build + validate only
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Dict, List, Tuple

# Allow running as a bare script from the repo root.
ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from ai.few_shot_examples import FEW_SHOT_EXAMPLES  # noqa: E402
from ai.language_detector import detect_language  # noqa: E402
from backend.core.constants import STUDENT_LEVELS, SUBJECTS  # noqa: E402

TARGET_SIZE = 200
_DEFAULT_OUT_FALLBACK = "dataset/test/held_out_test.jsonl"


def _default_out() -> str:
    """Resolve the default output path from settings, falling back gracefully.

    The ``settings`` object is the single source of truth for
    ``eval_dataset_path``; the fallback only exists so this authoring script can
    still be inspected/run (e.g. ``--help``) in a minimal environment where the
    optional settings dependencies are not installed.
    """
    try:
        from backend.core.config import settings

        return settings.eval_dataset_path
    except Exception:
        return _DEFAULT_OUT_FALLBACK


_PUNCT_RE = re.compile(r"[^a-z0-9\s]+")
_WS_RE = re.compile(r"\s+")

# Subject -> Level -> list of (question, expected_terms).
# Layout: 8 subjects x 25 questions (8 Beginner / 8 Intermediate / 9 Exam) = 200.
_QUESTION_BANK: Dict[str, Dict[str, List[Tuple[str, List[str]]]]] = {
    "Machine Learning": {
        "Beginner": [
            ("Supervised aur unsupervised learning mein basic difference kya hai?", ["supervised", "unsupervised", "labels"]),
            ("Classification aur regression mein farq kya hai? ek example ke saath batao.", ["classification", "regression"]),
            ("Training data aur test data ko alag-alag kyun rakhte hain?", ["training data", "test data", "generalization"]),
            ("Decision tree kya hota hai? simple example do.", ["decision tree", "split"]),
            ("KNN algorithm naya data point kaise predict karta hai?", ["KNN", "neighbors", "distance"]),
            ("Machine learning mein feature aur label ka matlab kya hai?", ["feature", "label"]),
            ("Model ko train karna technically kya hota hai?", ["training", "parameters"]),
            ("Linear regression kis type ki problems solve karta hai?", ["linear regression", "continuous"]),
        ],
        "Intermediate": [
            ("Cross-validation kyun use karte hain?", ["cross-validation", "overfitting"]),
            ("Bias-variance tradeoff ko simple words mein samjhao.", ["bias", "variance", "tradeoff"]),
            ("Precision aur recall mein kya difference hai?", ["precision", "recall"]),
            ("Random forest decision tree se better kyun maana jata hai?", ["random forest", "ensemble"]),
            ("Regularization model ko overfitting se kaise bachata hai?", ["regularization", "overfitting"]),
            ("Confusion matrix se hum kaunsi information nikalte hain?", ["confusion matrix", "true positive", "false positive"]),
            ("Feature engineering kya hoti hai aur kyun important hai?", ["feature engineering"]),
            ("ROC-AUC curve ko kaise interpret karte hain?", ["ROC", "AUC"]),
        ],
        "Exam Revision": [
            ("Gradient Descent ke main types batao aur unka difference likho.", ["gradient descent", "batch", "stochastic"]),
            ("Overfitting detect karne ke teen tarike likho.", ["overfitting", "validation"]),
            ("F1 score kab use karna chahiye?", ["F1 score", "precision", "recall"]),
            ("Supervised learning ke chaar common algorithms ke naam likho.", ["supervised learning", "regression", "classification"]),
            ("Model evaluation mein accuracy kab misleading hoti hai?", ["accuracy", "imbalanced"]),
            ("Underfitting ke main causes kya hote hain?", ["underfitting", "capacity"]),
            ("Ensemble methods ka core idea exam ke liye likho.", ["ensemble", "bagging", "boosting"]),
            ("K-means clustering kaise kaam karta hai?", ["K-means", "centroid", "cluster"]),
            ("Train-validation-test split ka typical ratio aur uska reason batao.", ["validation", "split"]),
        ],
    },
    "Deep Learning": {
        "Beginner": [
            ("Perceptron kya hota hai? ek line mein batao.", ["perceptron", "weights"]),
            ("Activation function ka main kaam kya hai?", ["activation function", "nonlinear"]),
            ("Epoch aur batch size mein kya difference hai?", ["epoch", "batch size"]),
            ("Deep learning ko simple machine learning se alag kya banata hai?", ["deep learning", "layers"]),
            ("Ek neuron apne input ko kaise process karta hai?", ["weight", "bias", "activation"]),
            ("CNN generally kis type ke data ke liye use hota hai?", ["CNN", "image"]),
            ("RNN kis tarah ke data ke liye suitable hota hai?", ["RNN", "sequence"]),
            ("Hidden layer ka kya kaam hota hai?", ["hidden layer"]),
        ],
        "Intermediate": [
            ("Backpropagation step-by-step kaise kaam karta hai?", ["backpropagation", "gradient"]),
            ("ReLU activation ke fayde aur nuksan batao.", ["ReLU", "vanishing gradient"]),
            ("Dropout regularization overfitting kaise rokta hai?", ["dropout", "overfitting"]),
            ("Convolution layer mein filter (kernel) ka role kya hai?", ["convolution", "filter", "kernel"]),
            ("Max pooling kya karta hai aur kyun use karte hain?", ["pooling", "downsampling"]),
            ("LSTM simple RNN se better kyun hota hai long sequences ke liye?", ["LSTM", "memory"]),
            ("Vanishing gradient problem ko samjhao.", ["vanishing gradient"]),
            ("Softmax function kahan aur kyun use hota hai?", ["softmax", "probability"]),
        ],
        "Exam Revision": [
            ("Transformer architecture ke main components likho.", ["transformer", "attention", "encoder"]),
            ("Self-attention mechanism exam ke liye explain karo.", ["self-attention", "query", "key"]),
            ("Common gradient descent optimizers ke teen naam likho.", ["optimizer", "SGD", "Adam"]),
            ("Batch normalization ka purpose kya hai?", ["batch normalization", "training"]),
            ("Word embeddings NLP mein kyun zaroori hain?", ["embedding", "vector"]),
            ("GAN ke generator aur discriminator ka kaam likho.", ["GAN", "generator", "discriminator"]),
            ("Sigmoid aur tanh activation ko compare karo.", ["sigmoid", "tanh"]),
            ("Transfer learning deep learning mein kya hai?", ["transfer learning", "pretrained"]),
            ("Learning rate schedulers kyun use karte hain?", ["learning rate", "scheduler"]),
        ],
    },
    "Statistics": {
        "Beginner": [
            ("Mean, median aur mode mein difference simple words mein batao.", ["mean", "median", "mode"]),
            ("Population aur sample mein kya farq hota hai?", ["population", "sample"]),
            ("Probability ka basic definition kya hai?", ["probability", "outcome"]),
            ("Normal distribution kaisi dikhti hai?", ["normal distribution", "bell"]),
            ("Random variable kya hota hai?", ["random variable"]),
            ("Correlation actually kya batata hai?", ["correlation"]),
            ("Independent events ka matlab kya hai?", ["independent", "probability"]),
            ("Histogram data ke baare mein kya dikhata hai?", ["histogram", "distribution"]),
        ],
        "Intermediate": [
            ("Bayes theorem ko ek example ke saath samjhao.", ["Bayes", "prior", "posterior"]),
            ("Hypothesis testing ke main steps batao.", ["hypothesis testing", "null hypothesis"]),
            ("Type I aur Type II error mein difference batao.", ["type I error", "type II error"]),
            ("Confidence interval kya represent karta hai?", ["confidence interval"]),
            ("Sampling bias kya hota hai?", ["sampling bias"]),
            ("Covariance aur correlation mein farq batao.", ["covariance", "correlation"]),
            ("Central Limit Theorem ko simple words mein samjhao.", ["central limit theorem"]),
            ("Z-score kya measure karta hai?", ["z-score", "standard deviation"]),
        ],
        "Exam Revision": [
            ("Skewness aur kurtosis exam ke liye define karo.", ["skewness", "kurtosis"]),
            ("Null hypothesis aur alternative hypothesis ka notation likho.", ["null hypothesis", "alternative hypothesis"]),
            ("P-value aur significance level (alpha) ka relationship likho.", ["p-value", "alpha"]),
            ("Binomial distribution ke parameters likho.", ["binomial distribution", "trials"]),
            ("Two-sample t-test kab use karte hain?", ["t-test", "means"]),
            ("Correlation coefficient ka range aur meaning likho.", ["correlation coefficient", "range"]),
            ("Standard error ka meaning likho.", ["standard error"]),
            ("Chi-square test kahan apply hota hai?", ["chi-square", "categorical"]),
            ("Poisson distribution kis type ke events ke liye use hota hai?", ["Poisson", "rate"]),
        ],
    },
    "Python for Data Science": {
        "Beginner": [
            ("Python mein list aur tuple mein difference kya hai?", ["list", "tuple", "mutable"]),
            ("Pandas Series aur DataFrame mein farq batao.", ["Series", "DataFrame", "Pandas"]),
            ("NumPy array list se kaise better hota hai?", ["NumPy", "array", "vectorization"]),
            ("DataFrame mein missing values kaise dhoondhte hain?", ["isnull", "NaN"]),
            ("Python mein lambda function kya hota hai?", ["lambda"]),
            ("read_csv() function kya karta hai?", ["read_csv", "Pandas"]),
            ("Python dictionary kya store karta hai?", ["dictionary", "key"]),
            ("Pandas mein head() aur tail() ka kaam kya hai?", ["head", "tail"]),
        ],
        "Intermediate": [
            ("Pandas mein merge() aur concat() mein difference batao.", ["merge", "concat"]),
            ("apply() function DataFrame par kaise kaam karta hai?", ["apply", "function"]),
            ("Matplotlib mein subplots kaise banate hain?", ["Matplotlib", "subplot"]),
            ("Boolean indexing Pandas mein kaise use karte hain?", ["boolean", "indexing"]),
            ("Pandas mein pivot_table kya karta hai?", ["pivot_table", "aggregation"]),
            ("NumPy broadcasting ka matlab kya hai?", ["broadcasting", "NumPy"]),
            ("DataFrame mein duplicate rows kaise hataate hain?", ["duplicated", "drop_duplicates"]),
            ("Pandas mein loc aur iloc mein kya difference hai?", ["loc", "iloc"]),
        ],
        "Exam Revision": [
            ("Pandas mein groupby aur aggregate ka typical workflow likho.", ["groupby", "aggregate"]),
            ("Seaborn matplotlib se kaise different hai?", ["Seaborn", "Matplotlib"]),
            ("DataFrame mein astype() ka use likho.", ["astype", "dtype"]),
            ("merge ke common join types likho.", ["join", "merge"]),
            ("fillna() aur dropna() mein difference likho.", ["fillna", "dropna"]),
            ("NumPy mein reshape() ka kaam kya hai?", ["reshape", "dimension"]),
            ("Chained indexing kab problem create karta hai?", ["chained indexing", "SettingWithCopyWarning"]),
            ("Pandas mein value_counts() kya deta hai?", ["value_counts", "frequency"]),
            ("Efficient Pandas code likhne ke do tips likho.", ["vectorization", "Pandas"]),
        ],
    },
    "SQL": {
        "Beginner": [
            ("SELECT aur WHERE clause ka kaam batao.", ["SELECT", "WHERE"]),
            ("Primary key aur foreign key mein difference batao.", ["primary key", "foreign key"]),
            ("SQL mein DISTINCT kya karta hai?", ["DISTINCT"]),
            ("INNER JOIN kaise rows match karta hai?", ["INNER JOIN", "matching"]),
            ("ORDER BY ka use kaise karte hain?", ["ORDER BY", "sort"]),
            ("SQL mein NULL ka matlab kya hota hai?", ["NULL"]),
            ("INSERT statement kya karta hai?", ["INSERT", "row"]),
            ("LIKE operator kya karta hai?", ["LIKE", "pattern"]),
        ],
        "Intermediate": [
            ("GROUP BY aur HAVING ka relationship batao.", ["GROUP BY", "HAVING"]),
            ("LEFT JOIN aur RIGHT JOIN mein difference batao.", ["LEFT JOIN", "RIGHT JOIN"]),
            ("Subquery kya hoti hai? ek example do.", ["subquery"]),
            ("SQL ke main aggregate functions ke naam batao.", ["COUNT", "SUM", "AVG"]),
            ("UNION aur UNION ALL mein farq batao.", ["UNION", "UNION ALL"]),
            ("Database index query ko kaise fast karta hai?", ["index", "performance"]),
            ("SQL mein CASE statement kaise use hota hai?", ["CASE", "condition"]),
            ("SQL mein date functions ka ek example do.", ["date", "function"]),
        ],
        "Exam Revision": [
            ("INNER, LEFT, RIGHT aur FULL JOIN ka result likho.", ["INNER", "LEFT", "FULL"]),
            ("CTE (WITH clause) kya hai aur kyun use karte hain?", ["CTE", "WITH"]),
            ("Normalization ke 1NF, 2NF aur 3NF briefly likho.", ["normalization", "1NF", "2NF"]),
            ("Transaction aur ACID properties likho.", ["transaction", "ACID"]),
            ("Window function ROW_NUMBER() ka use likho.", ["ROW_NUMBER", "window"]),
            ("WHERE aur HAVING mein exact difference likho.", ["WHERE", "HAVING"]),
            ("DELETE, TRUNCATE aur DROP mein difference likho.", ["DELETE", "TRUNCATE", "DROP"]),
            ("Correlated subquery kya hoti hai?", ["correlated subquery"]),
            ("SQL clauses ka execution order likho.", ["FROM", "WHERE", "GROUP BY"]),
        ],
    },
    "Artificial Intelligence": {
        "Beginner": [
            ("AI aur Machine Learning mein kya difference hai?", ["Artificial Intelligence", "Machine Learning"]),
            ("Intelligent agent kya hota hai?", ["agent", "environment"]),
            ("Search problem ke basic components kya hote hain?", ["search", "state", "goal"]),
            ("Heuristic function kya hota hai?", ["heuristic"]),
            ("BFS aur DFS mein difference batao.", ["BFS", "DFS"]),
            ("Expert system kya hota hai?", ["expert system", "rules"]),
            ("AI mein state space kya hota hai?", ["state space"]),
            ("AI mein perception ka kya role hai?", ["perception", "sensor"]),
        ],
        "Intermediate": [
            ("Knowledge representation ke common methods batao.", ["knowledge representation", "logic"]),
            ("Minimax algorithm games mein kaise kaam karta hai?", ["Minimax", "game tree"]),
            ("Alpha-beta pruning kya improve karta hai?", ["alpha-beta pruning"]),
            ("Forward chaining aur backward chaining mein difference batao.", ["forward chaining", "backward chaining"]),
            ("A* search ki admissibility condition kya hai?", ["A*", "admissible"]),
            ("Propositional logic aur predicate logic mein farq batao.", ["propositional logic", "predicate logic"]),
            ("Local search algorithms kya hain? ek example do.", ["local search", "hill climbing"]),
            ("Constraint satisfaction problem ka ek example do.", ["constraint satisfaction"]),
        ],
        "Exam Revision": [
            ("Uninformed aur informed search exam ke liye compare karo.", ["uninformed", "informed"]),
            ("Inference rules ka ek example likho.", ["Modus Ponens", "inference"]),
            ("Greedy best-first search ki limitation likho.", ["greedy", "heuristic"]),
            ("Planning problem ke components likho.", ["planning", "action"]),
            ("First-order logic ke quantifiers likho.", ["universal quantifier", "existential quantifier"]),
            ("Turing test kya measure karta hai?", ["Turing test", "intelligence"]),
            ("Agent ke types likho.", ["reflex agent", "model-based"]),
            ("Adversarial search kya hai?", ["adversarial search", "two-player"]),
            ("Utility function AI decision making mein kya karta hai?", ["utility function", "decision"]),
        ],
    },
    "Data Science": {
        "Beginner": [
            ("Data Science ke main steps batao.", ["Data Science"]),
            ("EDA ka full form aur purpose batao.", ["EDA", "exploratory"]),
            ("Data cleaning kya hoti hai?", ["data cleaning", "missing"]),
            ("Outlier kya hota hai? ek example do.", ["outlier"]),
            ("Data visualization kyun important hai?", ["visualization", "insight"]),
            ("Structured aur unstructured data mein difference batao.", ["structured", "unstructured"]),
            ("Dataset mein rows aur columns ka matlab kya hai?", ["rows", "columns"]),
            ("Data wrangling kya hoti hai?", ["data wrangling", "cleaning"]),
        ],
        "Intermediate": [
            ("Missing values handle karne ke tarike batao.", ["imputation", "missing"]),
            ("Feature selection aur feature extraction mein difference batao.", ["feature selection", "feature extraction"]),
            ("Outlier detection ke methods batao.", ["IQR", "z-score"]),
            ("Data leakage kya hota hai aur kaise rokein?", ["data leakage", "train"]),
            ("Correlation matrix EDA mein kaise help karta hai?", ["correlation matrix", "EDA"]),
            ("Min-max scaling aur standardization mein farq batao.", ["min-max", "standardization"]),
            ("Pipelines data science mein kyun use karte hain?", ["pipeline", "reproducible"]),
            ("Imbalanced dataset ko kaise handle karte hain?", ["imbalanced", "resampling"]),
        ],
        "Exam Revision": [
            ("ETL aur ELT mein difference likho.", ["ETL", "ELT"]),
            ("Train-test data leakage avoid karne ke teen steps likho.", ["leakage", "fit"]),
            ("Data profiling kya hai? exam point of view se likho.", ["data profiling"]),
            ("CRISP-DM ke phases likho.", ["CRISP-DM", "phases"]),
            ("High-cardinality categorical feature ko kaise handle karoge?", ["cardinality", "encoding"]),
            ("Dimensionality reduction ke do benefits likho.", ["dimensionality reduction", "PCA"]),
            ("Data versioning ML projects mein kyun zaroori hai?", ["data versioning", "reproducibility"]),
            ("Skewed distribution ko transform karne ka ek tarika likho.", ["skew", "log"]),
            ("Model deployment ke baad data drift kya hai?", ["data drift", "monitoring"]),
        ],
    },
    "Other": {
        "Beginner": [
            ("Algorithm aur program mein difference batao.", ["algorithm", "program"]),
            ("Time complexity ka simple matlab batao.", ["time complexity", "Big O"]),
            ("Stack aur queue mein difference batao.", ["stack", "queue"]),
            ("Big-O notation kya batati hai?", ["Big-O"]),
            ("Compiler aur interpreter mein farq batao.", ["compiler", "interpreter"]),
            ("API kya hota hai simple words mein?", ["API"]),
            ("Binary search kaise kaam karta hai?", ["binary search", "sorted"]),
            ("Git kya hai aur kyun use karte hain?", ["Git", "version control"]),
        ],
        "Intermediate": [
            ("Recursion mein base case ki kya importance hai?", ["recursion", "base case"]),
            ("Linked list array se kaise different hai?", ["linked list", "array"]),
            ("Hash table average O(1) lookup kaise achieve karta hai?", ["hash table", "collision"]),
            ("Object-oriented programming ke chaar pillars batao.", ["encapsulation", "inheritance", "polymorphism", "abstraction"]),
            ("Process aur thread mein difference batao.", ["process", "thread"]),
            ("REST API ke common HTTP methods batao.", ["GET", "POST", "REST"]),
            ("Merge sort aur quick sort ko time complexity ke saath compare karo.", ["merge sort", "quick sort"]),
            ("Operating system mein deadlock kya hota hai?", ["deadlock", "mutual exclusion"]),
        ],
        "Exam Revision": [
            ("DBMS normalization ke forms ka summary likho.", ["normalization", "3NF"]),
            ("OSI model ki seven layers likho.", ["OSI", "layer"]),
            ("TCP aur UDP mein difference likho.", ["TCP", "UDP"]),
            ("Overfitting aur underfitting exam ke liye compare karo.", ["overfitting", "underfitting"]),
            ("Supervised, unsupervised aur reinforcement learning compare karo.", ["reinforcement learning", "supervised"]),
            ("Dynamic programming ka core idea likho.", ["dynamic programming", "memoization"]),
            ("Cache memory kyun fast hoti hai? likho.", ["cache", "latency"]),
            ("Primary key aur unique key mein difference likho.", ["primary key", "unique key"]),
            ("AI ethics ke teen concerns likho.", ["ethics", "bias", "privacy"]),
        ],
    },
}


def normalize_question(text: str) -> str:
    """Return a comparison key for duplicate detection."""
    lowered = _WS_RE.sub(" ", str(text or "")).strip().lower()
    return _PUNCT_RE.sub("", lowered).strip()


def build_records() -> List[dict]:
    """Build the 200 held-out records from the data bank."""
    records: List[dict] = []
    counter = 0
    for subject in SUBJECTS:
        levels = _QUESTION_BANK.get(subject, {})
        for level in STUDENT_LEVELS:
            for question, terms in levels.get(level, []):
                counter += 1
                records.append(
                    {
                        "id": f"heldout-{counter:03d}",
                        "question": question,
                        "subject": subject,
                        "level": level,
                        "language": detect_language(question).value,
                        "expected_terms": list(terms),
                    }
                )
    return records


def validate_records(records: List[dict]) -> List[str]:
    """Return a list of validation problems (empty means valid)."""
    problems: List[str] = []
    if len(records) != TARGET_SIZE:
        problems.append(
            f"expected exactly {TARGET_SIZE} questions but built {len(records)}."
        )

    keys = [normalize_question(r["question"]) for r in records]
    if len(set(keys)) != len(keys):
        problems.append("duplicate questions found within the held-out set.")

    few_shot_keys = {normalize_question(e["question"]) for e in FEW_SHOT_EXAMPLES}
    overlap = sorted(set(keys) & few_shot_keys)
    if overlap:
        problems.append(
            "questions overlap with ai/few_shot_examples.py: " + ", ".join(overlap)
        )

    seen_subjects = {r["subject"] for r in records}
    missing_subjects = [s for s in SUBJECTS if s not in seen_subjects]
    if missing_subjects:
        problems.append("missing subjects: " + ", ".join(missing_subjects))

    seen_levels = {r["level"] for r in records}
    missing_levels = [lvl for lvl in STUDENT_LEVELS if lvl not in seen_levels]
    if missing_levels:
        problems.append("missing levels: " + ", ".join(missing_levels))

    for record in records:
        if not record.get("expected_terms"):
            problems.append(f"record {record['id']} has no expected_terms.")
            break

    return problems


def parse_args(argv: List[str] | None = None) -> argparse.Namespace:
    """Parse command-line arguments."""
    parser = argparse.ArgumentParser(
        description="Author the 200-question held-out evaluation set."
    )
    parser.add_argument(
        "--out",
        default=_default_out(),
        help="Output JSONL path (default: settings.eval_dataset_path).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Build and validate only; do not write the file.",
    )
    return parser.parse_args(argv)


def main(argv: List[str] | None = None) -> int:
    """Entry point. Returns a process exit code."""
    args = parse_args(argv)
    records = build_records()

    problems = validate_records(records)
    if problems:
        print("ERROR: held-out dataset validation failed:", file=sys.stderr)
        for problem in problems:
            print(f"  - {problem}", file=sys.stderr)
        return 1

    # Hard guarantees (defence in depth, matches the product requirement).
    assert len(records) == TARGET_SIZE, "held-out set must contain 200 questions"
    assert len({normalize_question(r["question"]) for r in records}) == TARGET_SIZE

    if args.dry_run:
        print(f"dry-run: built and validated {len(records)} unique questions.")
        return 0

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8") as handle:
        for record in records:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")

    print(f"wrote {len(records)} unique questions to {out_path}")
    by_subject: Dict[str, int] = {}
    by_level: Dict[str, int] = {}
    by_language: Dict[str, int] = {}
    for record in records:
        by_subject[record["subject"]] = by_subject.get(record["subject"], 0) + 1
        by_level[record["level"]] = by_level.get(record["level"], 0) + 1
        by_language[record["language"]] = by_language.get(record["language"], 0) + 1
    print(f"by subject : {dict(sorted(by_subject.items()))}")
    print(f"by level   : {dict(sorted(by_level.items()))}")
    print(f"by language: {dict(sorted(by_language.items()))}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
