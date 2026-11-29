-- Additive simulated refund ledger. No real money or provider cancellation.
-- Refund keys are server-owned stable resolution references, not browser values.
CREATE TABLE IF NOT EXISTS jt_simulated_refunds (
 payment_id TEXT NOT NULL REFERENCES jt_simulated_payments(payment_id),
 refund_key TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount>0),
 reason TEXT NOT NULL,
 created_at TEXT NOT NULL,
 PRIMARY KEY(payment_id,refund_key)
);
