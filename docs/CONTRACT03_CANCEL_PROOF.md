# 7.5 cancellation proof foundation (not a release)

This candidate adds the canonical CANCEL HTTP primitive and a read-only refund proof validator for paid 0.3 checkout lines. The original provider receipt, hold ID, offer ID, external reference, currency and total must match the GET snapshot, and refundAmount and paymentState must match CANCEL. No customer-supplied refund amount is accepted.

Not wired to a route, checkout action, scheduler or ledger. Before enabling cancellation: durable per-line cancellation journal; capability check; explicit owner authorization and consent; same-key replay and uncertainty handling; idempotent simulated refund ledger posting; UI and status projection; provider staging acceptance. No flag is enabled. No live provider is contacted by tests.
