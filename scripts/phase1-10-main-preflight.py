#!/usr/bin/env python3
"""Offline-only D1 migration/feature-flag preflight for a PR into main.

This module never connects to Cloudflare or issues D1 remote mutations.
"""
import json
import re
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CF = ROOT / "cloudflare"
files = sorted((CF / "migrations").glob("*.sql"))
assert len(files) == 13, f"Unexpected migration manifest: {len(files)}"
assert len({p.name for p in files}) == len(files), "Repeated migration filename"
for file in files:
    sql = file.read_text(encoding="utf-8")
    without_comments = re.sub(r"(?m)^\s*--.*$", "", sql)
    assert not re.search(r"\b(DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM)\b", without_comments, re.I), file.name

# Start with EXACT production legacy-table DDL observed via Cloudflare D1
# sqlite_master read-only on 2026-12-01. Re-run 0001 against preexisting tables
# to model an empty d1_migrations ledger without creating a second legacy table.
db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys = ON")
db.executescript("""
CREATE TABLE jt_orders (
 id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL, secret_hash TEXT NOT NULL,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE jt_plans (
 id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL, secret_hash TEXT NOT NULL,
 order_lock TEXT, updated_at TEXT NOT NULL
);
CREATE TABLE jt_packages (
 id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL
);
""")
db.execute("INSERT INTO jt_orders(id,payload,secret_hash,created_at,updated_at) VALUES(?,?,?,?,?)",
           ("BASELINE-ROW", "{}", "fixture-only-hash", "2026-12-01T00:00:00Z", "2026-12-01T00:00:00Z"))
db.commit()
for file in files:
    try:
        db.executescript(file.read_text(encoding="utf-8"))
    except sqlite3.DatabaseError as exc:
        raise AssertionError(f"Offline migration {file.name} failed: {exc}") from exc
expected = {
    "jt_orders", "jt_plans", "jt_packages", "jt_checkout_requests", "jt_order_locks",
    "jt_provider_event_inbox", "jt_booking_event_feed", "jt_booking_event_sync",
    "jt_simulated_payments", "jt_simulated_refunds", "jt_phase4_demo_orders",
    "jt_line_cancellations", "jt_line_failure_refunds", "jt_confirm_observations",
    "jt_checkout_selection_consents", "interop_log"
}
tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
assert expected.issubset(tables), sorted(expected - tables)
assert db.execute("SELECT COUNT(*) FROM jt_orders WHERE id='BASELINE-ROW'").fetchone()[0] == 1
assert db.execute("PRAGMA foreign_key_check").fetchall() == []
sync_columns = {row[1] for row in db.execute("PRAGMA table_info(jt_booking_event_sync)")}
assert {"failure_count", "next_attempt_at"}.issubset(sync_columns)
db.close()

prod = json.loads((CF / "wrangler.jsonc").read_text(encoding="utf-8"))
stage = json.loads((CF / "wrangler.phase3-staging.jsonc").read_text(encoding="utf-8"))
assert prod["name"] == "jogjatrip-itinerary"
assert stage["name"] == "jogjatrip-phase3-staging"
assert prod["d1_databases"][0]["database_id"] == "7fa5e947-232d-4cb1-b856-4b194fe16a5b"
assert prod["previews"]["d1_databases"][0]["database_id"] == "64c6f73b-af78-4ea7-b127-8bdfe3fab241"
assert stage["d1_databases"][0]["database_id"] == "80b97a6c-12d6-4906-940f-09af6b9aa9a8"
assert stage.get("preview_urls") is False
assert not any(k in stage for k in ("route", "routes", "env"))
assert stage["vars"]["PAYMENT_MODE"] == "simulated"
for scope, values in [("production", prod["vars"]), ("preview", prod["previews"]["vars"]), ("staging", stage["vars"])]:
    switches = {k:v for k,v in values.items() if k.endswith("ENABLED") or k.endswith("APPROVED") or k == "INTEROP_HOLDS"}
    assert len(switches) == 18, (scope, len(switches))
    assert all(v == "false" for v in switches.values()), scope

evidence = json.loads((CF / "docs" / "contract03-release-evidence.json").read_text(encoding="utf-8"))
assert evidence["status"] == "BLOCKED"
assert evidence["developmentDecision"] == "ACCEPTANCE_DEFERRED_NOT_PASS"
assert len(evidence["e2e"]) == 24 and all(x["status"] == "DEFERRED" for x in evidence["e2e"])
assert len(evidence["independence"]) == 3 and all(x["status"] == "PENDING" for x in evidence["independence"])
assert evidence["productionExecutor"]["status"] == "PENDING"

# Detect GitHub Actions that can deploy on push to main. Dry-runs are allowed.
workflows = ROOT / ".github" / "workflows"
unsafe = []
for file in workflows.glob("*.yml"):
    source = file.read_text(encoding="utf-8")
    push = re.search(r"(?m)^  push:\s*\n(?P<body>(?:^ {4,}.*\n|^\s*\n)*)", source)
    main_push = bool(push and re.search(r"\bmain\b", push.group("body")))
    deploy_commands = [line.strip() for line in source.splitlines()
                       if re.search(r"\bwrangler\s+(deploy|d1\s+migrations\s+apply)\b", line)
                       and "--dry-run" not in line]
    if main_push and deploy_commands:
        unsafe.append((file.name, deploy_commands))
assert not unsafe, f"Workflow can deploy on push/main: {unsafe}"
print(json.dumps({
    "offlineMigrationsApplied": len(files), "existingProductionLegacySchemaModeled": True, "baselineRowPreserved": True,
    "schemaTablesPresent": len(expected), "foreignKeyCheck": "PASS",
    "featureFlags": "18/18 OFF in production, preview and staging",
    "mainPushDeploymentWorkflowCandidates": 0,
    "realProviderAcceptance": "DEFERRED", "release": "BLOCKED",
    "requiresExternalReview": [
        "Cloudflare Workers Builds or external Git webhook automatic triggers",
        "Production D1 migration-history absent; plan schema migration separately",
        "PM and repository-owner integration review and explicit approval"
    ]
}, indent=2))
