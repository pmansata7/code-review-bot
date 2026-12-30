# Review adjudication (false low / false high)

When a **PR risk review** disagrees with human judgment, label the pull request so we can grow golden evals and tune the rubric.

## Labels

| Label | Use when |
|-------|----------|
| `review-false-low` | The bot scored **low** (or approved) but merge would have been risky, or a blocker was missed. |
| `review-false-high` | The bot scored **> 95**, posted **REQUEST_CHANGES**, or blocked auto-ship for a change that was actually safe. Scores **≤ 95** do not block auto-merge on stack repos (see merge gate `PR_RISK_AUTO_MERGE_MAX_SCORE`). |

### Creating labels

This repo ships [`.github/labels.yml`](../.github/labels.yml) for importers that support label sync. Otherwise create the two labels manually in **GitHub → Issues → Labels**.

## What to do after labeling

1. Comment briefly: what signal the bot missed, or which evidence was noise.
2. Export labeled PRs periodically to the Project store under `internal/review-adjudication/`.
3. Turn confirmed misses into new rows under `evals/fixtures/golden/` with updated `answer-key.json`.

Review footers link here so authors know how to disagree constructively.