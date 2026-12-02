# Phase 11 canonical event reader — separate staging GET gate

Verified prerequisite: [Trip post-rollout GET 46829572616](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/46829572616), 3/3 authenticated, 60 available offers, contract 0.2.0 advertised, no test-induced mutations. [Provider public event preflight 46830000426](https://github.com/FaridAzis/jogjatrans-service/actions/runs/46830000426) verifies anonymous/unknown token denial and 11 checker assertions. Neither proves authenticated canonical events.

## Provisioning (operator only; no credentials in repo/chat)

| Provider | Trip Actions secret; later separate staging Worker binding | Provider checker secret if needed |
|---|---|---|
| Stay | BOOKING_EVENT_HOTEL_TOKEN | TRIP_EVENT_STAY_TOKEN |
| Trans | BOOKING_EVENT_TRANSPORT_TOKEN | TRIP_EVENT_TRANS_TOKEN |
| Wisata | BOOKING_EVENT_WISATA_TOKEN | TRIP_EVENT_WISATA_TOKEN |

Owners create three unique random credentials using an approved password/secret manager (32 random bytes, base64url or hex, no whitespace, 32–256 printable characters). Do not reuse booking GET-only, signing, operator or transaction tokens. Use the approved vault's restricted sharing or operator-to-operator secret-store handoff; only the corresponding provider and Trip owner may access each token. No raw token, token-bearing command argument, plaintext file, PR, screenshot or chat. GitHub owner may run `gh secret set BOOKING_EVENT_HOTEL_TOKEN --repo Sapexxx/jogjatrip-itinerary` and repeat for the other two names using the interactive hidden prompt or approved secret-manager stdin integration; first list names and stop if existing values require rotation. Do not overwrite existing unrelated secrets. Provider operators must preserve all existing entries in BOOKING_EVENT_FEED_KEYS, add only itinerary with the matching credential after reviewing the full source map in their approved secret store, and verify the mapping without printing values. If existing values cannot be preserved, stop. A fingerprint is not a substitute for a raw reader token for this existing auth mechanism.

No Worker secret install or canonical/scheduler activation is required for CI probe preparation. Worker binding provisioning is a later, explicitly authorized staging configuration step, because Wrangler secret writes can create a new deployment. No production secret changes.

## Test window (not yet approved)

Agree exact staging versions, start/end UTC (maximum 24h), dedicated itinerary identity, canonical feed scope, rollback and existing synthetic event fixtures. Need a nonempty canonical sample on each provider; do not create a booking to generate one under GET-only approval. Provider controls canonical flags; keep transaction flags OFF, preserve reader map and booking GET-only settings. Confirm whether catalog-events is in scope; this checker validates booking-events only, not catalog schema or synchronization.

After PR review/merge, secret provisioning, provider configuration and explicit owner approval of the GET window (including negative GET probes), owner dispatches `Phase 11 canonical event reader GET-only` on main with owner_approval=APPROVED_EVENT_GET and actual agreed UTC timestamps. PR checks run self-test only, no credentials or network. The owner confirmation string records the operator's assertion; it does not independently verify provider approvals. Report counts/status only, no response bodies or secrets. The checker uses pinned staging origins and GET only, rejects unknown tokens and invalid cursor, checks event credential does not authorize capabilities, verifies nonempty canonical sequence > 1000000000000, schema, next page and same-cursor replay. Never send another provider's genuine reader token to test the wrong origin. A failure or empty canonical sample blocks canonical acceptance. Live probe is CI-origin only; no Trip D1 writes or scheduler.

Later separately approve Worker-origin event sync and isolated D1 persistence. No cursor reset, transaction mutation, or production release. 24+3 formal acceptance cases and observation 24h remain pending. I6 NO-GO.
