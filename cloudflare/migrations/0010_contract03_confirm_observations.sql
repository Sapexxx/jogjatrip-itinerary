-- Read-only observations of unresolved 0.3 CONFIRM requests.
CREATE TABLE IF NOT EXISTS jt_confirm_observations (
 order_id TEXT NOT NULL REFERENCES jt_checkout_requests(order_id),
 item_index INTEGER NOT NULL CHECK(item_index BETWEEN 0 AND 8),
 first_uncertain_ms INTEGER NOT NULL,
 last_checked_ms INTEGER NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0,
 state TEXT NOT NULL CHECK(state IN ('PENDING','CONFIRMED_EVIDENCE','TERMINAL_EVIDENCE','ESCALATED')),
 PRIMARY KEY(order_id,item_index)
);
