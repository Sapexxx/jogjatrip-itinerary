-- Additive staging-only payment ledger foundation; no production migration in Phase 3 candidate.
CREATE TABLE IF NOT EXISTS jt_simulated_payments (
 order_id TEXT PRIMARY KEY NOT NULL REFERENCES jt_checkout_requests(order_id),
 payment_id TEXT NOT NULL UNIQUE,
 amount INTEGER NOT NULL CHECK(amount>=0),
 expires_ms INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('unpaid','paid'))
);
