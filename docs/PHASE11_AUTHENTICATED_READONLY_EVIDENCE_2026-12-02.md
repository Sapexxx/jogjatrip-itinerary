# Phase 11 — authenticated staging GET-only evidence, 2 December 2026

## Verified run (not transaction acceptance)

- [JogjaTrip run 46821677974](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/46821677974), job 143256688139, SUCCESS, main commit `55ff9ee1b8978aba96e271130318093452af3d78`.
- Report time 2026-12-02T06:03:38.189Z; completed 06:03:44Z. [Report artifact 15574833442](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/46821677974/artifacts/15574833442). Values below verified against the JSON printed in the job log; artifact existence verified via metadata.
- Provider fingerprint configuration: [46817921561](https://github.com/FaridAzis/jogjatrans-service/actions/runs/46817921561), SUCCESS. Provider handoff authorizes capabilities/offers GET only until 2026-12-03T05:54:37Z (provider-reported expiry).
- Query: start 2026-12-16, end 2026-12-18 (Stay/Trans), single start date for Wisata, quantity 1, limit 20 per provider.

| Provider | Unauthenticated capabilities | Authenticated capabilities | Authenticated offers | Available / returned | Advertised contract | Payment supported / mode |
|---|---:|---:|---:|---:|---|---|
| Stay | 401 | 200 | 200 | 20 / 20 | 0.2.0 | false / none |
| Trans | 401 | 200 | 200 | 20 / 20 | 0.2.0 | false / none |
| Wisata | 401 | 200 | 200 | 20 / 20 | 0.2.0 | true / simulated |

All three authenticated response validations PASS; all advertise holds=true, durableStorage=true, TTL=15 minutes. Counts are a query snapshot, not a stock reservation or total inventory. Report: passed=true, allFixturesAvailable=true, allAdvertisedTransactionCapabilitiesReady=false, transactionReadiness=NOT_TESTED, liveMutationCount=0, release=NO_GO. No live mutation was attempted by the checker; ordinary provider housekeeping is outside that counter. CI-origin evidence is not Worker-origin proof.

## Next gate: separate staging coordination, NOT AUTHORIZED by GET-only approval

1. Send this evidence to provider owners and PM for acknowledgement. Reconcile actual advertised 0.2.0 with approved 0.3.0 and intended dual-contract behavior; agree exact candidate SHAs, versions and scope. Provider PRs [Stay #28](https://github.com/FaridAzis/jogjastay-hotel-service/pull/28), [Trans #27](https://github.com/FaridAzis/jogjatrans-service/pull/27), [Wisata #8](https://github.com/FaridAzis/jogjawisata-service/pull/8) were still open/unmerged at inspection.
2. Coordinate separately scoped event-reader credentials for itinerary identity (preserve existing provider reader maps), exact staging origins, read-only event feed authorization and cursor evidence. Do not repurpose GET-only booking tokens or print raw credentials.
3. Request separate, explicit owner/PM approval for a bounded staging transaction window, operation-scoped credentials, synthetic accounts/inventory, test dates, exact deployment versions, enabled capabilities only as agreed, rollback/cleanup and stop on unknown payment/confirmation. Confirm Stay/Trans simulated payment capability before permitted mutation. Wisata advertisement does not authorize writes.
4. After approvals, begin one controlled synthetic staging checkout, then real E1–E6 across four origins, three independence tests, 24h event observation and I6 review per [runbook](PHASE11_PROVIDER_ACCEPTANCE_I6.md). Do not substitute API-only/local provider evidence for formal joint acceptance. See [provider ledger](https://github.com/FaridAzis/jogjatrans-service/blob/ops/stage-contract-02-final/ops/PM030-REAL-ACCEPTANCE-MATRIX.md).

## Boundary

This record closes only the authenticated CI GET-only subtask. No changes to release manifests, provider repositories, application code, deployment, database, secrets or flags. Formal manifest remains BLOCKED, 24 real E2E DEFERRED, three independence PENDING, I6 NO-GO. No HOLD, CONFIRM, RELEASE, CANCEL or payment allowed under the current handoff. Production unchanged by this test. No secret or signed offer identifier recorded.

## Provider acknowledgement and failed final-rollout checkpoint (2 December 2026)

- Provider [checkpoint 524fbeb](https://github.com/FaridAzis/jogjatrans-service/commit/524fbeb6a7bcbb811c5847f40e3b1b063192c8ab) accepts the earlier Trip GET-only result. Historical proof remains valid for its tested deployment, not for later deployments.
- Replacement rollout [46825657387](https://github.com/FaridAzis/jogjatrans-service/actions/runs/46825657387) failed at 06:42:16Z, after evidence-gate and owner approval succeeded. Downloaded and inspected [artifact 15577808912](https://github.com/FaridAzis/jogjatrans-service/actions/runs/46825657387/artifacts/15577808912): FAIL_FINAL_STAGING_CLOSED. Stay candidate 79f076eb and Trans candidate 3f27621f were verified closed during rollout; rollback verified prior versions bb87db9e-2fec-4329-affc-0f779c044d39 and 2ff5d7a2-3a7f-4024-8d20-65784b9c050c. D1 counts before/after rollout checks unchanged (Stay bookings/holds/payments/cancellations 44/34/9/10; Trans 22/25/1/2).
- Wisata candidate e92f389 (security headers in vercel.json), prior deployment dpl_92yX1fW289oyXQ6nNMkGatpKPoci, attempted deployment dpl_79prvGtb87XGmbrfQSaCVx6Bqis2. Artifact records manual-recovery-required, without a verified closedDeployment or ingressGate. Exact failing assertion and current alias are NOT established. The runner suppresses the original exception in its catch and emits a generic failure; do not infer a header problem from this run.
- Provider-owned recovery first: inspect attempted deployment status/build logs and actual staging alias; check scoped project, database binding, flags, existing digest/expiry preservation, and whether a pending deployment could still move the alias. Reconcile only the exact attempt and prior known deployment under owner approval. Confirm recovery evidence, then stage the corrected candidate and capture sanitized step-specific failure codes (no credentials). Do not rerun or alter the other providers blindly. Do not reset/extend GET-only expiry without separate coordinated approval.
- Trip post-rollout gate (pending): once all three providers confirm recovered and final closed rollout succeeds, compare exact candidate/deployment versions and approved compatibility behavior; run existing owner-dispatched GET-only workflow on main with agreed fixture dates and unexpired tokens, check 6 HTTP 200 responses, anonymous denial, advertised contract and 3 nonempty offers, zero test-induced mutations. The legacy compatibility label 0.2.0 may need explicit version-negotiation evidence; do not change flags to force a version or payment response. If expiry passes, coordinate a new scoped credential window. Event feed remains separately unauthorized; transaction and I6 gates stay blocked.

## Final closed staging rollout verified (2 December 2026, 06:58 UTC)

Supersedes the unresolved rollout/recovery checkpoint above; retain the failed-run evidence as history.
- [46828609812](https://github.com/FaridAzis/jogjatrans-service/actions/runs/46828609812) SUCCESS, both jobs passed; completed 2026-12-02T06:58:13Z. [Artifact 15579033036](https://github.com/FaridAzis/jogjatrans-service/actions/runs/46828609812/artifacts/15579033036) downloaded and both JSON files inspected. Rollout result PASS_FINAL_STAGING_CLOSED; ingressGate exitCode=0 and failedChecks=[].
- Stay candidate 79f076eb8ef98fd9a31c0c4f9f02fea33084ca4a / active Worker version 749563ab-3b93-4855-8260-055f102c9960, verified-closed.
- Trans candidate 3f27621ffe6bd172b4e9f2b2045c0053fda9d2f0 / active Worker version 2b452d16-e6fe-4194-a306-d2137e8bf562, verified-closed.
- Wisata candidate e92f389068f1ff1e229451b00fe1cff13e1e9b45 / dpl_79prvGtb87XGmbrfQSaCVx6Bqis2, reused, no mutation in final run; staging alias https://jogjawisata-interop-staging.vercel.app. [Independent ingress 46828191602](https://github.com/FaridAzis/jogjatrans-service/actions/runs/46828191602) SUCCESS.
- Final network evidence at 2026-12-02T06:58:10.636Z: 10/10 checks PASS; homepage and health HTTP 200, anonymous capabilities 401 for each, Wisata readiness 200 with durableStorage=true. Three required security headers PASS and no credentials exposed in reported probes.
- Stay/Trans D1 counts unchanged (44/34/9/10 and 22/25/1/2 respectively). Existing fingerprints preserved; expiry 2026-12-03T05:54:37Z (12:54:37 WIB). No rebuild, booking or flag changes in final run; owner-approved staging only.
- Provider artifact explicitly marks authenticatedTripGET=RECHECK_REQUIRED_AFTER_ROLLOUT. Earlier Trip run 46821677974 is NOT evidence of authenticated access on these new versions. Owner dispatches existing Phase 3 provider read-only acceptance on main with start_date=2026-12-16, end_date=2026-12-18 while credentials remain valid. Compare report against prior baseline; record actual advertised contract without forcing a 0.3.0 label if legacy negotiation is intentional. Check allFixturesAvailable separately from workflow success. No production or mutation access.
- Event feed remains separate: prepare itinerary reader credentials and isolated scope, then await explicit event-feed GET authorization and provider configuration before any real calls. Transaction readiness NOT_TESTED; no formal 24+3 cases upgraded. RustSec transitive warning review remains administrative OPEN. I6 NO-GO.
