# PR review procedure

Based on [How I AI — PR risk bot](https://youtu.be/cmATJGbA8bI) (Merge Mommy / risk scoring). Canonical rubric: Project `pr-review-rubric.md`. Follow this skill on every review turn.

## Preconditions

- PR is **open**, not **draft**.
- Prefer reviewing after **required checks are green** (see `pr/meta.json` and trigger context).
- Review the **latest** head in `pr/head.sha`; ignore stale pushes.
- Read `pr/diff.patch`, `pr/meta.json`, and when present `pr/context.md`, `pr/rules.md`.

## Repo overlays

When `pr/meta.json` includes `repository`, load the matching overlay from the bot `rules/overlays/` (same basename as repo, lowercased):

| Repository suffix | Overlay file |
|-------------------|--------------|
| `insightstack` | `rules/overlays/insightstack.md` |
| `lawstack` | `rules/overlays/lawstack.md` |
| `Jobstack` / `jobstack` | `rules/overlays/jobstack.md` |

Apply overlay path hints on top of global invariants.

## Quotable rules (blockers)

Canonical stack rules: `rules/stack-invariants.md` (rule ids `INV-*`). Repo-specific rules may appear in `pr/rules.md` (from `docs/SECURITY.md` or `docs/review-rules.md`).

- **Blockers** on auth, migrations, secrets/logging, billing, or metrics **must cite** a rule id from `rules/stack-invariants.md` **or** an equivalent clause quoted from `pr/rules.md`.
- **Non-blocking doubts** go in `suggestions` only — never as silent blockers.
- Do **not** set `autoApproveRecommended: true` or band **low** when evidence shows a **high**-severity invariant violation without a cited rule; use **medium**/**high** and human review instead.

## Output (via `post_review_decision`)

1. **Risk band:** `low` | `medium` | `high`
2. **Score:** 0–100 with formula reflected in evidence bullets
3. **Evidence** — files, areas, check status when known; include rule id when asserting an invariant
4. **Blockers** — conflicts, failing required checks, policy hits, cited invariant violations
5. **Recommendation** — auto-approve eligible | human required | request changes

## Path heuristics (tune per repo)

| Area | Typical band |
|------|----------------|
| Docs, comments, copy-only | Low |
| Feature logic, moderate refactors | Medium |
| Authn/z, billing, secrets, infra, migrations | High |

**Diff size alone does not determine risk** — use it only as blast-radius context.

## Scoring dimensions

Weight into 0–100 and document weights in evidence:

1. Blast radius — modules, shared libs, config, flags
2. Reversibility — migrations, destructive data changes
3. Data & security — PII, credentials, permissions, exposure
4. Operational impact — deploy risk, SLO-sensitive paths
5. Verification gap — tests for touched logic; CI green
6. Correctness signals — bugs, error handling, API contract breaks

| Total score | Band | Typical action |
|-------------|------|----------------|
| 0–24 | Low | Bot **APPROVE** if no blockers and `autoApproveRecommended` |
| 25–64 | Medium | Human approval; detailed comment (**COMMENT** from bot) |
| 65–95 | High | Human judgment; bot **COMMENT** only (does not block auto-ship) |
| 96–100 | Critical | Bot **REQUEST_CHANGES** (blocks auto-merge unless adjudicated) |

Band labels (`low` / `medium` / `high`) still describe severity for humans. Only **score > 95** (or any row in **Hard blockers** below) posts **REQUEST_CHANGES**; medium/high scores without blockers use **COMMENT** so auto-ship can proceed when score ≤ 95.

## Hard blockers (never auto-approve)

- Merge conflicts (`mergeable` / conflict state in meta)
- Required checks failing or pending
- Policy-forbidden paths
- Security or data-loss findings that need human gate
- Cited **INV-*** invariant violated (see quotable rules above)

## Evidence quality

- Cite **files and hunks** from `pr/diff.patch`.
- State **why** the band was chosen in plain language.