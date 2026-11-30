-- Additive verified full refund for a nonfulfilled paid checkout line. Separate from provider cancellation.
CREATE TABLE IF NOT EXISTS jt_line_failure_refunds (
 order_id TEXT NOT NULL REFERENCES jt_checkout_requests(order_id),
 item_index INTEGER NOT NULL CHECK(item_index BETWEEN 0 AND 8),
 refund_key TEXT NOT NULL UNIQUE,
 evidence_json TEXT NOT NULL,
 refund_amount INTEGER NOT NULL CHECK(refund_amount>=0),
 state TEXT NOT NULL CHECK(state IN ('VERIFIED','DONE')),
 updated_at TEXT NOT NULL,
 PRIMARY KEY(order_id,item_index)
);
