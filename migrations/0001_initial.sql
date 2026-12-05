PRAGMA foreign_keys=ON;
CREATE TABLE admin (id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, verifier TEXT NOT NULL, signing TEXT NOT NULL);
CREATE TABLE credentials (id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, kind TEXT NOT NULL CHECK(kind IN ('session','token')), scope TEXT NOT NULL CHECK(scope IN ('admin','read','write')), label TEXT NOT NULL, created INTEGER NOT NULL, last_seen INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX credentials_expiry ON credentials(expires);
CREATE TABLE limits (bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, until_ms INTEGER NOT NULL);
CREATE TABLE records (id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, value TEXT NOT NULL CHECK(json_valid(value)), version INTEGER NOT NULL CHECK(version>0), created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE INDEX records_kind ON records(kind,title);
CREATE TABLE journal (revision INTEGER PRIMARY KEY, ticket TEXT NOT NULL UNIQUE, actor TEXT NOT NULL, source TEXT NOT NULL, stamp TEXT NOT NULL, diff TEXT NOT NULL CHECK(json_valid(diff)));
CREATE INDEX journal_stamp ON journal(stamp);
