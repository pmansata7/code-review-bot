# Changelog

## v0.2.2

- **Breaking policy:** `post_review_decision` requests changes only when **score > 95** or blockers are present (replaces `high` band + score ≥ 65).
- Document auto-ship threshold in `pr-review` skill and [ADJUDICATION.md](./docs/ADJUDICATION.md).

## v0.2.1

- Reusable workflow: honor `bot_ref` input; poll until PR risk review is posted.

## v0.2.0

- Initial tagged reusable workflow release.