-- Candidate only: no routes use this table and production migration is not authorized.
CREATE TABLE IF NOT EXISTS jt_provider_event_inbox (
 provider TEXT NOT NULL CHECK(provider IN ('hotel','transport','wisata')),
 event_id TEXT NOT NULL,
 body_hash TEXT NOT NULL,
 resource_id TEXT NOT NULL,
 occurred_at TEXT NOT NULL,
 received_at TEXT NOT NULL,
 PRIMARY KEY(provider,event_id)
);
