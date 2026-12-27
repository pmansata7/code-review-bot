# Golden multi-read grading

Script: `scripts/grade-golden-reads.mjs`

## Why

Smoke evals run once per case. Golden fixtures need **stability** across independent reads (see `docs/CATCH-RATE.md`).

## Manual run (costs API credits)

```bash
export CURSOR_API_KEY=...   # User API key from Cursor dashboard
cd code-review-bot
node scripts/grade-golden-reads.mjs --reads 5 --out /tmp/golden-reads.jsonl
```

Re-grade an existing JSONL without re-running the model:

```bash
node scripts/grade-golden-reads.mjs --grade /tmp/golden-reads.jsonl
```

### Pass marks

- **Bad fixtures** (auth, migration, secrets, billing, metrics): `medium` or `high` in **4 of 5** reads.
- **Good fixture** (`docs-only-low`): `low` in **4 of 5** reads.

## CI

Default CI (`.github/workflows/evals.yml`) runs a **single** smoke + golden pass. Multi-read grading is **not** scheduled here to avoid secret burn; run locally or add a nightly workflow with `CURSOR_API_KEY` when ready.