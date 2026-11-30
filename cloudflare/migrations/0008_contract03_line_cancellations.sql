-- Additive 0.3 line cancellation journal. No production activation.
CREATE TABLE IF NOT EXISTS jt_line_cancellations (
 order_id TEXT NOT NULL REFERENCES jt_checkout_requests(order_id),
 item_index INTEGER NOT NULL CHECK(item_index BETWEEN 0 AND 8),
 cancel_key TEXT NOT NULL UNIQUE,
 evidence_json TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('PENDING','VERIFIED','DONE','REJECTED')),
 response_json TEXT,
 refund_amount INTEGER CHECK(refund_amount>=0),
 updated_at TEXT NOT NULL,
 PRIMARY KEY(order_id,item_index)
);
