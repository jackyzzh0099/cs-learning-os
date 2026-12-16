CREATE TABLE bridge_state (
 id INTEGER PRIMARY KEY CHECK(id=1), paused INTEGER NOT NULL DEFAULT 0,
 owner TEXT, until_ms INTEGER DEFAULT 0, published TEXT, pending INTEGER DEFAULT 0,
 attempted TEXT, success TEXT, failed TEXT, error TEXT, failures INTEGER DEFAULT 0,
 retry_ms INTEGER DEFAULT 0
);
INSERT INTO bridge_state(id) VALUES(1);
CREATE TABLE bridge_receipts (
 id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, kind TEXT NOT NULL,
 status TEXT NOT NULL, stamp TEXT NOT NULL, revision INTEGER NOT NULL,
 message TEXT NOT NULL, details TEXT NOT NULL
);
CREATE INDEX bridge_recent ON bridge_receipts(stamp DESC);
