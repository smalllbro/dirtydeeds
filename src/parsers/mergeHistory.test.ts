import { describe, expect, it } from 'vitest';
import { mergeHistoryFiles, type LoadedHistoryFile } from './mergeHistory';
import { generateWrappedReport } from '../analytics/engine';

describe('mergeHistoryFiles', () => {
  it('rebases visit IDs so fromVisitId chains never collide across files', () => {
    const t0 = Date.parse('2026-04-10T01:00:00Z');
    const chromeFile: LoadedHistoryFile = {
      key: 'chrome:1',
      fileName: 'History',
      sourceLabel: 'Chrome / Chromium History',
      rawCount: 2,
      visits: [
        {
          id: 1,
          url: 'https://en.wikipedia.org/wiki/A',
          domain: 'en.wikipedia.org',
          title: 'Topic A - Wikipedia',
          timestamp: t0,
          source: 'chrome',
        },
        {
          id: 2,
          url: 'https://en.wikipedia.org/wiki/B',
          domain: 'en.wikipedia.org',
          title: 'Topic B - Wikipedia',
          timestamp: t0 + 60_000,
          fromVisitId: 1,
          source: 'chrome',
        },
      ],
    };

    const firefoxFile: LoadedHistoryFile = {
      key: 'firefox:1',
      fileName: 'places.sqlite',
      sourceLabel: 'Firefox places.sqlite',
      rawCount: 2,
      visits: [
        {
          id: 1,
          url: 'https://letterboxd.com/film/one',
          domain: 'letterboxd.com',
          title: 'Film One - Letterboxd',
          timestamp: t0 + 120_000,
          source: 'firefox',
        },
        {
          id: 2,
          url: 'https://letterboxd.com/film/two',
          domain: 'letterboxd.com',
          title: 'Film Two - Letterboxd',
          timestamp: t0 + 180_000,
          fromVisitId: 1,
          source: 'firefox',
        },
      ],
    };

    const merged = mergeHistoryFiles([chromeFile, firefoxFile]);
    expect(merged.visits).toHaveLength(4);
    expect(merged.duplicateCount).toBe(0);
    expect(merged.sourceLabel).toBe('2 files · Chrome / Chromium History + Firefox places.sqlite');

    // All IDs must be unique and each file's fromVisitId must point to its own parent
    const byId = new Map(merged.visits.map((v) => [v.id, v]));
    expect(byId.size).toBe(4);

    const topicB = merged.visits.find((v) => v.title.startsWith('Topic B'))!;
    expect(byId.get(topicB.fromVisitId!)?.title).toBe('Topic A - Wikipedia');

    const filmTwo = merged.visits.find((v) => v.title.startsWith('Film Two'))!;
    expect(byId.get(filmTwo.fromVisitId!)?.title).toBe('Film One - Letterboxd');
  });

  it('deduplicates overlapping Chrome + Google Takeout visits while preserving fromVisitId chains', () => {
    const t0 = Date.parse('2026-08-15T02:00:00Z');
    const takeoutFile: LoadedHistoryFile = {
      key: 'takeout:1',
      fileName: 'History.json',
      sourceLabel: 'Google Takeout (Chrome History)',
      rawCount: 3,
      visits: [
        {
          id: 1,
          url: 'https://en.wikipedia.org/wiki/Start',
          domain: 'en.wikipedia.org',
          title: 'Start - Wikipedia',
          timestamp: t0,
          source: 'takeout',
        },
        {
          id: 2,
          url: 'https://en.wikipedia.org/wiki/Step2',
          domain: 'en.wikipedia.org',
          title: 'Step 2 - Wikipedia',
          timestamp: t0 + 60_000,
          source: 'takeout',
        },
        {
          id: 3,
          url: 'https://en.wikipedia.org/wiki/OlderJan',
          domain: 'en.wikipedia.org',
          title: 'Older Jan Page - Wikipedia',
          timestamp: Date.parse('2026-01-12T10:00:00Z'),
          source: 'takeout',
        },
      ],
    };

    const chromeLocal: LoadedHistoryFile = {
      key: 'chrome:local',
      fileName: 'History',
      sourceLabel: 'Chrome / Chromium History',
      rawCount: 4,
      visits: [
        {
          id: 10,
          url: 'https://en.wikipedia.org/wiki/Start',
          domain: 'en.wikipedia.org',
          title: 'Start - Wikipedia',
          timestamp: t0 + 1000, // 1s difference within 5s bucket
          source: 'chrome',
        },
        {
          id: 11,
          url: 'https://en.wikipedia.org/wiki/Step2',
          domain: 'en.wikipedia.org',
          title: 'Step 2 - Wikipedia',
          timestamp: t0 + 60_500,
          fromVisitId: 10,
          source: 'chrome',
        },
        {
          id: 12,
          url: 'https://en.wikipedia.org/wiki/Step3',
          domain: 'en.wikipedia.org',
          title: 'Step 3 - Wikipedia',
          timestamp: t0 + 120_000,
          fromVisitId: 11,
          source: 'chrome',
        },
        {
          id: 13,
          url: 'https://en.wikipedia.org/wiki/Step4',
          domain: 'en.wikipedia.org',
          title: 'Step 4 - Wikipedia',
          timestamp: t0 + 180_000,
          fromVisitId: 12,
          source: 'chrome',
        },
      ],
    };

    const merged = mergeHistoryFiles([takeoutFile, chromeLocal]);
    expect(merged.duplicateCount).toBe(2);
    expect(merged.visits).toHaveLength(5);

    // Ensure the full 4-step click-chain Rabbit Hole still reconstructs after deduping!
    const report = generateWrappedReport(merged.visits, merged.sourceLabel, {
      strictSfw: true,
      hideUtility: true,
      hiddenDomains: [],
    });
    expect(report.rabbitHole).not.toBeNull();
    expect(report.rabbitHole?.method).toBe('click-chain');
    expect(report.rabbitHole?.totalSteps).toBe(4);
  });
});
