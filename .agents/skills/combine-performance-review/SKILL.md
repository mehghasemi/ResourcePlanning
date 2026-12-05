---
name: combine-performance-review
description: Measure and fix performance bottlenecks in Combine interfaces, persistence, background work and CRM flows while preserving correctness and access controls. Use for requested performance audits or a demonstrated regression; do not run a full audit for every routine edit.
---

# Combine performance review

Read the repository's [performance policy](../../../PERFORMANCE-POLICY-FA.md). It contains the durable checklist and the distinction between an explicit full audit and proportionate checks during ordinary development.

## Establish the target

- Discover the actual tool, source manifest, accepted server baseline and ownership boundaries. Preserve unrelated server changes and reference files. A previously delivered ZIP is not proof of what is currently installed.
- Discover relevant available skills. For Combine changes use the local Combine instructions; use testing-quality-assurance for validation, appropriate browser tools for UI evidence, and combine-release only when packaging is requested. Use the user's independent Barid CRM skill for case analysis when available and applicable.
- Map user journeys through UI, API, authorization, database, CRM, validation, transaction, response and rendering. Include startup, search, one-record refresh, grouped operations, history, alerts, capacity, archive and scheduled work when present.

## Prove and fix

1. Establish repeatable, sanitized baselines. Separate local CPU/rendering, database I/O, network, CRM and polling costs; count requests and bytes. Use realistic cardinalities, both cold and warm cache paths, and concurrency where relevant.
2. Prioritize duplicate work and frequently used slow paths: N+1, full reloads for a single record, nested scans, whole-state clones, unnecessary log writes, oversized responses/DOM, repeated metadata/formatters and leaked listeners/timers.
3. Keep data correctness and visibility boundaries intact. Per-operation reuse is not permission to reuse mutable data during commit. Retain the required fresh access, ownership, ETag and transaction checks. Cache keys, invalidation, failures and limits must be explicit.
4. Distinguish durable business history from diagnostics and actionable alerts. No-op refreshes should not create repeated business changes. Do not remove essential history or use untracked fire-and-forget to make writes appear faster.
5. Apply bounded fixes and verify equivalent outputs/state, rejected operations, rollback/undo, partial failures and user isolation. Intentional changes such as pagination need accessibility to every record and explicit behavior tests.
6. Measure again under the same conditions. Do not market timing noise as improvement. Preserve immutable release artifacts; do not install or mutate production records merely to obtain a benchmark.

## Leave evidence and future guidance

- Update docs/performance/COVERAGE.md with what was code-reviewed, locally tested, live-measured or not tested. Record actual commands, code baseline, dataset, results and remaining blockers.
- Update docs/performance/DECISIONS.md when introducing a lasting invariant or revising one. Link the policy from existing AGENTS.md rather than overwriting unrelated instructions.
- Keep relevant regression fixtures/scripts; exclude credentials, production data and raw sensitive traces from Git/packages. Runtime timing diagnostics must be bounded and sanitized.
- Deliver a concise report of changes, measured gains, unchanged paths, test results and production limitations. Tests passing is not evidence that every route is fast. Ask for a release version only when a release is requested.