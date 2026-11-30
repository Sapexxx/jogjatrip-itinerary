-- Phase 4 demo records are intentionally disjoint from actual checkout journals.
CREATE TABLE IF NOT EXISTS jt_phase4_demo_orders (
 id TEXT PRIMARY KEY,
 access_hash TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0),
 state_json TEXT NOT NULL,
 created_at TEXT NOT NULL
);
