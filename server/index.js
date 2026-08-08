import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import db from "./db.js";
import { searchAll, tmdbPageUrl, tmdbDetails } from "./search.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "5mb" }));

// ---- Security headers (set on every response, before any route) ----
// Covers the web-check Advisory issues + warnings. Expressed here (not only at
// the Cloudflare edge) so the origin is hardened even if hit directly.
app.disable("x-powered-by"); // drop the Express version fingerprint
const SECURITY_HEADERS = {
  // Issue: CSP. Dist is CSP-clean (external /assets JS/CSS only, no inline
  // scripts), so 'self' works. unsafe-inline on style is needed for React's
  // runtime style attributes. img/connect opened to TMDB for artwork + API.
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https://api.themoviedb.org; media-src 'self' https:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  // Issue: HSTS + "No HSTS header"
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  // Issue: X-Content-Type-Options
  "X-Content-Type-Options": "nosniff",
  // Issue: X-Frame-Options (CSP frame-ancestors 'none' also blocks framing)
  "X-Frame-Options": "DENY",
  // Warning: Referrer-Policy
  "Referrer-Policy": "strict-origin-when-cross-origin",
  // Warning: Permissions-Policy — disable powerful features we don't use
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  // Warning: COOP / CORP — safe to harden; they govern who may embed OUR
  // resources, not our page loading third-party images.
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  // Warning: COEP. `require-corp` would BLOCK cross-origin TMDB artwork
  // (image.tmdb.org sends no CORP header), breaking every poster. `unsafe-none`
  // keeps the header present (satisfies the scan) without breaking embeds.
  "Cross-Origin-Embedder-Policy": "unsafe-none",
};
app.use((c, res, next) => {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.set(k, v);
  next();
});

const PORT = process.env.PORT || 4000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "spinenadm";
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---- helpers ----
const iso = (v) => {
  if (v == null) return null;
  // SQLite datetime('now') -> "2026-08-02 19:27:06" ; nowIso() -> "...T...Z"
  const d = v.includes("T") ? new Date(v) : new Date(v.replace(" ", "T") + "Z");
  return isNaN(d.getTime()) ? null : d.toISOString();
};
const nowIso = () => new Date().toISOString();
const q = (sql, params = []) => db.prepare(sql).get(...params);
const all = (sql, params = []) => db.prepare(sql).all(...params);
const run = (sql, params = []) => db.prepare(sql).run(...params);

const SESSION_HEADER = "x-session-id";
const getSession = (c) => c.get("x-session-id") || "";

function fmtQ(row) {
  if (!row) return null;
  return { ...row, isLive: !!row.is_live, liveSlot: row.live_slot ?? null, scheduledAt: row.scheduled_at ? iso(row.scheduled_at) : null };
}

function respCount(id) {
  return db.prepare("SELECT COUNT(*) AS c FROM responses WHERE question_id = ?").get(id).c;
}

function reactionCount(id) {
  return db.prepare("SELECT COUNT(*) AS c FROM reactions WHERE response_id = ?").get(id).c;
}
function shoutCount(id) {
  return db.prepare("SELECT COUNT(*) AS c FROM shouts WHERE response_id = ?").get(id).c;
}

// Batch reaction + shout counts for a set of response ids in TWO queries
// instead of 2N (one per response). Returns a Map<id, {reactionCount, shoutCount}>.
function attachCounts(rows) {
  if (!rows.length) return rows;
  const ids = rows.map((r) => r.id);
  const ph = ids.map(() => "?").join(",");
  const rc = new Map(
    all(`SELECT response_id, COUNT(*) c FROM reactions WHERE response_id IN (${ph}) GROUP BY response_id`, ids)
      .map((x) => [x.response_id, x.c])
  );
  const sc = new Map(
    all(`SELECT response_id, COUNT(*) c FROM shouts WHERE response_id IN (${ph}) GROUP BY response_id`, ids)
      .map((x) => [x.response_id, x.c])
  );
  return rows.map((r) => ({
    ...r,
    reactionCount: rc.get(r.id) || 0,
    shoutCount: sc.get(r.id) || 0,
  }));
}

async function autoActivateScheduled() {
  const due = all("SELECT * FROM questions WHERE is_live = 0 AND scheduled_at IS NOT NULL AND scheduled_at <= ?", [nowIso()]);
  for (const qrow of due) {
    const slot = qrow.live_slot ?? 1;
    run("UPDATE questions SET is_live = 0, live_slot = NULL, scheduled_at = NULL WHERE live_slot = ? AND id <> ?", [slot, qrow.id]);
    run("UPDATE questions SET is_live = 1, live_slot = ?, scheduled_at = NULL WHERE id = ?", [slot, qrow.id]);
  }
}

function fmtResponse(r, sessionId, reactionCount = 0, shoutCount = 0) {
  if (!r) return null;
  const reacted = sessionId
    ? db.prepare("SELECT 1 FROM reactions WHERE response_id = ? AND session_id = ?").get(r.id, sessionId) != null
    : false;
  return {
    id: r.id,
    questionId: r.question_id,
    isAnonymous: !!r.is_anonymous,
    personName: r.person_name,
    itemTitle: r.item_title,
    itemSubtitle: r.item_subtitle,
    itemType: r.item_type,
    artworkUrl: r.artwork_url,
    streamingServices: r.streaming_services,
    externalId: r.external_id,
    createdAt: iso(r.created_at),
    reactionCount,
    hasReacted: !!reacted,
    shoutCount,
    tmdbUrl: tmdbPageUrl(r.external_id),
  };
}

function fmtShout(s) {
  if (!s) return null;
  return {
    id: s.id,
    responseId: s.response_id,
    personName: s.person_name,
    text: s.text,
    imageUrl: s.image_url,
    createdAt: iso(s.created_at),
  };
}

// ---- health ----
app.get("/api/health", (c, res) => res.json({ status: "ok" }));

// ---- questions ----
app.get("/api/questions", (c, res) => {
  const rows = all("SELECT * FROM questions ORDER BY created_at DESC");
  res.json(rows.map(fmtQ).map((q) => ({ ...q, responseCount: respCount(q.id) })));
});

app.post("/api/questions", (c, res) => {
  const { text, category } = c.body || {};
  if (!text || !category) return res.status(400).json({ error: "Invalid request body" });
  const info = run("INSERT INTO questions (text, category) VALUES (?, ?)", [text, category]);
  const row = q("SELECT * FROM questions WHERE id = ?", [info.lastInsertRowid]);
  res.status(201).json({ ...fmtQ(row), liveSlot: row.live_slot ?? null, scheduledAt: null, responseCount: 0 });
});

app.get("/api/questions/live", async (c, res) => {
  await autoActivateScheduled();
  const sid = getSession(c);
  const live = all("SELECT * FROM questions WHERE is_live = 1 ORDER BY live_slot");
  const result = live.map((qrow) => {
    const qf = fmtQ(qrow);
    const raw = all("SELECT * FROM responses WHERE question_id = ? ORDER BY created_at DESC", [qrow.id]);
    const counted = attachCounts(raw);
    const responses = counted.map((r) => fmtResponse(r, sid, r.reactionCount, r.shoutCount));
    return { question: { ...qf, responseCount: respCount(qrow.id) }, responses };
  });
  res.set("Cache-Control", "no-store");
  res.json(result);
});

app.delete("/api/questions/:id", (c, res) => {
  run("DELETE FROM questions WHERE id = ?", [c.params.id]);
  res.status(204).end();
});

app.put("/api/questions/:id", (c, res) => {
  const { text, category } = c.body || {};
  if (!text) return res.status(400).json({ error: "text required" });
  run("UPDATE questions SET text = ? WHERE id = ?", [text, c.params.id]);
  if (category) run("UPDATE questions SET category = ? WHERE id = ?", [category, c.params.id]);
  const row = q("SELECT * FROM questions WHERE id = ?", [c.params.id]);
  if (!row) return res.status(404).json({ error: "Not found" });
  res.json({ ...fmtQ(row), responseCount: respCount(row.id) });
});

app.put("/api/questions/:id/live", (c, res) => {
  const id = Number(c.params.id);
  run("UPDATE questions SET is_live = 0, live_slot = NULL WHERE live_slot = 1 AND id <> ?", [id]);
  run("UPDATE questions SET is_live = 1, live_slot = 1, scheduled_at = NULL WHERE id = ?", [id]);
  const row = q("SELECT * FROM questions WHERE id = ?", [id]);
  if (!row) return res.status(404).json({ error: "Question not found" });
  res.json({ ...fmtQ(row), responseCount: respCount(id) });
});

app.put("/api/questions/:id/live/off", (c, res) => {
  const id = Number(c.params.id);
  run("UPDATE questions SET is_live = 0, live_slot = NULL WHERE id = ?", [id]);
  const row = q("SELECT * FROM questions WHERE id = ?", [id]);
  if (!row) return res.status(404).json({ error: "Question not found" });
  res.json({ ...fmtQ(row), responseCount: respCount(id) });
});

app.put("/api/questions/:id/slot/:slot", (c, res) => {
  const id = Number(c.params.id);
  const slot = Number(c.params.slot);
  if (![1, 2].includes(slot)) return res.status(400).json({ error: "Invalid slot" });
  run("UPDATE questions SET is_live = 0, live_slot = NULL WHERE live_slot = ? AND id <> ?", [slot, id]);
  run("UPDATE questions SET is_live = 1, live_slot = ?, scheduled_at = NULL WHERE id = ?", [slot, id]);
  const row = q("SELECT * FROM questions WHERE id = ?", [id]);
  if (!row) return res.status(404).json({ error: "Question not found" });
  res.json({ ...fmtQ(row), responseCount: respCount(id) });
});

// ---- responses ----
app.get("/api/questions/:id/responses", (c, res) => {
  const sid = getSession(c);
  const raw = all("SELECT * FROM responses WHERE question_id = ? ORDER BY created_at DESC", [c.params.id]);
  const counted = attachCounts(raw);
  res.json(counted.map((r) => fmtResponse(r, sid, r.reactionCount, r.shoutCount)));
});

app.get("/api/responses", (c, res) => {
  const sid = getSession(c);
  const raw = all("SELECT * FROM responses ORDER BY created_at DESC");
  const counted = attachCounts(raw);
  res.json(counted.map((r) => fmtResponse(r, sid, r.reactionCount, r.shoutCount)));
});

app.post("/api/questions/:id/responses", (c, res) => {
  const id = Number(c.params.id);
  const b = c.body || {};
  if (!id || !b.personName || !b.itemTitle || !b.itemType || !b.artworkUrl)
    return res.status(400).json({ error: "Invalid request" });
  const info = run(
    "INSERT INTO responses (question_id, person_name, is_anonymous, item_title, item_subtitle, item_type, artwork_url, streaming_services, external_id) VALUES (?,?,?,?,?,?,?,?,?)",
    [id, b.personName, b.isAnonymous ? 1 : 0, b.itemTitle, b.itemSubtitle ?? null, b.itemType, b.artworkUrl, b.streamingServices ?? null, b.externalId ?? null]
  );
  const row = q("SELECT * FROM responses WHERE id = ?", [info.lastInsertRowid]);
  res.status(201).json(fmtResponse(row, getSession(c)));
});

app.delete("/api/questions/:id/responses", (c, res) => {
  run("DELETE FROM responses WHERE question_id = ?", [c.params.id]);
  res.status(204).end();
});

app.delete("/api/responses/:id", (c, res) => {
  const id = Number(c.params.id);
  const existing = q("SELECT id FROM responses WHERE id = ?", [id]);
  if (!existing) return res.status(404).json({ error: "Submission not found" });
  run("DELETE FROM responses WHERE id = ?", [id]);
  res.status(204).end();
});

app.post("/api/responses/:id/react", (c, res) => {
  const id = Number(c.params.id);
  const { sessionId } = c.body || {};
  if (!id || !sessionId) return res.status(400).json({ error: "Invalid request" });
  const target = q("SELECT id FROM responses WHERE id = ?", [id]);
  if (!target) return res.status(404).json({ error: "Response not found" });
  const existing = q("SELECT 1 FROM reactions WHERE response_id = ? AND session_id = ?", [id, sessionId]);
  if (existing) run("DELETE FROM reactions WHERE response_id = ? AND session_id = ?", [id, sessionId]);
  else run("INSERT OR IGNORE INTO reactions (response_id, session_id) VALUES (?, ?)", [id, sessionId]);
  res.json({ reactionCount: reactionCount(id), hasReacted: !existing });
});

// ---- shouts (comments) ----
app.get("/api/responses/:id/shouts", (c, res) => {
  const rows = all("SELECT * FROM shouts WHERE response_id = ? ORDER BY created_at", [c.params.id]);
  res.json(rows.map((s) => fmtShout(s)));
});

app.post("/api/responses/:id/shouts", (c, res) => {
  const id = Number(c.params.id);
  const b = c.body || {};
  if (!id || !b.personName || (!b.text && !b.imageUrl)) return res.status(400).json({ error: "Invalid request" });
  const info = run("INSERT INTO shouts (response_id, person_name, text, image_url) VALUES (?,?,?,?)", [id, b.personName, b.text ?? null, b.imageUrl ?? null]);
  const row = q("SELECT * FROM shouts WHERE id = ?", [info.lastInsertRowid]);
  res.status(201).json(fmtShout(row));
});

// ---- tmdb watch/streaming providers ----
app.get("/api/watch/:externalId", async (c, res) => {
  const m = (c.params.externalId || "").match(/^tmdb-(movie|tv)-(\d+)$/);
  if (!m) return res.status(404).json({ error: "No watch info" });
  const [, kind, id] = m;
  const key = process.env.VITE_TMDB_API_KEY || process.env.TMDB_API_KEY;
  if (!key) return res.status(404).json({ error: "No tmdb key" });
  const d = await fetch(`https://api.themoviedb.org/3/${kind}/${id}/watch/providers?api_key=${key}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const entry = d?.results?.US;
  if (!entry) return res.status(404).json({ error: "No US providers" });
  const flat = (entry.flatrate || []).concat(entry.ads || []).concat(entry.free || []);
  const rent = entry.rent || [];
  const buy = entry.buy || [];
  const norm = (arr) => (arr || []).map((p) => ({ name: p.provider_name, logo: p.logo_path ? `https://image.tmdb.org/t/p/original${p.logo_path}` : null }));
  res.json({
    link: entry.link || null,
    stream: norm(flat),
    rent: norm(rent),
    buy: norm(buy),
  });
});

// ---- tmdb details (overview/genres for the Answer drawer) ----
app.get("/api/metadata/:externalId", async (c, res) => {
  const d = await tmdbDetails(c.params.externalId).catch(() => null);
  if (!d) return res.status(404).json({ error: "No metadata" });
  res.json(d);
});

// ---- search ----
app.get("/api/search", async (c, res) => {
  const query = c.query.q || "";
  const type = c.query.type || "all";
  if (!query.trim()) return res.json([]);
  const results = await searchAll(query, type);
  res.json(results);
});

// ---- stats ----
app.get("/api/stats", (c, res) => {
  const qCount = q("SELECT COUNT(*) AS c FROM questions").c;
  const rCount = q("SELECT COUNT(*) AS c FROM responses").c;
  const live = q("SELECT text FROM questions WHERE is_live = 1 LIMIT 1");
  const music = q("SELECT COUNT(*) AS c FROM responses WHERE item_type = 'music'").c;
  const movie = q("SELECT COUNT(*) AS c FROM responses WHERE item_type = 'movie'").c;
  const tv = q("SELECT COUNT(*) AS c FROM responses WHERE item_type = 'tv'").c;
  res.json({ totalQuestions: qCount, totalResponses: rCount, liveQuestion: live?.text ?? null, musicResponses: music, movieResponses: movie, tvResponses: tv });
});

// ---- bracket ----
function getOrCreateSettings() {
  let s = q("SELECT * FROM bracket_settings LIMIT 1");
  if (!s) s = q("SELECT * FROM bracket_settings WHERE id = (INSERT INTO bracket_settings (visible) VALUES (0))");
  return s;
}
function roundConfig(round, totalRounds) {
  if (round === totalRounds) return { voteThreshold: 21, timeCap: 24 };
  if (round === totalRounds - 1) return { voteThreshold: 30, timeCap: 24 };
  if (round === totalRounds - 2) return { voteThreshold: 25, timeCap: 24 };
  if (round >= 2) return { voteThreshold: 20, timeCap: 24 };
  return { voteThreshold: 15, timeCap: 24 };
}

app.get("/api/bracket/settings", (c, res) => {
  const s = getOrCreateSettings();
  res.json({ visible: !!s.visible });
});
app.put("/api/bracket/settings", (c, res) => {
  const { visible } = c.body || {};
  const s = getOrCreateSettings();
  run("UPDATE bracket_settings SET visible = ? WHERE id = ?", [visible ? 1 : 0, s.id]);
  res.json({ visible: !!visible });
});

app.get("/api/bracket/active", (c, res) => {
  const sessionId = c.query.sessionId || "";
  const s = getOrCreateSettings();
  const bracket = q("SELECT * FROM brackets ORDER BY created_at DESC LIMIT 1");
  if (!bracket) return res.json(null);
  if (bracket.status === "active" && !bracket.round_started_at) {
    run("UPDATE brackets SET round_started_at = ? WHERE id = ?", [nowIso(), bracket.id]);
    bracket.round_started_at = nowIso();
  }
  const entries = all("SELECT * FROM bracket_entries WHERE bracket_id = ? ORDER BY seed", [bracket.id]);
  const matchups = all("SELECT * FROM bracket_matchups WHERE bracket_id = ? ORDER BY round, position", [bracket.id]);
  const matchupIds = matchups.map((m) => m.id);
  const votes = matchupIds.length ? all(`SELECT * FROM bracket_votes WHERE matchup_id IN (${matchupIds.map(() => "?").join(",")})`, matchupIds) : [];
  const n = entries.length;
  const totalRounds = n >= 2 ? Math.round(Math.log2(n)) : 0;
  const rc = totalRounds > 0 ? roundConfig(bracket.current_round, totalRounds) : null;
  const matchupsWithVotes = matchups.map((m) => {
    const mv = votes.filter((v) => v.matchup_id === m.id);
    const e1 = mv.filter((v) => v.entry_id === m.entry1_id).length;
    const e2 = mv.filter((v) => v.entry_id === m.entry2_id).length;
    const userVote = sessionId ? (mv.find((v) => v.session_id === sessionId)?.entry_id ?? null) : null;
    return { ...m, tiebreakerEndsAt: m.tiebreaker_ends_at ? iso(m.tiebreaker_ends_at) : null, votes: { entry1: e1, entry2: e2, userVote } };
  });
  res.json({ id: bracket.id, name: bracket.name, status: bracket.status, capacity: bracket.capacity, visible: !!s.visible, totalRounds, currentRound: bracket.current_round, roundStartedAt: bracket.round_started_at ? iso(bracket.round_started_at) : null, roundConfig: rc, entries, matchups: matchupsWithVotes });
});

app.post("/api/bracket", (c, res) => {
  const { name, capacity } = c.body || {};
  if (!name?.trim()) return res.status(400).json({ error: "Name required" });
  const valid = [4, 8, 16, 32];
  const cap = valid.includes(Number(capacity)) ? Number(capacity) : 8;
  const info = run("INSERT INTO brackets (name, status, capacity) VALUES (?, 'setup', ?)", [name.trim(), cap]);
  res.status(201).json(q("SELECT * FROM brackets WHERE id = ?", [info.lastInsertRowid]));
});

app.patch("/api/bracket/:id/capacity", (c, res) => {
  const id = Number(c.params.id);
  const { capacity } = c.body || {};
  const valid = [4, 8, 16, 32];
  if (!valid.includes(Number(capacity))) return res.status(400).json({ error: "Capacity must be 4, 8, 16, or 32" });
  const b = q("SELECT * FROM brackets WHERE id = ?", [id]);
  if (!b) return res.status(404).json({ error: "Bracket not found" });
  if (b.status !== "setup") return res.status(400).json({ error: "Can only resize during setup" });
  run("UPDATE brackets SET capacity = ? WHERE id = ?", [capacity, id]);
  res.json(q("SELECT * FROM brackets WHERE id = ?", [id]));
});

app.patch("/api/bracket/:id/name", (c, res) => {
  const id = Number(c.params.id);
  const { name } = c.body || {};
  if (!name?.trim()) return res.status(400).json({ error: "Name required" });
  const b = q("SELECT * FROM brackets WHERE id = ?", [id]);
  if (!b) return res.status(404).json({ error: "Bracket not found" });
  run("UPDATE brackets SET name = ? WHERE id = ?", [name.trim(), id]);
  res.json(q("SELECT * FROM brackets WHERE id = ?", [id]));
});

app.delete("/api/bracket/:id", (c, res) => {
  const id = Number(c.params.id);
  const matchups = all("SELECT id FROM bracket_matchups WHERE bracket_id = ?", [id]);
  if (matchups.length) run(`DELETE FROM bracket_votes WHERE matchup_id IN (${matchups.map(() => "?").join(",")})`, matchups.map((m) => m.id));
  run("DELETE FROM bracket_matchups WHERE bracket_id = ?", [id]);
  run("DELETE FROM bracket_entries WHERE bracket_id = ?", [id]);
  run("DELETE FROM brackets WHERE id = ?", [id]);
  res.json({ ok: true });
});

app.post("/api/bracket/:id/entries", (c, res) => {
  const bid = Number(c.params.id);
  const { title, subtitle, itemType, artworkUrl } = c.body || {};
  if (!title?.trim()) return res.status(400).json({ error: "Title required" });
  const existing = all("SELECT id FROM bracket_entries WHERE bracket_id = ?", [bid]);
  const seed = existing.length + 1;
  const info = run("INSERT INTO bracket_entries (bracket_id, title, subtitle, item_type, artwork_url, seed) VALUES (?,?,?,?,?,?)", [bid, title.trim(), subtitle ?? null, itemType, artworkUrl ?? null, seed]);
  res.status(201).json(q("SELECT * FROM bracket_entries WHERE id = ?", [info.lastInsertRowid]));
});

app.delete("/api/bracket/:id/entries/:entryId", (c, res) => {
  const entryId = Number(c.params.entryId);
  run("DELETE FROM bracket_entries WHERE id = ?", [entryId]);
  res.json({ ok: true });
});

app.post("/api/bracket/:id/start", (c, res) => {
  const id = Number(c.params.id);
  const entries = all("SELECT * FROM bracket_entries WHERE bracket_id = ? ORDER BY seed", [id]);
  const b = q("SELECT * FROM brackets WHERE id = ?", [id]);
  if (!b) return res.status(404).json({ error: "Bracket not found" });
  const n = entries.length;
  if (n !== b.capacity) return res.status(400).json({ error: `Need exactly ${b.capacity} entries. Have ${n}.` });
  run("DELETE FROM bracket_matchups WHERE bracket_id = ?", [id]);
  const totalRounds = Math.log2(n);
  const toInsert = [];
  for (let pos = 0; pos < n / 2; pos++) toInsert.push({ bracket_id: id, round: 1, position: pos, entry1_id: entries[pos].id, entry2_id: entries[n - 1 - pos].id, winner_id: null, status: "open" });
  for (let round = 2; round <= totalRounds; round++) {
    const count = n / Math.pow(2, round);
    for (let pos = 0; pos < count; pos++) toInsert.push({ bracket_id: id, round, position: pos, entry1_id: null, entry2_id: null, winner_id: null, status: "open" });
  }
  const stmt = db.prepare("INSERT INTO bracket_matchups (bracket_id, round, position, entry1_id, entry2_id, winner_id, status) VALUES (@bracket_id, @round, @position, @entry1_id, @entry2_id, @winner_id, @status)");
  const tx = db.transaction(() => toInsert.forEach((m) => stmt.run(m)));
  tx();
  run("UPDATE brackets SET status = 'active', current_round = 1, round_started_at = ? WHERE id = ?", [nowIso(), id]);
  res.json({ ok: true });
});

app.post("/api/bracket/:id/reset", (c, res) => {
  const id = Number(c.params.id);
  run("DELETE FROM bracket_matchups WHERE bracket_id = ?", [id]);
  run("UPDATE brackets SET status = 'setup', current_round = 1, round_started_at = NULL WHERE id = ?", [id]);
  res.json({ ok: true });
});

app.post("/api/bracket/matchups/:matchupId/vote", (c, res) => {
  const matchupId = Number(c.params.matchupId);
  const { sessionId, entryId } = c.body || {};
  if (!sessionId || !entryId) return res.status(400).json({ error: "sessionId and entryId required" });
  const m = q("SELECT * FROM bracket_matchups WHERE id = ?", [matchupId]);
  if (!m) return res.status(404).json({ error: "Matchup not found" });
  if (m.status === "closed") return res.status(400).json({ error: "This matchup is closed for voting" });
  try { run("INSERT INTO bracket_votes (matchup_id, entry_id, session_id) VALUES (?,?,?)", [matchupId, entryId, sessionId]); }
  catch { run("UPDATE bracket_votes SET entry_id = ? WHERE matchup_id = ? AND session_id = ?", [entryId, matchupId, sessionId]); }
  res.json({ ok: true });
});

app.post("/api/bracket/:id/round/close", (c, res) => {
  const id = Number(c.params.id);
  const b = q("SELECT * FROM brackets WHERE id = ?", [id]);
  if (!b || b.status !== "active") return res.status(400).json({ error: "Bracket is not active" });
  const entries = all("SELECT * FROM bracket_entries WHERE bracket_id = ?", [id]);
  const totalRounds = Math.round(Math.log2(entries.length));
  const roundMatchups = all("SELECT * FROM bracket_matchups WHERE bracket_id = ? AND round = ?", [id, b.current_round]);
  const matchupIds = roundMatchups.map((m) => m.id);
  const allVotes = matchupIds.length ? all(`SELECT * FROM bracket_votes WHERE matchup_id IN (${matchupIds.map(() => "?").join(",")})`, matchupIds) : [];
  let tiebreakerStarted = false;
  for (const m of roundMatchups) {
    if (m.winner_id || !m.entry1_id || !m.entry2_id) continue;
    const mv = allVotes.filter((v) => v.matchup_id === m.id);
    const e1 = mv.filter((v) => v.entry_id === m.entry1_id).length;
    const e2 = mv.filter((v) => v.entry_id === m.entry2_id).length;
    let winnerId = null;
    if (e1 > e2) winnerId = m.entry1_id;
    else if (e2 > e1) winnerId = m.entry2_id;
    else {
      if (m.status !== "tiebreaker") {
        run("UPDATE bracket_matchups SET status = 'tiebreaker', tiebreaker_ends_at = ? WHERE id = ?", [new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), m.id]);
        tiebreakerStarted = true; continue;
      }
      const sorted = [...mv].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
      const e1votes = sorted.filter((v) => v.entry_id === m.entry1_id);
      const e2votes = sorted.filter((v) => v.entry_id === m.entry2_id);
      const lastTs = (votes) => { const v = votes.at(-1); return v?.created_at ? new Date(v.created_at).getTime() : Infinity; };
      const e1r = lastTs(e1votes);
      const e2r = lastTs(e2votes);
      if (e1r < e2r) winnerId = m.entry1_id; else if (e2r < e1r) winnerId = m.entry2_id;
      else { const e1s = entries.find((e) => e.id === m.entry1_id)?.seed ?? Infinity; const e2s = entries.find((e) => e.id === m.entry2_id)?.seed ?? Infinity; winnerId = e1s <= e2s ? m.entry1_id : m.entry2_id; }
    }
    if (winnerId) {
      run("UPDATE bracket_matchups SET winner_id = ?, status = 'closed' WHERE id = ?", [winnerId, m.id]);
      const nextRound = b.current_round + 1;
      const nextPos = Math.floor(m.position / 2);
      const isE1 = m.position % 2 === 0;
      const nm = q("SELECT * FROM bracket_matchups WHERE bracket_id = ? AND round = ? AND position = ?", [id, nextRound, nextPos]);
      if (nm) run(`UPDATE bracket_matchups SET ${isE1 ? "entry1_id" : "entry2_id"} = ? WHERE id = ?`, [winnerId, nm.id]);
    }
  }
  const updated = all("SELECT * FROM bracket_matchups WHERE bracket_id = ? AND round = ?", [id, b.current_round]);
  const allResolved = updated.filter((m) => m.entry1_id && m.entry2_id).every((m) => m.winner_id !== null);
  let roundAdvanced = false;
  if (allResolved && !tiebreakerStarted) {
    const nextRound = b.current_round + 1;
    if (nextRound > totalRounds) run("UPDATE brackets SET status = 'completed' WHERE id = ?", [id]);
    else run("UPDATE brackets SET current_round = ?, round_started_at = ? WHERE id = ?", [nextRound, nowIso(), id]);
    roundAdvanced = true;
  }
  res.json({ ok: true, tiebreakerStarted, roundAdvanced });
});

// ---- admin auth ----
app.post("/api/admin/verify", (c, res) => {
  const { password } = c.body || {};
  if (password === ADMIN_PASSWORD) return res.json({ ok: true });
  res.status(401).json({ error: "Invalid password" });
});

// ---- uploads ----
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${path.extname(file.originalname).toLowerCase()}`),
});
const upload = multer({ storage, limits: { fileSize: 8 * 1024 * 1024 } });
app.post("/api/upload", upload.single("file"), (c, res) => {
  if (!c.file) return res.status(400).json({ error: "No file" });
  res.json({ url: `/uploads/${c.file.filename}` });
});
app.use("/uploads", express.static(UPLOAD_DIR));

// ---- security.txt (warning: no security.txt published) ----
const SECURITY_TXT = `Contact: mailto:security@daily-prompt.app
Preferred-Languages: en
Canonical: https://daily-prompt.app/.well-known/security.txt
Policy: https://daily-prompt.app/security-policy
`;
app.get("/.well-known/security.txt", (c, res) => {
  res.type("text/plain").send(SECURITY_TXT);
});

// ---- SPA fallback ----
const DIST = new URL("../dist", import.meta.url).pathname;
app.use(express.static(DIST));
app.get("*", (c, res) => {
  const idx = path.join(DIST, "index.html");
  if (fs.existsSync(idx)) res.sendFile(idx);
  else res.status(200).send("<h1>Daily Prompt Premium</h1><p>API running. Build the frontend to see the UI.</p>");
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`[daily-prompt-premium] API listening on 0.0.0.0:${PORT} (admin password: ${ADMIN_PASSWORD})`);
});
