# Fase 11 — Acceptance collection kit (offline, NO-GO)
This complements, not replaces, the existing Phase 10 local mock rehearsal, the 24-case release manifest, and PHASE11_PRODUCTION_CONTROLLED_TEST_PLAN.md. It does not execute origin apps or provider calls.
- Run from cloudflare/: node --test tests/phase11-acceptance-collection.test.mjs
- Generate: node tools/phase11-acceptance-collection.mjs
- Outputs: phase11-acceptance-collection/collection-plan.json and collection-plan.csv, 24 E1–E6 × four originating systems and 3 provider independence cases. Every row is NOT_RUN with empty evidence fields. No fake correlation IDs or URLs.
- Local rehearsal remains tools/phase10-acceptance-rehearsal.mjs; SIMULATED_PASS is not real acceptance.
- Owner records exact deployment SHA, environment, timestamps, screenshot/log URLs, stock/payment/event/cleanup evidence, and policy proof; redact credentials and personal data.
- Execute real cases only after provider readiness, controlled isolation, explicit permissions and agreed test window. E2 recovery at JogjaTrans must be resolved and official refund policy approved. Independence tests isolate only the test environment, never take public JogjaTrip offline.
- For observation, use 24h evidence and workers p95 <= 5 min, record actual Wisata lag. The formal manifest and release checker remain unmodified. Do not copy fixture rows into official manifest, do not automate PASS. Independent PM and owner review remains mandatory.
