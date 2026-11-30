-- Additive event backoff, only apply to reviewed staging before enabling event reader.
ALTER TABLE jt_booking_event_sync ADD COLUMN failure_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE jt_booking_event_sync ADD COLUMN next_attempt_at TEXT;
