# Stack invariants (quotable)

Blockers on **high** severity findings must cite one of these rule ids (or a matching clause in the app repo `docs/SECURITY.md` seeded as `pr/rules.md`). Non-blocking doubts belong in **suggestions** only — do not **APPROVE** low-risk changes when a high-severity invariant is violated without a cited rule.

| Rule ID | Invariant | User impact if violated |
|---------|-----------|-------------------------|
| **INV-AUTH-001** | No authentication or authorization bypass in session, middleware, or role checks. | Privilege escalation; unauthorized data access. |
| **INV-MIG-001** | Database migrations must be reversible or paired with a documented rollback plan before merge. | Stuck deploys, data loss on rollback. |
| **INV-SEC-LOG-001** | Secrets, API keys, tokens, or PII must not be written to logs, metrics labels, or client-visible errors. | Credential leak, compliance breach. |
| **INV-BILL-001** | Billing, pricing, entitlements, and usage metering changes require human review and test evidence. | Revenue loss or customer overcharge. |
| **INV-MET-001** | Analytics and product metrics must count events consistently (no dropped or double-counted user actions). | Wrong dashboards and bad product decisions. |