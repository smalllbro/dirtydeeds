import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type { ParseResult, VisitRecord } from '../types';
import { normalizeDomain } from '../privacy/filters';

const CHROME_EPOCH_OFFSET_MS = 11644473600000;
const SAFARI_EPOCH_OFFSET_SEC = 978307200;

let sqlPromise: Promise<SqlJsStatic> | null = null;

function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs(
      typeof window !== 'undefined'
        ? { locateFile: () => './sql-wasm.wasm' }
        : undefined
    );
  }
  return sqlPromise;
}

function isSqliteBuffer(bytes: Uint8Array): boolean {
  if (bytes.length < 16) return false;
  const header = 'SQLite format 3\0';
  for (let i = 0; i < header.length; i++) {
    if (bytes[i] !== header.charCodeAt(i)) return false;
  }
  return true;
}

function listTables(db: Database): Set<string> {
  const res = db.exec("SELECT name FROM sqlite_master WHERE type='table'");
  const tables = new Set<string>();
  if (res.length > 0) {
    for (const row of res[0].values) {
      if (typeof row[0] === 'string') tables.add(row[0]);
    }
  }
  return tables;
}

function parseChromeSqlite(db: Database): ParseResult {
  const visits: VisitRecord[] = [];
  const res = db.exec(`
    SELECT v.id, u.url, u.title, v.visit_time, v.from_visit
    FROM visits v
    JOIN urls u ON v.url = u.id
    WHERE v.visit_time > 0
    ORDER BY v.visit_time ASC
  `);

  if (res.length > 0 && res[0].values.length > 0) {
    for (const row of res[0].values) {
      const id = Number(row[0]);
      const url = String(row[1] ?? '');
      const title = String(row[2] ?? '').trim();
      const rawTime = Number(row[3] ?? 0);
      const fromVisit = Number(row[4] ?? 0);
      const timestamp = Math.floor(rawTime / 1000 - CHROME_EPOCH_OFFSET_MS);
      const domain = normalizeDomain(url);
      if (!domain || !Number.isFinite(timestamp) || timestamp < 946684800000) continue;
      visits.push({
        id,
        url,
        domain,
        title: title || domain,
        timestamp,
        fromVisitId: fromVisit > 0 ? fromVisit : undefined,
        source: 'chrome',
      });
    }
  } else {
    // Fallback to urls table if visits table is empty
    const fallback = db.exec(`
      SELECT id, url, title, last_visit_time
      FROM urls
      WHERE last_visit_time > 0
      ORDER BY last_visit_time ASC
    `);
    if (fallback.length > 0) {
      for (const row of fallback[0].values) {
        const id = Number(row[0]);
        const url = String(row[1] ?? '');
        const title = String(row[2] ?? '').trim();
        const rawTime = Number(row[3] ?? 0);
        const timestamp = Math.floor(rawTime / 1000 - CHROME_EPOCH_OFFSET_MS);
        const domain = normalizeDomain(url);
        if (!domain || !Number.isFinite(timestamp) || timestamp < 946684800000) continue;
        visits.push({
          id,
          url,
          domain,
          title: title || domain,
          timestamp,
          source: 'chrome',
        });
      }
    }
  }

  return {
    visits,
    sourceLabel: 'Chrome / Chromium History',
    rawCount: visits.length,
  };
}

function parseFirefoxSqlite(db: Database): ParseResult {
  const visits: VisitRecord[] = [];
  const res = db.exec(`
    SELECT v.id, p.url, p.title, v.visit_date, v.from_visit
    FROM moz_historyvisits v
    JOIN moz_places p ON v.place_id = p.id
    WHERE v.visit_date > 0
    ORDER BY v.visit_date ASC
  `);

  if (res.length > 0) {
    for (const row of res[0].values) {
      const id = Number(row[0]);
      const url = String(row[1] ?? '');
      const title = String(row[2] ?? '').trim();
      const rawTime = Number(row[3] ?? 0);
      const fromVisit = Number(row[4] ?? 0);
      const timestamp = Math.floor(rawTime / 1000);
      const domain = normalizeDomain(url);
      if (!domain || !Number.isFinite(timestamp) || timestamp < 946684800000) continue;
      visits.push({
        id,
        url,
        domain,
        title: title || domain,
        timestamp,
        fromVisitId: fromVisit > 0 ? fromVisit : undefined,
        source: 'firefox',
      });
    }
  }

  return {
    visits,
    sourceLabel: 'Firefox places.sqlite',
    rawCount: visits.length,
  };
}

function parseSafariSqlite(db: Database): ParseResult {
  const visits: VisitRecord[] = [];
  const res = db.exec(`
    SELECT v.id, i.url, v.title, v.visit_time, v.redirect_source
    FROM history_visits v
    JOIN history_items i ON v.history_item = i.id
    WHERE v.visit_time > 0
    ORDER BY v.visit_time ASC
  `);

  if (res.length > 0) {
    for (const row of res[0].values) {
      const id = Number(row[0]);
      const url = String(row[1] ?? '');
      const title = String(row[2] ?? '').trim();
      const rawSec = Number(row[3] ?? 0);
      const fromVisit = Number(row[4] ?? 0);
      const timestamp = Math.floor((rawSec + SAFARI_EPOCH_OFFSET_SEC) * 1000);
      const domain = normalizeDomain(url);
      if (!domain || !Number.isFinite(timestamp) || timestamp < 946684800000) continue;
      visits.push({
        id,
        url,
        domain,
        title: title || domain,
        timestamp,
        fromVisitId: fromVisit > 0 ? fromVisit : undefined,
        source: 'safari',
      });
    }
  }

  return {
    visits,
    sourceLabel: 'Safari History.db',
    rawCount: visits.length,
  };
}

export function parseTakeoutJson(text: string): ParseResult {
  const parsed: unknown = JSON.parse(text);
  const visits: VisitRecord[] = [];
  let rawItems: Record<string, unknown>[] = [];
  let sourceLabel = 'Google Takeout JSON';

  if (
    parsed &&
    typeof parsed === 'object' &&
    !Array.isArray(parsed) &&
    'Browser History' in parsed &&
    Array.isArray((parsed as Record<string, unknown>)['Browser History'])
  ) {
    rawItems = (parsed as Record<string, Record<string, unknown>[]>)['Browser History'];
    sourceLabel = 'Google Takeout (Chrome History)';
  } else if (Array.isArray(parsed)) {
    rawItems = parsed as Record<string, unknown>[];
    sourceLabel = 'Google Takeout / JSON History';
  } else {
    throw new Error('Unrecognized JSON format. Expected Google Takeout History.json or MyActivity.json.');
  }

  let nextId = 1;
  for (const item of rawItems) {
    const rawUrl = String(item.url ?? item.titleUrl ?? '');
    if (!rawUrl) continue;
    const domain = normalizeDomain(rawUrl);
    if (!domain) continue;

    let rawTitle = String(item.title ?? '').trim();
    rawTitle = rawTitle.replace(/^(Visited|Searched for|Watched)\s+/i, '').trim();

    let timestamp = 0;
    if (typeof item.time_usec === 'number') {
      timestamp = Math.floor(item.time_usec / 1000);
    } else if (typeof item.timestamp === 'number') {
      timestamp = item.timestamp > 1e14 ? Math.floor(item.timestamp / 1000) : item.timestamp;
    } else if (typeof item.time === 'string') {
      const parsedDate = Date.parse(item.time);
      if (!Number.isNaN(parsedDate)) timestamp = parsedDate;
    } else if (typeof item.lastVisitTime === 'number') {
      timestamp = Math.floor(item.lastVisitTime);
    }

    if (!timestamp || timestamp < 946684800000) continue;

    visits.push({
      id: nextId++,
      url: rawUrl,
      domain,
      title: rawTitle || domain,
      timestamp,
      source: 'takeout',
    });
  }

  visits.sort((a, b) => a.timestamp - b.timestamp);

  return {
    visits,
    sourceLabel,
    rawCount: visits.length,
  };
}

export async function parseHistoryBytes(bytes: Uint8Array, fileName = ''): Promise<ParseResult> {
  if (isSqliteBuffer(bytes)) {
    const SQL = await getSqlJs();
    const db = new SQL.Database(bytes);
    try {
      const tables = listTables(db);
      if (tables.has('urls') && tables.has('visits')) {
        return parseChromeSqlite(db);
      }
      if (tables.has('moz_places') && tables.has('moz_historyvisits')) {
        return parseFirefoxSqlite(db);
      }
      if (tables.has('history_items') && tables.has('history_visits')) {
        return parseSafariSqlite(db);
      }
      throw new Error(
        `This SQLite file (${fileName || 'unknown'}) doesn't look like a Chrome, Firefox, or Safari history database.`
      );
    } finally {
      db.close();
    }
  }

  // Otherwise try UTF-8 JSON
  const text = new TextDecoder('utf-8').decode(bytes).trim();
  if (text.startsWith('{') || text.startsWith('[')) {
    return parseTakeoutJson(text);
  }

  throw new Error(
    'Unsupported file format. Drop a Chrome/Edge/Brave "History" file, Firefox "places.sqlite", Safari "History.db", or Google Takeout JSON.'
  );
}

export async function parseHistoryFile(file: File): Promise<ParseResult> {
  const buffer = await file.arrayBuffer();
  return parseHistoryBytes(new Uint8Array(buffer), file.name);
}
