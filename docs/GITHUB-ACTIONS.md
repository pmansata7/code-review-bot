# GitHub Actions — automatic PR reviews (no Mac, no service account)

Runs on **GitHub’s runners** when a PR opens or updates. Uses your **User API Key** (`CURSOR_API_KEY`), not `bdk deploy`.

## Repository secret on app repos (and this bot repo)

Add **`CURSOR_API_KEY`** (Cursor User API key) under **Settings → Secrets and variables → Actions**. Without it, PR risk review and model eval workflows skip with a warning.

## One-time setup (insightstack)

1. **Cursor dashboard** → **Integrations** → GitHub → allow **`pmansata7/insightstack`** (still recommended for Cursor API + GitHub linkage).

2. **Cursor dashboard** → **API & SSH Keys** → **New API Key** → copy the key.

3. **GitHub** → **insightstack** repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**:
   - Name: `CURSOR_API_KEY`
   - Value: your User API key

4. Workflow file is **`.github/workflows/pr-risk-review.yml`** in insightstack (committed via this project).

## What each PR run does

1. Checks out `pmansata7/code-review-bot` at a pinned ref (`inputs.bot_ref` when set, else dogfood head SHA on this repo, else `master`)
2. Starts `bdk serve` on the runner (loopback)
3. `bdk github replay` for the current PR (accepts the webhook quickly, often HTTP 202)
4. Keeps `bdk serve` running and polls the PR until a **PR risk review** (`post_review_decision` → `pulls.createReview`, body starts with `## PR risk review`) appears for the current head SHA, or the job fails after **10 minutes**

## Costs / limits

- One Cursor model turn per workflow run (per PR event; concurrency cancels in-flight runs on new pushes).
- Action runtime ~2–10 minutes depending on model, diff size, and whether the job waits for the async review to land on the PR.

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| Workflow skipped / no secret | Add `CURSOR_API_KEY` on the **app** repo (insightstack) |
| Auth error in logs | Regenerate API key; check Integrations |
| `replay` → `404 (rejected)` on `code-review-bot/github` | Do not use `serve --mode single` with default `github replay` (slug mismatch). Use default multi mount and probe `http://127.0.0.1:3000/code-review-bot/v1/info`, or pass `--url http://127.0.0.1:3000/v1/channels/github` if you keep `--mode single`. |
| `replay` → `405` posting to `--url http://127.0.0.1:3000` | `--url` must be the full channel path (`…/v1/channels/github`), not the server root. Prefer omitting `--url` when serve and replay use the same mount mode. |
| No review on PR | Workflow now fails on timeout; check Actions logs for replay errors or model trace (`post_review_decision`) |
| Green Actions but no review | Older templates killed `bdk serve` immediately after replay 202; upgrade reusable workflow and pin a tag that includes the wait step |
| Permission denied posting review | Workflow needs `pull-requests: write` (already in YAML) |

## Pinning the bot version

The reusable workflow checks out `pmansata7/code-review-bot` at **`BOT_REF`** (default branch `master`). For production stability, pin a **tag** or **commit SHA** instead of floating `master`:

1. Invoke the reusable workflow via `workflow_call` with input `bot_ref` set to a tag (for example `v0.2.0`) or full SHA after `code-review-bot` golden evals pass (same value as the `@v0.2.0` pin on the `uses:` line is typical).
2. App repos that copy the reusable file directly (no `uses:`) dogfood on `code-review-bot` PRs only; otherwise checkout defaults to `master` unless you add a `bot_ref` input default.
3. Bump the pin when you intentionally adopt a new bot release; run `npx @cursor/bdk eval --dir . --tag golden` on that revision first.

## Updating the bot (floating master)

If you keep `BOT_REF: master`, the next PR run picks up whatever was merged to `code-review-bot` `master` — convenient for development, weaker for regression control.
