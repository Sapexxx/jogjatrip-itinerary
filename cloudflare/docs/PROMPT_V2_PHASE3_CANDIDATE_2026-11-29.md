# Phase 3 candidate — 29 November 2026

Baseline: main 1700536 (PR #39). Incomplete draft, not release approval.

## Implemented
- Shared A3/B2/C2/C4 review and guarded checkout routes. Plan and single-service modes reuse saved plan quotes; package mode is review only. Legacy direct booking UI disabled. Five-minute quote expiry.
- Hotel AND filters and comparison; rental filters, invalid motor + driver combination, deposit and license from catalog only.
- Deterministic flexible package draft, minimum two types, swap/remove/undo, server quote and configured conditional discount.
- Five-date availability checks and same-region/same-room-type replacement pool with capacity/availability verification. Explicit selection and re-quote. Legacy package booking rejects swap.
- PaymentAdapter foundation, additive D1 migration 0005, earliest all-held expiry from authenticated journal. No public payment execution or refund route.
- No live provider mutation, deployment, or remote migration. Tests use fixtures and isolated Miniflare.

## Remaining
- PackageList facets, shared taxonomy, 12 verified active templates, package detail routing; B3 multiple regions/themes and add slots; direct C1/C3 single-service path independent of A2.
- Prompt-specific dates and pricing scenarios require authorized catalog checks and agreed fee configuration. Custom discount defaults to zero if configuration absent.
- Server-authorized shared saga/payment execution, conditional discount settlement, and end-to-end acceptance. Existing Contract 0.2 preparation permits one item per provider; multi-item policy must be agreed, not bypassed.
- Separate SKEMA_PEMBAYARAN_ITINERARY_JOGJA.md not located. D1–D6 decisions not presumed approved. Hotel partner simulated payment remains unresolved per payment alignment notes. I6 remains separate.
- Release flags unchanged. No merge/deploy or Phase 4 before acceptance.
