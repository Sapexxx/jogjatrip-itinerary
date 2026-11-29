# Nontransactional UI production release

Source: main f00078d79d4b881b56a6fb165bb173a3e6151f7b (PR #27). Target base 97513010ddad1f2a28ed9995a48d55690202813b.

User authorized production UI release and deferred cross-team testing. This PR copies only the tested web assets and related UI tests/audit tooling. No Worker domain/backend, D1 migrations, package dependencies, deployment flags, provider configuration, contract or I6 evidence is changed. PR #25 remains NO-GO for the separate Contract 0.2 backend rollout; do not merge it on this evidence. The old production health omits interopPreparationEnabled, so the frontend fails closed for preparation. Booking remains disabled on both client and server.

Require passing CI on this branch and merged-main preview smoke before merging. Deployment uses the existing cloudflare-deploy trigger. Prior deployment 3328881e-f1c3-40fc-930b-1de1288b35cf, version 08e80158-aa28-420c-8ac0-7b9fd45bd073, retained as rollback reference. Smoke production health, static asset identity and UI after deploy. No provider mutations. This is UI parity, not backend parity or completed I6.
