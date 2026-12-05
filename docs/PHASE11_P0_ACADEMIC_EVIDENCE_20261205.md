# Fase 11 — P0 academic evidence checkpoint (5 Desember 2026)

Status: **WINDOW A BOOKING GET-ONLY = PASS_CLOSED_3_OF_3**. P0 is evidence consolidation only; P1, formal acceptance and I6 remain separate. Source baseline after merges PR90/86: `e9be0a09dc053f076f1a58173addbcd2460c96cd`; [CI 47536435546](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47536435546) Workers and Go SUCCESS. The original Window A dispatch ran on `d6f94d4bf075579f5da70ef5d810c4dc6f032f98`; no retroactive change to evidence.

## Evidence register / verified outcomes

| Scope | Run / artifact | Result and limitation |
|---|---|---|
| Trip main Window A | [47528597803](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47528597803/artifacts/15935794705) / 15935794705 | Original JSON inspected: 24/24 checks, 8/provider; before/after identical except stage label; health 200; booking-only |
| Final provider closure | [47529138176](https://github.com/FaridAzis/jogjatrans-service/actions/runs/47529138176/artifacts/15936039314) / 15936039314 | Original JSON inspected: journal count+upper 128/56/78=262, stock 3/3, cursor 6/6; STY/TRN OFF 100%, reader 401; WIS official external verification per provider; runner metadata HTTP 403 retained |
| Browser fixture PR84 | [47350127612](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47350127612/artifacts/15850507330) / 15850507330 | Original report.json fixture=true, 384/384 checks, 66 page observations no overflow, 90 PNG, 6 viewport widths 360/375/390/768/1024/1440, errors 0, mutationRequests 0 |
| PR82 browser fixture | [47340303145](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47340303145/artifacts/15844655661) / 15844655661 | Archived original UI artifact; local journal notification, not external sync |
| E1 Stay/Wisata | [47305087606](https://github.com/FaridAzis/jogjatrans-service/actions/runs/47305087606/artifacts/15825927874) / 15825927874 | Existing provider API evidence |
| E1 Trans | [46808089945](https://github.com/FaridAzis/jogjatrans-service/actions/runs/46808089945/artifacts/15569328809) / 15569328809 | Existing provider API evidence |
| E6 provider | [47354651795](https://github.com/FaridAzis/jogjatrans-service/actions/runs/47354651795/artifacts/15851828499) / 15851828499 | Original verified JSON three E6 cases PASS at internal level |

Final provider confirmation [#7439394379](https://github.com/Sapexxx/jogjatrip-itinerary/issues/65#issuecomment-7439394379); P0/P1 coordination [#7439588298](https://github.com/Sapexxx/jogjatrip-itinerary/issues/65#issuecomment-7439588298). The provider ledger [PM030-REAL-ACCEPTANCE-MATRIX.md](https://github.com/FaridAzis/jogjatrans-service/blob/ops/stage-contract-02-final/ops/PM030-REAL-ACCEPTANCE-MATRIX.md) lists 18/18 API cells with different coverage, including incomplete paid revised checkout TRN E2. Not a new independent review of every historical API run. Formal E1–E6 x4 still 24 DEFERRED; three independence PENDING; 24h observation PENDING; production/I6 NO-GO. The 24 GET checks are NOT the 24 formal cases.

## Current documentation boundary

PR81/82/84 merged: checkout/shared GuestForm, simulated payment gate, invoice/voucher/refund UX, local journal notification and browser regression. Original browser screenshots are genuine CI fixture captures, not live staging transaction proof. `wisata-handoff` is catalog navigation, not payment handoff; no auto booking or cart mutation. Main source merge does not establish runtime parity. At Window A evidence checkpoint Trip version b6473787-8b47-4d8c-b6b8-65425aacbd47, 18 table counts unchanged, event/sync/log zero, cron */2 retained with manual polling and event gate OFF. Staff Interop Monitor live screenshot and actual TRP refund transaction evidence remain unverified; request authorized operator evidence or mark limitation, never activate just for screenshots.

## P0 handoff checklist

- [x] P0.1 final Window A checker/closure evidence consolidated.
- [x] P0.2 A–H evidence reconciled; PR81,82,84,86,90 merged.
- [x] P0.3 checkout documented from source/fixture.
- [x] P0.4–5 available original browser evidence indexed and selected screenshots included in local report package; **live transaction screenshots not certified**.
- [x] P0.6 monitor limitations documented; **authorized runtime screenshot outstanding**.
- [x] P0.7 separate API/internal/formal matrix and evidence links prepared in local handoff package.
- [x] P0.8 JogjaTrip supplemental DOCX/PDF/ZIP prepared locally for PM; **combined team report and submission not claimed completed**.

P1 remains unchanged: separate Window B approval, partner GET offers write-on-read review, manual Worker-origin booking sync, separate catalog/log/staff scope, formal 24 cases, 3 independence tests, actual 24h observation and I6. No payment handoff; one simulated payment at origin; zero fee/discount; provider-owned stock, explicit price re-consent, provider-policy refund and idempotent recovery. No new workflow dispatch, runtime changes, secret/flag/cron changes, deployment or formal manifest mutation for documentation. Do not reopen Window A solely for screenshots.
