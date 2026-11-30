-- Separate cursor feed inbox, supersedes the unused HMAC candidate in 0003.
CREATE TABLE IF NOT EXISTS jt_booking_event_feed (
 scope TEXT NOT NULL CHECK(scope IN ('staging','production')),
 provider TEXT NOT NULL CHECK(provider IN ('hotel','transport','wisata')),
 sequence INTEGER NOT NULL CHECK(sequence > 0),
 resource_id TEXT NOT NULL,
 event_type TEXT NOT NULL,
 visit_date TEXT NOT NULL,
 end_date TEXT NOT NULL,
 payload TEXT NOT NULL,
 received_at TEXT NOT NULL,
 PRIMARY KEY(scope,provider,sequence)
);
CREATE INDEX IF NOT EXISTS jt_event_feed_relevance ON jt_booking_event_feed(scope,provider,resource_id,visit_date,end_date,sequence);
CREATE INDEX IF NOT EXISTS jt_event_feed_changes ON jt_booking_event_feed(scope,provider,event_type,sequence);
-- Repeated exact event is safe. Conflicting reuse aborts the complete D1 batch.
CREATE TRIGGER IF NOT EXISTS jt_booking_event_identity_guard BEFORE INSERT ON jt_booking_event_feed
WHEN EXISTS (SELECT 1 FROM jt_booking_event_feed WHERE scope=NEW.scope AND provider=NEW.provider AND sequence=NEW.sequence AND payload<>NEW.payload)
BEGIN SELECT RAISE(ABORT,'EVENT_ID_CONFLICT'); END;
CREATE TABLE IF NOT EXISTS jt_booking_event_sync (
 scope TEXT NOT NULL,
 provider TEXT NOT NULL,
 last_attempt_at TEXT NOT NULL,
 last_success_at TEXT,
 status TEXT NOT NULL CHECK(status IN ('ok','disabled','unavailable')),
 has_more INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(scope,provider)
);
