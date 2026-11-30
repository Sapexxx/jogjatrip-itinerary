# Prompt v2 Phase 0 — baseline and quick UX fixes

Base main 71812e776fcf8e6abadb3e1804ea7de3f5fa67a8; exact git tree 5db4356082c53e0f026b8fb0a1853002bffd417f matches tested candidate 0a3f3039 (255/255 Worker tests, four successful CI workflows). No Go, backend, contract, migration, configuration or provider changes. Phase 9/10 remain intact. Prompt explicitly requires one phase per turn. Shared chat URL was not accessible; canonical repository and established prior requirements are the boundary.

| Screen | Before | Phase 0 / later |
|---|---|---|
| A1 home | hero/nav CTA opens planner; ambiguous self-build labels; duplicated preference inputs | CTA focuses existing A1, labels clarified; consolidate forms and reorder hero in Phase 2 |
| A2 itinerary | integrated builder + advanced editor | preserve actual quote, plan and event hint; consolidate Phase 2 |
| B1 packages | existing curated and featured lists | preserve routes; consolidate and verify dynamic templates Phase 3 |
| C1/C3 | existing filtered catalog on home | dedicated routes Phase 3 |
| A3/B2/C2/C4 | separate preparation and legacy checkout controls | Phase 3 only; no new payment adapter or public saga activation here |
| E1 orders | ID/token, details, sync | preserve; refine Phase 4 |
| A4–A6 | prototype/partial status only | Phase 4; actual refund and replacement need policy |
| Operator monitor | separate page and gated API | preserve |

Removed informational numbered ux-steps nav and its script mount (not a checkout stepper); retained summary/event hint, legacy route contracts and form IDs until Phase 2. Renamed Rencana saya, Preferensi perjalanan, Tinjau agenda; hero and nav CTA now focus existing date input. Replaced quote live success wording. Existing journey-ux.js remains unmounted until Phase 5 cleanup. New unit and browser assertions verify focus, unchanged draft/orders and absence of legacy stepper. No simulation claims changed. Payment companion SKEMA_PEMBAYARAN_ITINERARY_JOGJA.md and PM decisions D1–D6 need review before Phase 3; do not assume central simulated payment is compatible with Hotel's current paid CONFIRM capability. Phase 0 only.
