-- Immutable explicit customer consent for a reduced 0.3 checkout.
CREATE TABLE IF NOT EXISTS jt_checkout_selection_consents (
 order_id TEXT PRIMARY KEY NOT NULL REFERENCES jt_checkout_requests(order_id),
 proposal_json TEXT NOT NULL,
 accepted_at TEXT NOT NULL
);
