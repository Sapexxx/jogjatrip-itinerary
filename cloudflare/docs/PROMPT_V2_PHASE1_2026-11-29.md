# Prompt v2 Phase 1 — Design system

Base main f6ddf2e (phase 0: 256/256). Scope: CSS, progressive controls, badge markup, design tests, browser evidence and contrast audit. No Worker src, API payload, Go, contract, migrations, credentials, booking/event flags or deployment configuration changed.

| Screen | Before | After |
|---|---|---|
| All pages | old green/amber palette and 75 numbered compatibility tokens | blue/sand primitive → semantic → component palette, shared controls and readable text |
| A1 | provider colors without outline, native guest field | outlined labeled provider pills and existing NumberStepper enhancement |
| A2 / B1 / C1 / C3 / E1 | mixed legacy styling | shared button aliases, status vs provider shapes, focus and text sizes |
| Demo and operator monitor | separate style literals / small labels | same semantic roles; remains separate and explicitly simulated/operator only |

Remove all 75 compat-color definitions/references, replace legacy palette references in CSS, remove scoped root palette override, consolidate provider badge styles. Existing route DOM, guest fields and primary control event contracts retained; aliases for old button classes retained until phase 5. Native radio groups use aria-checked, not aria-pressed (toggle buttons use aria-pressed). CSS checker covers all stylesheets, including demo and monitor. HTML theme-color metadata and SVG/image artwork are not CSS declarations. Contrast audit resolves token aliases and tests explicit pairs; browser audit and Lighthouse supplement (not a universal WCAG certification).

Prompt v2 phase 1 only. No claims of payment, hold, inventory, fees or new backend capabilities. Phase 2 will consolidate navigation/forms/TripState; phase 3 requires payment policy review. No production release in this phase.
