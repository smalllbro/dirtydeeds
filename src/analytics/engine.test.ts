import { describe, expect, it } from 'vitest';
import initSqlJs from 'sql.js';
import { generateSampleHistory } from '../demo/sampleData';
import { generateWrappedReport } from './engine';
import { parseHistoryBytes, parseTakeoutJson } from '../parsers/historyParser';
import type { VisitRecord } from '../types';

describe('Year in Tabs analytics & parsers', () => {
  it('generates a complete Wrapped report from sample 2026 data and redacts sensitive/utility visits', () => {
    const sample = generateSampleHistory();
    const report = generateWrappedReport(sample.visits, sample.sourceLabel, {
      strictSfw: true,
      hideUtility: true,
      hiddenDomains: [],
    });

    expect(report.spanLabel).toBe('Your 2026 in Tabs');
    expect(report.totalVisits).toBeGreaterThan(500);
    expect(report.redactedCount).toBeGreaterThan(50);

    // Ensure sensitive/utility domains never leak into topHangouts
    const hangoutDomains = report.topHangouts.map((h) => h.domain);
    expect(hangoutDomains).not.toContain('google.com');
    expect(hangoutDomains).not.toContain('mail.google.com');
    expect(hangoutDomains).not.toContain('secure.chase.com');
    expect(hangoutDomains).not.toContain('mychart.hospital.org');

    // Eras should surface distinct monthly topics
    expect(report.eras.length).toBeGreaterThanOrEqual(4);

    // Deepest Rabbit Hole should reconstruct our 10-step Wikipedia fromVisitId chain
    expect(report.rabbitHole).not.toBeNull();
    expect(report.rabbitHole?.method).toBe('click-chain');
    expect(report.rabbitHole?.totalSteps).toBe(10);
    expect(report.rabbitHole?.steps[0].title.toLowerCase()).toContain('cats knead');
    expect(report.rabbitHole?.steps[report.rabbitHole.steps.length - 1].title.toLowerCase()).toContain('silk');

    // One-Day Obsession should detect Sept 19 Espresso Grinder Day
    expect(report.oneDayObsession).not.toBeNull();
    expect(report.oneDayObsession?.topic.toLowerCase()).toMatch(/grinder|espresso/);

    // Unfinished Loop should detect the revisited sourdough guide
    expect(report.unfinishedLoop).not.toBeNull();
    expect(report.unfinishedLoop?.title.toLowerCase()).toContain('sourdough');
    expect(report.unfinishedLoop?.activeDays).toBeGreaterThanOrEqual(10);
  });

  it('respects user-hidden domains live', () => {
    const sample = generateSampleHistory();
    const initial = generateWrappedReport(sample.visits, sample.sourceLabel, {
      strictSfw: true,
      hideUtility: true,
      hiddenDomains: [],
    });
    const topDomain = initial.topHangouts[0].domain;

    const curated = generateWrappedReport(sample.visits, sample.sourceLabel, {
      strictSfw: true,
      hideUtility: true,
      hiddenDomains: [topDomain],
    });

    expect(curated.topHangouts.map((h) => h.domain)).not.toContain(topDomain);
    expect(curated.redactedCount).toBeGreaterThan(initial.redactedCount);
  });

  it('adapts spanLabel cleanly for Chrome 90-day local histories', () => {
    const now = Date.parse('2026-12-01T12:00:00Z');
    const ninetyDaysAgo = now - 89 * 86400000;
    const visits: VisitRecord[] = [
      {
        id: 1,
        url: 'https://en.wikipedia.org/wiki/Coffee',
        domain: 'en.wikipedia.org',
        title: 'Coffee - Wikipedia',
        timestamp: ninetyDaysAgo,
        source: 'chrome',
      },
      {
        id: 2,
        url: 'https://en.wikipedia.org/wiki/Espresso',
        domain: 'en.wikipedia.org',
        title: 'Espresso - Wikipedia',
        timestamp: now,
        source: 'chrome',
      },
    ];

    const report = generateWrappedReport(visits, 'Chrome', {
      strictSfw: true,
      hideUtility: true,
      hiddenDomains: [],
    });

    expect(report.spanLabel).toBe('Your Last 90 Days in Tabs');
  });

  it('parses Google Takeout Browser History JSON format', () => {
    const json = JSON.stringify({
      'Browser History': [
        {
          title: 'Visited Rust Programming Language',
          url: 'https://www.rust-lang.org/',
          time_usec: 1770000000000000,
        },
        {
          title: 'Watched Sourdough Crumb Video',
          url: 'https://www.youtube.com/watch?v=abc123',
          time_usec: 1770000300000000,
        },
      ],
    });

    const parsed = parseTakeoutJson(json);
    expect(parsed.visits).toHaveLength(2);
    expect(parsed.visits[0].domain).toBe('rust-lang.org');
    expect(parsed.visits[0].title).toBe('Rust Programming Language');
    expect(parsed.visits[1].domain).toBe('youtube.com');
  });

  it('parses a real Chrome SQLite History binary including from_visit links', async () => {
    const SQL = await initSqlJs();
    const db = new SQL.Database();
    db.run(`
      CREATE TABLE urls (id INTEGER PRIMARY KEY, url TEXT, title TEXT, last_visit_time INTEGER);
      CREATE TABLE visits (id INTEGER PRIMARY KEY, url INTEGER, visit_time INTEGER, from_visit INTEGER);
    `);

    const unixMs1 = Date.parse('2026-06-10T01:10:00Z');
    const unixMs2 = Date.parse('2026-06-10T01:14:00Z');
    const toChromeTime = (ms: number) => (ms + 11644473600000) * 1000;

    db.run('INSERT INTO urls VALUES (1, ?, ?, ?)', [
      'https://en.wikipedia.org/wiki/Coffee',
      'Coffee - Wikipedia',
      toChromeTime(unixMs1),
    ]);
    db.run('INSERT INTO urls VALUES (2, ?, ?, ?)', [
      'https://en.wikipedia.org/wiki/Espresso',
      'Espresso - Wikipedia',
      toChromeTime(unixMs2),
    ]);
    db.run('INSERT INTO visits VALUES (10, 1, ?, 0)', [toChromeTime(unixMs1)]);
    db.run('INSERT INTO visits VALUES (11, 2, ?, 10)', [toChromeTime(unixMs2)]);

    const bytes = db.export();
    db.close();

    const parsed = await parseHistoryBytes(bytes, 'History');
    expect(parsed.sourceLabel).toContain('Chrome');
    expect(parsed.visits).toHaveLength(2);
    expect(parsed.visits[0].timestamp).toBe(unixMs1);
    expect(parsed.visits[1].fromVisitId).toBe(10);
  });

  it('parses a real Firefox places.sqlite binary', async () => {
    const SQL = await initSqlJs();
    const db = new SQL.Database();
    db.run(`
      CREATE TABLE moz_places (id INTEGER PRIMARY KEY, url TEXT, title TEXT);
      CREATE TABLE moz_historyvisits (id INTEGER PRIMARY KEY, from_visit INTEGER, place_id INTEGER, visit_date INTEGER);
    `);
    const unixMs = Date.parse('2026-05-05T15:00:00Z');
    db.run('INSERT INTO moz_places VALUES (1, ?, ?)', [
      'https://letterboxd.com/film/chungking-express/',
      'Chungking Express - Letterboxd',
    ]);
    db.run('INSERT INTO moz_historyvisits VALUES (5, 0, 1, ?)', [unixMs * 1000]);

    const bytes = db.export();
    db.close();

    const parsed = await parseHistoryBytes(bytes, 'places.sqlite');
    expect(parsed.sourceLabel).toContain('Firefox');
    expect(parsed.visits).toHaveLength(1);
    expect(parsed.visits[0].domain).toBe('letterboxd.com');
    expect(parsed.visits[0].timestamp).toBe(unixMs);
  });
});
