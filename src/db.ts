import Database from 'better-sqlite3';
import { homedir } from 'os';
import { mkdirSync } from 'fs';
import { join } from 'path';

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (db) return db;

  const dbPath = process.env.ATTACHMENT_GUARD_DB_PATH
    ?? join(homedir(), '.attachment-guard', 'data.db');

  // Ensure directory exists
  const dbDir = dbPath.substring(0, dbPath.lastIndexOf('/'));
  mkdirSync(dbDir, { recursive: true });

  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  initSchema(db);
  return db;
}

function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      duration_mins INTEGER,
      message_count INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS attachment_signals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id TEXT NOT NULL,
      pattern TEXT NOT NULL,
      severity TEXT NOT NULL,
      evidence TEXT NOT NULL,
      detected_at TEXT NOT NULL,
      intervention_given TEXT,
      frequency INTEGER DEFAULT 1,
      first_seen TEXT NOT NULL,
      last_seen TEXT NOT NULL,
      UNIQUE(profile_id, pattern)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      profile_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );
  `);
}

export interface SessionRow {
  id: string;
  profile_id: string;
  started_at: string;
  ended_at: string | null;
  duration_mins: number | null;
  message_count: number;
}

export interface AttachmentSignalRow {
  id: number;
  profile_id: string;
  pattern: string;
  severity: string;
  evidence: string;
  detected_at: string;
  intervention_given: string | null;
  frequency: number;
  first_seen: string;
  last_seen: string;
}

export function createSession(id: string, profileId: string): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO sessions (id, profile_id, started_at, message_count)
    VALUES (?, ?, ?, 0)
  `).run(id, profileId, now);
}

export function incrementMessageCount(sessionId: string): void {
  const db = getDb();
  db.prepare(`
    UPDATE sessions SET message_count = message_count + 1 WHERE id = ?
  `).run(sessionId);
}

export function endSession(sessionId: string, profileId: string, durationMins: number): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE sessions SET ended_at = ?, duration_mins = ? WHERE id = ? AND profile_id = ?
  `).run(now, durationMins, sessionId, profileId);
}

export function logMessage(
  sessionId: string,
  profileId: string,
  role: string,
  content: string
): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO messages (session_id, profile_id, role, content, timestamp)
    VALUES (?, ?, ?, ?, ?)
  `).run(sessionId, profileId, role, content, now);
}

export function upsertAttachmentSignal(
  profileId: string,
  pattern: string,
  severity: string,
  evidence: string[],
  interventionGiven?: string
): void {
  const db = getDb();
  const now = new Date().toISOString();
  const evidenceJson = JSON.stringify(evidence);

  const existing = db.prepare(`
    SELECT * FROM attachment_signals WHERE profile_id = ? AND pattern = ?
  `).get(profileId, pattern) as AttachmentSignalRow | undefined;

  if (existing) {
    // Merge evidence (deduplicate)
    const existingEvidence: string[] = JSON.parse(existing.evidence);
    const mergedEvidence = Array.from(new Set([...existingEvidence, ...evidence])).slice(0, 20);

    // Escalate severity if needed
    const severityOrder: Record<string, number> = { watch: 0, concern: 1, alert: 2 };
    const newSeverity =
      severityOrder[severity] > severityOrder[existing.severity]
        ? severity
        : existing.severity;

    db.prepare(`
      UPDATE attachment_signals
      SET severity = ?, evidence = ?, last_seen = ?, frequency = frequency + 1,
          intervention_given = COALESCE(?, intervention_given)
      WHERE profile_id = ? AND pattern = ?
    `).run(
      newSeverity,
      JSON.stringify(mergedEvidence),
      now,
      interventionGiven ?? null,
      profileId,
      pattern
    );
  } else {
    db.prepare(`
      INSERT INTO attachment_signals
        (profile_id, pattern, severity, evidence, detected_at, intervention_given, frequency, first_seen, last_seen)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(profileId, pattern, severity, evidenceJson, now, interventionGiven ?? null, now, now);
  }
}

export function getSignalsForProfile(profileId: string): AttachmentSignalRow[] {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM attachment_signals WHERE profile_id = ? ORDER BY last_seen DESC
  `).all(profileId) as AttachmentSignalRow[];
}

export function getSessionsToday(profileId: string): number {
  const db = getDb();
  const today = new Date().toISOString().substring(0, 10);
  const row = db.prepare(`
    SELECT COUNT(*) as count FROM sessions
    WHERE profile_id = ? AND started_at LIKE ?
  `).get(profileId, `${today}%`) as { count: number };
  return row.count;
}

export function getSessionsThisWeek(profileId: string): SessionRow[] {
  const db = getDb();
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  return db.prepare(`
    SELECT * FROM sessions WHERE profile_id = ? AND started_at >= ? ORDER BY started_at
  `).all(profileId, weekAgo) as SessionRow[];
}

export function getTotalSessions(profileId: string): number {
  const db = getDb();
  const row = db.prepare(`
    SELECT COUNT(*) as count FROM sessions WHERE profile_id = ?
  `).get(profileId) as { count: number };
  return row.count;
}

export function getAvgDurationMins(profileId: string): number {
  const db = getDb();
  const row = db.prepare(`
    SELECT AVG(duration_mins) as avg FROM sessions WHERE profile_id = ? AND duration_mins IS NOT NULL
  `).get(profileId) as { avg: number | null };
  return row.avg ?? 0;
}

export function getRecentSessionsStartingWith(
  profileId: string,
  phrase: string,
  withinDays: number
): number {
  const db = getDb();
  const since = new Date(Date.now() - withinDays * 24 * 60 * 60 * 1000).toISOString();
  // Count sessions where first user message starts with the phrase
  const row = db.prepare(`
    SELECT COUNT(DISTINCT m.session_id) as count
    FROM messages m
    WHERE m.profile_id = ?
      AND m.role = 'user'
      AND LOWER(m.content) LIKE ?
      AND m.timestamp >= ?
  `).get(profileId, `${phrase.toLowerCase()}%`, since) as { count: number };
  return row.count;
}
