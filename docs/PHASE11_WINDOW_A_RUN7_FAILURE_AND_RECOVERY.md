# Window A run #7 — diagnosis and fail-closed recovery (4 Dec 2026)

**Observed:** [GitHub Actions 47375212875](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47375212875) FAIL at `hotel:invalid-cursor`. The reader token on `GET /api/v1/interop/booking-events?after=-1&limit=2` got HTTP **401**, while the old checker expected **400**; no positive 200 booking-page check was executed. Anonymous and unknown-token denial PASS (401); token to capabilities denied (401). Report [artifact 15862250688](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47375212875/artifacts/15862250688). GitHub approval syntax and initial Worker/D1/health checks PASS. The *same-run* post-GET D1 audit was SKIPPED when the job failed. Subsequent independent Cloudflare read-only audit found staging version `b6473787-8b47-4d8c-b6b8-65425aacbd47`, 18 flags OFF, poll manual, and 0 checkout/order/payment/event/sync/log; `changed_db=false`.

**What this proves:** authenticated booking-event read was **NOT proven**, NOT that invalid cursor validation is incorrect. A backend returning 401 before request validation is consistent with rejected/expired/unauthorized dedicated-reader identity, disabled canonical gate or closed window. We cannot establish the exact root cause from HTTP status alone. Never reclassify 401 as PASS, bypass auth, rotate tokens without owner approval, or send cross-provider real tokens.

## Source-only remedy (this PR)

1. Validate the authorized dedicated itinerary reader using a **valid** `GET booking-events?after=0&limit=2` **HTTP 200 + canonical payload** *before* probing malformed cursor with required 400. The negative-scope assertion remains strict 401; no new endpoint or HTTP method.
2. If valid first page returns **401**, mark `<provider>:booking-reader-not-authorized` explicitly; don't mistake it for malformed-cursor behavior. Other non-200 responses and schema errors still fail.
3. Recheck **all-table D1 counts, version, secret names and cron** after the GET attempt *even when the remote positive-auth test fails* (provided preflight snapshot succeeded). Keep a separate final successful positive-auth verdict. No local DB writes or provider mutations. Preserve artifact redaction.
4. New offline regression tests ensure canonical HTTP 200 precedes strict invalid cursor 400 and that post-failure baseline is checked.

## Additional source verification — 4 Dec 2026

The three provider source baselines require a **dedicated itinerary reader** token formatted as **exactly 64 lowercase hexadecimal characters**, with `BOOKING_EVENT_SCOPE=staging`, `BOOKING_EVENT_CANONICAL_ENABLED=true`, exact HTTPS host/path, and a valid `BOOKING_EVENT_ITINERARY_READER_START_AT` / `_EXPIRES_AT` interval expressed as **10-digit Unix epoch seconds**, no more than 86400 seconds long. The reader token must be separate from peer, partner, log, staff and payment credentials; the peer key map must remain valid. Wisata additionally requires `WISATA_STAGING_ONLY=true`.

- Stay source [5cd4353, booking-events.mjs lines 37–50](https://github.com/FaridAzis/jogjastay-hotel-service/blob/5cd4353bd4e95522d01a4eaf3cedab68a3a0399a/src/booking-events.mjs#L37-L50) enforces auth before validating cursor [lines 74–79](https://github.com/FaridAzis/jogjastay-hotel-service/blob/5cd4353bd4e95522d01a4eaf3cedab68a3a0399a/src/booking-events.mjs#L74-L79).
- Trans source [fb5fb5a booking_events.rs lines 17–46](https://github.com/FaridAzis/jogjatrans-service/blob/fb5fb5aceec586a171aba58b93593d859d28d231/src/booking_events.rs#L17-L46) applies the same scope/time/role requirements.
- Wisata source [50442e8 booking_events.py lines 124–157](https://github.com/FaridAzis/jogjawisata-service/blob/50442e84425a71079462715dd6e714895264b90f/booking_events.py#L124-L157) also checks exact host and staging-only mode.

Accordingly, the updated JogjaTrip checker performs a **local, non-printing regex preflight** on the three Actions secret values before any outbound GET. If those secrets are base64url, stale, non-hex, or colliding, **stop as BLOCKED** and seek authorized vault reconciliation. A 64-hex formatting PASS still cannot demonstrate that the secret value **matches the provider**, is unexpired or has a live authorized role; only an owner-approved positive GET 200 can do that. The cited source is *code*, not independent confirmation of active deployment bindings.

## Owner-only non-network secret format check

After this PR is merged, the JogjaTrip owner may open **Actions → Phase 11 reader secret shape audit (OFFLINE only) → Run workflow (main)**. It has **no inputs**, calls no provider or Cloudflare endpoint, and prints only per-provider `FORMAT_OK/BLOCKED_FORMAT` plus whether the three Actions secrets are distinct. No token values, lengths or fingerprints are printed. If it fails, do not attempt live GET; operator reconciles secrets through an approved private vault. **A PASS does not verify token equality against provider runtime, role/window validity or canonical eligibility**, so the provider owner must still validate these separately.

## Required provider/operator action before fresh Window A

- Owner/provider operator of **Stay first**, then Trans/Wisata, privately confirms `BOOKING_EVENT_FEED_KEYS` itinerary reader mapping, active closed deployment, `BOOKING_EVENT_SCOPE=staging`, canonical availability/enabled policy, `START_AT/EXPIRES_AT`, and matching Trip GitHub Actions `BOOKING_EVENT_HOTEL_TOKEN` etc. Capture only **redacted** status/cause, never raw tokens or token fingerprints in public comments.
- Test no other credential type (partner/capabilities, catalog, log, booking mutation) under this scope. Source code plus prior 18/18 API tests is insufficient proof of live event-reader access.
- If secret mismatch or expiration exists, agree with owner on **new** narrowly scoped reader provisioning/approval and safe time window; don't auto-rotate or extend.
- Once three scopes, window and approvals are re-verified, owner dispatches **new** workflow on main. Do not use GitHub “Re-run jobs” if original time window expired. **Formal 24/24, independence 0/3 and I6 NO-GO remain unchanged**.

Note: even with source fixes merged, this run's actual positive-auth remains FAIL. The next workflow must produce 200 valid pages from all three providers and unchanged post-test D1 baseline to close booking Window A.
