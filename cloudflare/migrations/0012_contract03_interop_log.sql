CREATE TABLE IF NOT EXISTS interop_log (
 log_id TEXT PRIMARY KEY NOT NULL, correlation_id TEXT, trace_id TEXT, event_id TEXT, transaction_id TEXT, request_id TEXT,
 source TEXT NOT NULL, target TEXT NOT NULL, direction TEXT NOT NULL, operation TEXT NOT NULL, contract_version TEXT NOT NULL,
 http_status INTEGER, business_status TEXT, latency_ms INTEGER, retry_count INTEGER NOT NULL DEFAULT 0, error_code TEXT,
 before_json TEXT, after_json TEXT, receiver_action TEXT, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS interop_log_corr ON interop_log(correlation_id,log_id);
CREATE INDEX IF NOT EXISTS interop_log_retention ON interop_log(created_at);
