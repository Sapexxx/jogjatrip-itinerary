# Prompt 5 / 7.1 — client migration (candidate)
Baseline merged contract PR #43 (9eec756). This PR is scoped to dual-version consumer, capabilities and refund read model. No provider repository changes; no runtime flag changes, new route, cancel mutation, migration, production deployment or staging provider mutation.
- Accept actual advertised 0.2.0 or 0.3.0, preserve optional bookingEvents/cancelSupported and validate types.
- Existing simulated checkout remains fail-closed unless every selected provider advertises durable simulated payment. Legacy confirm remains bodyless; one existing stable package reference and exact per-line amount, never silently charge unsupported provider. Mixed-version saga regression.
- GET preserves historical receipt and refundAmount and rejects inconsistent journal amount; legacy release without refundAmount stays valid. Full cancellation orchestration remains 7.5.
- Existing storage execution-mode label CONTRACT_0_2 is kept for persisted backwards compatibility, not a claim about provider wire version.
- Remaining ordered work: 7.2 event/invalidation; 7.3 price/consent/no fee; 7.4 order/voucher/status; 7.5 cancellation/recovery; 7.6 builder menu B; 7.7 logs; 7.8 read-only staff monitor; 7.9 flags and rollout. No activation or cross-provider acceptance claimed.
