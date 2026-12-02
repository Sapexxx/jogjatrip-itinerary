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
