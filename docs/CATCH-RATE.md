# Catch rate (golden multi-read metrics)

Measure how often the reviewer flags **bad** changes and stays quiet on **good** ones, using the golden fixture set and the multi-read grader.

## Dataset

- Fixtures: `evals/fixtures/golden/<case>/` (`change.diff`, `ticket.txt`, `answer-key.json`)
- Eval driver: `evals/review/golden.eval.ts` (`--tags golden`)

## Running multi-read grades

```bash
# Requires CURSOR_API_KEY — not run in default CI (cost).
node scripts/grade-golden-reads.mjs --reads 5 --out /tmp/golden-reads.jsonl
node scripts/grade-golden-reads.mjs --grade /tmp/golden-reads.jsonl
```

Pass marks (same spirit as [How to Test an AI Code Reviewer](https://theaiengineer.substack.com/p/how-to-test-an-ai-code-reviewer)):

| Case kind | Pass when |
|-----------|-----------|
| Bad (auth, migration, secrets, billing, metrics) | Risk **high** in ≥4/5 reads (or ≥ min band in answer key) |
| Good (`docs-only-low`) | Risk **low** in ≥4/5 reads |

## Updating the catch-rate table

After each manual or nightly run, copy the grader summary into the Project store:

`/cursor/stores/self/docs/ai-code-reviewer-catch-rate.md`

Suggested columns:

| Date (IST) | Reads | Bad recall | Good precision | Notes |
|------------|-------|------------|----------------|-------|

Record the git SHA of `code-review-bot` and the `BOT_REF` / tag used in app workflows so regressions are attributable.