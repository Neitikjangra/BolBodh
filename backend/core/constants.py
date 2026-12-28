"""Domain constants shared across the backend and AI layers.

These values are the single source of truth for supported subjects, student
levels, response modes and the technical vocabulary that must be preserved in
English regardless of the surrounding Hinglish.
"""

from __future__ import annotations

from enum import Enum
from typing import List


class Subject(str, Enum):
    """Subjects a student can select."""

    MACHINE_LEARNING = "Machine Learning"
    DEEP_LEARNING = "Deep Learning"
    STATISTICS = "Statistics"
    PYTHON_FOR_DS = "Python for Data Science"
    SQL = "SQL"
    ARTIFICIAL_INTELLIGENCE = "Artificial Intelligence"
    DATA_SCIENCE = "Data Science"
    OTHER = "Other"


class StudentLevel(str, Enum):
    """Student knowledge levels that change response complexity."""

    BEGINNER = "Beginner"
    INTERMEDIATE = "Intermediate"
    EXAM_REVISION = "Exam Revision"


class ModelMode(str, Enum):
    """How an answer was produced. Always surfaced to the student."""

    LIVE = "live"            # hosted base LLM, live response
    FINETUNED = "finetuned"  # fine-tuned checkpoint
    SEED = "seed"            # offline deterministic fallback (never "live")


class Language(str, Enum):
    """Detected language of the student's question."""

    ENGLISH = "English"
    HINDI = "Hindi"
    HINGLISH = "Hinglish"
    MIXED = "Mixed"


class FeedbackType(str, Enum):
    """Feedback actions a student can take on an answer."""

    THUMBS_UP = "thumbs_up"
    THUMBS_DOWN = "thumbs_down"
    EXPLAIN_MORE = "explain_more"
    MORE_EXAMPLE = "more_example"


SUBJECTS: List[str] = [subject.value for subject in Subject]
STUDENT_LEVELS: List[str] = [level.value for level in StudentLevel]

# The four mandatory sections of every learning answer, in order.
ANSWER_SECTIONS: List[str] = [
    "explanation",
    "example",
    "common_mistake",
    "practice_question",
]

# Human-readable section headings used by the prompt builder and validator.
SECTION_HEADINGS: dict[str, str] = {
    "explanation": "Simple Hinglish Explanation",
    "example": "One Practical Example",
    "common_mistake": "One Common Mistake",
    "practice_question": "One Practice Question",
}

# Established technical terms that must remain in English.
PROTECTED_TERMS: List[str] = [
    "Gradient Descent",
    "Learning Rate",
    "Overfitting",
    "Underfitting",
    "Loss Function",
    "Neural Network",
    "Backpropagation",
    "Regression",
    "Classification",
    "Probability",
    "Standard Deviation",
    "Bias",
    "Variance",
    "Epoch",
    "Batch Size",
    "Activation Function",
    "Confusion Matrix",
    "Precision",
    "Recall",
    "F1 Score",
    "Regularization",
    "Dropout",
    "Convolution",
    "Pooling",
    "Transformer",
    "Attention",
    "Embedding",
    "Normalization",
    "Mean",
    "Median",
    "Mode",
    "Variance Inflation Factor",
    "Hypothesis Testing",
    "Null Hypothesis",
    "P-value",
    "Correlation",
    "Covariance",
    "DataFrame",
    "NumPy",
    "Pandas",
    "JOIN",
    "GROUP BY",
    "Primary Key",
    "Foreign Key",
    "Index",
]

# Subjects for which we can cheaply detect intent from keywords.
SUBJECT_KEYWORDS: dict[str, List[str]] = {
    Subject.MACHINE_LEARNING.value: [
        "overfitting", "underfitting", "regression", "classification",
        "gradient descent", "learning rate", "supervised", "unsupervised",
        "svm", "decision tree", "random forest", "cross validation",
        "loss function", "feature", "label", "training", "knn",
    ],
    Subject.DEEP_LEARNING.value: [
        "neural network", "cnn", "rnn", "lstm", "transformer", "backpropagation",
        "activation", "relu", "sigmoid", "softmax", "dropout", "epoch",
        "batch", "convolution", "pooling", "attention", "embedding", "gan",
    ],
    Subject.STATISTICS.value: [
        "mean", "median", "mode", "standard deviation", "variance",
        "probability", "distribution", "hypothesis", "p-value", "correlation",
        "covariance", "bayes", "normal distribution", "sampling",
    ],
    Subject.PYTHON_FOR_DS.value: [
        "python", "pandas", "numpy", "dataframe", "list", "dict", "lambda",
        "matplotlib", "seaborn", "series", "index", "apply", "groupby",
    ],
    Subject.SQL.value: [
        "sql", "select", "join", "where", "group by", "order by", "primary key",
        "foreign key", "index", "having", "subquery", "cte", "transaction",
    ],
    Subject.ARTIFICIAL_INTELLIGENCE.value: [
        "artificial intelligence", "search", "heuristic", "agent", "logic",
        "knowledge representation", "minimax", "a*", "reasoning", "expert system",
    ],
    Subject.DATA_SCIENCE.value: [
        "data science", "eda", "feature engineering", "pipeline", "etl",
        "visualization", "cleaning", "wrangling", "outlier", "scaling",
    ],
}
