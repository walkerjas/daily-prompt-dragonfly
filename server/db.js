import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, "daily-prompt.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  is_live INTEGER NOT NULL DEFAULT 0,
  live_slot INTEGER,
  scheduled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS responses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  person_name TEXT NOT NULL,
  is_anonymous INTEGER NOT NULL DEFAULT 0,
  item_title TEXT NOT NULL,
  item_subtitle TEXT,
  item_type TEXT NOT NULL,
  artwork_url TEXT NOT NULL,
  streaming_services TEXT,
  external_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  response_id INTEGER NOT NULL REFERENCES responses(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reaction_unique ON reactions(response_id, session_id);

CREATE TABLE IF NOT EXISTS shouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  response_id INTEGER NOT NULL REFERENCES responses(id) ON DELETE CASCADE,
  person_name TEXT NOT NULL,
  text TEXT,
  image_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bracket_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visible INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS brackets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'setup',
  capacity INTEGER NOT NULL DEFAULT 8,
  current_round INTEGER NOT NULL DEFAULT 1,
  round_started_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bracket_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bracket_id INTEGER NOT NULL REFERENCES brackets(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subtitle TEXT,
  item_type TEXT NOT NULL,
  artwork_url TEXT,
  seed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS bracket_matchups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bracket_id INTEGER NOT NULL REFERENCES brackets(id) ON DELETE CASCADE,
  round INTEGER NOT NULL,
  position INTEGER NOT NULL,
  entry1_id INTEGER REFERENCES bracket_entries(id) ON DELETE SET NULL,
  entry2_id INTEGER REFERENCES bracket_entries(id) ON DELETE SET NULL,
  winner_id INTEGER REFERENCES bracket_entries(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'open',
  tiebreaker_ends_at TEXT
);

CREATE TABLE IF NOT EXISTS bracket_votes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  matchup_id INTEGER NOT NULL REFERENCES bracket_matchups(id) ON DELETE CASCADE,
  entry_id INTEGER NOT NULL REFERENCES bracket_entries(id),
  session_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_vote_unique ON bracket_votes(matchup_id, session_id);
`);

// Ensure a bracket_settings row exists so /api/bracket/settings never 500s.
const initStmt = db.prepare("INSERT OR IGNORE INTO bracket_settings (id, visible) VALUES (1, 0)");
initStmt.run();

export default db;
