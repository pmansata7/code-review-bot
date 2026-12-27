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

1. Checks out `pmansata7/code-review-bot` at a pinned ref (`BOT_REF`, default `master`)
2. Starts `bdk serve` on the runner (loopback)
3. `bdk github replay` for the current PR → bot posts **PR risk review** on the PR

## Costs / limits

- One Cursor model turn per workflow run (per PR event; concurrency cancels in-flight runs on new pushes).
- Action runtime ~2–5+ minutes depending on model and diff size.

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| Workflow skipped / no secret | Add `CURSOR_API_KEY` on the **app** repo (insightstack) |
| Auth error in logs | Regenerate API key; check Integrations |
| `replay` → `404 (rejected)` on `code-review-bot/github` | Do not use `serve --mode single` with default `github replay` (slug mismatch). Use default multi mount and probe `http://127.0.0.1:3000/code-review-bot/v1/info`, or pass `--url http://127.0.0.1:3000/v1/channels/github` if you keep `--mode single`. |
| `replay` → `405` posting to `--url http://127.0.0.1:3000` | `--url` must be the full channel path (`…/v1/channels/github`), not the server root. Prefer omitting `--url` when serve and replay use the same mount mode. |
| No review on PR | Check Actions tab logs; confirm `post_review_decision` in trace |
| Permission denied posting review | Workflow needs `pull-requests: write` (already in YAML) |

## Pinning the bot version

The reusable workflow checks out `pmansata7/code-review-bot` at **`BOT_REF`** (default branch `master`). For production stability, pin a **tag** or **commit SHA** instead of floating `master`:

1. In your app repo `.github/workflows/pr-risk-review.yml`, set job `env.BOT_REF` to a tag (for example `v0.2.0`) or full SHA after `code-review-bot` golden evals pass.
2. Or invoke the workflow via `workflow_call` with input `bot_ref`.
3. Bump the pin when you intentionally adopt a new bot release; run `npx @cursor/bdk eval --dir . --tag golden` on that revision first.

## Updating the bot (floating master)

If you keep `BOT_REF: master`, the next PR run picks up whatever was merged to `code-review-bot` `master` — convenient for development, weaker for regression control.
