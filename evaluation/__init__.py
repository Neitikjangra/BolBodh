"""Evaluation framework for the Hinglish AI Learning Assistant.

This package holds the offline evaluation pipeline:

* :mod:`evaluation.metrics` - pure metric helpers (format adherence, term
  accuracy, latency percentiles, cost) with no dependencies beyond the stdlib.
* :mod:`evaluation.human_rubric` - the 1-5 human scoring rubric plus a loader
  for a human-scores CSV. Missing files return ``None`` (never fabricated).
* :mod:`evaluation.evaluate` - the runnable pipeline that drives the held-out
  set through the real prompt/router/validator and writes an artefact JSON.
* :mod:`evaluation.ablation` - compares prompt/checkpoint configurations on the
  same held-out questions.

Nothing in this package invents academic scores: metrics that require human or
feedback input are reported as ``None`` (``pending``) until real data exists.
"""

from __future__ import annotations

__all__ = ["metrics", "human_rubric"]
