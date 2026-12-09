import type {
  CategoryStat,
  CuriosityArchetype,
  DayVsNight,
  DomainStat,
  MonthlyEra,
  OneDayObsession,
  PrivacyConfig,
  RabbitHole,
  RabbitHoleStep,
  UnfinishedLoop,
  VisitRecord,
  WrappedReport,
} from '../types';
import {
  applyPrivacyFilter,
  categorizeVisit,
  prettyDomainLabel,
} from '../privacy/filters';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'about', 'into',
  'have', 'what', 'when', 'where', 'which', 'their', 'there', 'will', 'would',
  'could', 'should', 'how', 'why', 'who', 'all', 'are', 'was', 'were', 'been',
  'being', 'can', 'not', 'but', 'you', 'our', 'out', 'use', 'using', 'used',
  'new', 'best', 'top', 'more', 'most', 'very', 'just', 'like', 'make', 'made',
  'guide', 'page', 'home', 'index', 'search', 'results', 'view', 'post', 'posts',
  'blog', 'news', 'site', 'web', 'www', 'http', 'https', 'com', 'org', 'net',
  'wikipedia', 'youtube', 'reddit', 'github', 'google', 'substack', 'medium',
  'nytimes', 'cooking', 'letterboxd', 'amazon', 'seriouseats', 'theatlantic',
  'hacker', 'official', 'free', 'online', 'review', 'reviews', 'watch', 'video',
  'read', 'article', 'story', 'list', 'full', 'part', 'day', 'year', 'time',
  'one', 'two', 'three', 'first', 'last', 'next', 'back', 'over', 'under',
  'after', 'before', 'between', 'through', 'during', 'without', 'again', 'here',
  'than', 'then', 'them', 'they', 'some', 'such', 'only', 'also', 'even',
  'still', 'well', 'much', 'many', 'good', 'great', 'real', 'simple', 'easy',
  'complete', 'ultimate', 'things', 'ways', 'tips', 'need', 'know', 'want',
  'does', 'did', 'done', 'get', 'getting', 'got', 'see', 'look', 'find',
  'open', 'close', 'start', 'stop', 'help', 'docs', 'documentation', 'wiki',
  'archive', 'issue', 'pull', 'request', 'file', 'files', 'code', 'app',
]);

function formatDayKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatMonthKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, (m ?? 1) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function formatShortDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatHour(hour: number): string {
  if (hour === 0) return '12 AM';
  if (hour === 12) return '12 PM';
  return hour < 12 ? `${hour} AM` : `${hour - 12} PM`;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function titleCase(word: string): string {
  if (!word) return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function cleanDisplayTitle(title: string, domain: string): string {
  let cleaned = title
    .replace(/\s*[-|–—·:]\s*(Wikipedia|YouTube|Reddit|GitHub|NYT Cooking|Serious Eats|Substack|Letterboxd|The Atlantic|MDN Web Docs|Hacker News).*$/i, '')
    .replace(/^\(\d+\)\s*/, '')
    .trim();
  if (!cleaned || cleaned.length < 2) cleaned = prettyDomainLabel(domain);
  return cleaned.length > 72 ? `${cleaned.slice(0, 69)}…` : cleaned;
}

export function extractTitleTokens(title: string): string[] {
  const cleaned = title
    .replace(/\s*[-|–—·]\s*[^-|–—·]{2,30}$/, '') // drop trailing site name
    .toLowerCase();
  const matches = cleaned.match(/[a-z][a-z'-]{2,}/g) ?? [];
  const tokens: string[] = [];
  for (const raw of matches) {
    const token = raw.replace(/^['-]+|['-]+$/g, '');
    if (token.length < 3 || STOP_WORDS.has(token)) continue;
    tokens.push(token);
  }
  return tokens;
}

function computeStreak(dayKeys: string[]): number {
  if (dayKeys.length === 0) return 0;
  const sorted = [...dayKeys].sort();
  let best = 1;
  let current = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = Date.parse(`${sorted[i - 1]}T00:00:00Z`);
    const curr = Date.parse(`${sorted[i]}T00:00:00Z`);
    const diffDays = Math.round((curr - prev) / 86400000);
    if (diffDays === 1) {
      current++;
      if (current > best) best = current;
    } else if (diffDays > 1) {
      current = 1;
    }
  }
  return best;
}

function computeMonthlyEras(visits: VisitRecord[]): MonthlyEra[] {
  const byMonth = new Map<string, VisitRecord[]>();
  for (const v of visits) {
    const key = formatMonthKey(v.timestamp);
    const list = byMonth.get(key) ?? [];
    list.push(v);
    byMonth.set(key, list);
  }

  const monthKeys = [...byMonth.keys()].sort();
  if (monthKeys.length === 0) return [];

  // Document frequency across months for TF-IDF
  const monthTermFreqs = new Map<string, Map<string, number>>();
  const docFreq = new Map<string, number>();

  for (const mk of monthKeys) {
    const mVisits = byMonth.get(mk) ?? [];
    const tf = new Map<string, number>();
    const seenInMonth = new Set<string>();

    for (const v of mVisits) {
      const uniqueTokens = new Set(extractTitleTokens(v.title));
      for (const tok of uniqueTokens) {
        tf.set(tok, (tf.get(tok) ?? 0) + 1);
        seenInMonth.add(tok);
      }
    }

    monthTermFreqs.set(mk, tf);
    for (const tok of seenInMonth) {
      docFreq.set(tok, (docFreq.get(tok) ?? 0) + 1);
    }
  }

  const totalMonths = monthKeys.length;
  const eras: MonthlyEra[] = [];

  for (const mk of monthKeys) {
    const mVisits = byMonth.get(mk) ?? [];
    if (mVisits.length < 3) continue;

    const tf = monthTermFreqs.get(mk) ?? new Map<string, number>();
    const scored: { term: string; score: number; count: number }[] = [];

    for (const [term, count] of tf.entries()) {
      if (count < 2 && mVisits.length > 10) continue;
      const df = docFreq.get(term) ?? 1;
      // Smooth IDF so terms unique to 1-2 months stand out sharply
      const idf = Math.log((totalMonths + 1.2) / (df + 0.5)) + 0.35;
      scored.push({ term, score: count * idf, count });
    }

    scored.sort((a, b) => b.score - a.score);
    const topKeywords = scored.slice(0, 3).map((s) => titleCase(s.term));

    // Top domain of month
    const domainCounts = new Map<string, number>();
    for (const v of mVisits) {
      domainCounts.set(v.domain, (domainCounts.get(v.domain) ?? 0) + 1);
    }
    const topDomainEntry = [...domainCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    const topDomain = topDomainEntry ? prettyDomainLabel(topDomainEntry[0]) : 'The Web';

    const headline =
      topKeywords.length >= 2
        ? `${topKeywords[0]} & ${topKeywords[1]}`
        : topKeywords[0]
          ? `${topKeywords[0]} Deep Dive`
          : `${topDomain} Season`;

    eras.push({
      monthKey: mk,
      monthLabel: formatMonthLabel(mk),
      headline,
      keywords: topKeywords,
      topDomain,
      visits: mVisits.length,
    });
  }

  // Keep up to 6 most interesting/recent months evenly sampled if > 6
  if (eras.length <= 6) return eras;
  const picked: MonthlyEra[] = [];
  const step = (eras.length - 1) / 5;
  for (let i = 0; i < 6; i++) {
    picked.push(eras[Math.round(i * step)]);
  }
  return picked;
}

function findRabbitHole(visits: VisitRecord[]): RabbitHole | null {
  if (visits.length < 4) return null;

  // 1. Try exact fromVisitId click-chain traversal (Chrome / Firefox / Safari)
  const byId = new Map<number, VisitRecord>();
  const children = new Map<number, VisitRecord[]>();
  let hasLinks = false;

  for (const v of visits) {
    byId.set(v.id, v);
  }

  for (const v of visits) {
    if (v.fromVisitId && v.fromVisitId !== v.id && byId.has(v.fromVisitId)) {
      const parent = byId.get(v.fromVisitId)!;
      const gapMs = v.timestamp - parent.timestamp;
      // Only link visits within 30 minutes forward in time
      if (gapMs >= 0 && gapMs <= 30 * 60 * 1000) {
        hasLinks = true;
        const list = children.get(parent.id) ?? [];
        list.push(v);
        children.set(parent.id, list);
      }
    }
  }

  if (hasLinks) {
    const memo = new Map<number, VisitRecord[]>();

    const longestFrom = (id: number, stack: Set<number>): VisitRecord[] => {
      if (memo.has(id)) return memo.get(id)!;
      const node = byId.get(id);
      if (!node) return [];
      const kids = children.get(id) ?? [];
      let bestTail: VisitRecord[] = [];
      stack.add(id);

      for (const kid of kids) {
        if (stack.has(kid.id)) continue;
        const candidate = longestFrom(kid.id, stack);
        if (candidate.length > bestTail.length) {
          bestTail = candidate;
        }
      }

      stack.delete(id);
      const path = [node, ...bestTail];
      memo.set(id, path);
      return path;
    };

    let bestChain: VisitRecord[] = [];
    for (const v of visits) {
      const chain = longestFrom(v.id, new Set());
      // Deduplicate by cleaned title
      const deduped: VisitRecord[] = [];
      const seenTitles = new Set<string>();
      for (const step of chain) {
        const key = cleanDisplayTitle(step.title, step.domain).toLowerCase();
        if (!seenTitles.has(key)) {
          seenTitles.add(key);
          deduped.push(step);
        }
      }
      if (deduped.length > bestChain.length) {
        bestChain = deduped;
      }
    }

    if (bestChain.length >= 4) {
      return buildRabbitHoleSummary(bestChain, 'click-chain');
    }
  }

  // 2. Fallback: find longest tight single-session spiral (<= 8 min gaps, same domain or overlapping topic)
  let bestSession: VisitRecord[] = [];
  let current: VisitRecord[] = [visits[0]];

  for (let i = 1; i < visits.length; i++) {
    const prev = visits[i - 1];
    const curr = visits[i];
    const gap = curr.timestamp - prev.timestamp;
    if (gap <= 8 * 60 * 1000) {
      current.push(curr);
    } else {
      if (current.length > bestSession.length) bestSession = current;
      current = [curr];
    }
  }
  if (current.length > bestSession.length) bestSession = current;

  const deduped: VisitRecord[] = [];
  const seen = new Set<string>();
  for (const v of bestSession) {
    const key = cleanDisplayTitle(v.title, v.domain).toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(v);
    }
  }

  if (deduped.length < 3) return null;
  return buildRabbitHoleSummary(deduped, 'session');
}

function buildRabbitHoleSummary(
  chain: VisitRecord[],
  method: 'click-chain' | 'session'
): RabbitHole {
  const first = chain[0];
  const last = chain[chain.length - 1];
  const durationMinutes = Math.max(1, Math.round((last.timestamp - first.timestamp) / 60000));

  // Show up to 5 landmark steps (start, middle highlights, end)
  let picked: VisitRecord[];
  if (chain.length <= 5) {
    picked = chain;
  } else {
    picked = [
      chain[0],
      chain[Math.floor(chain.length * 0.28)],
      chain[Math.floor(chain.length * 0.56)],
      chain[Math.floor(chain.length * 0.8)],
      chain[chain.length - 1],
    ];
  }

  const steps: RabbitHoleStep[] = picked.map((v) => ({
    title: cleanDisplayTitle(v.title, v.domain),
    domain: prettyDomainLabel(v.domain),
    url: v.url,
  }));

  return {
    dateLabel: formatShortDate(first.timestamp),
    timeLabel: formatTime(first.timestamp),
    steps,
    totalSteps: chain.length,
    durationMinutes,
    method,
  };
}

function computeDayVsNight(visits: VisitRecord[]): DayVsNight {
  const hourlyCounts = new Array<number>(24).fill(0);
  const dayTokenCounts = new Map<string, number>();
  const nightTokenCounts = new Map<string, number>();
  const dayDomains = new Map<string, number>();
  const nightDomains = new Map<string, number>();
  let lateNightCount = 0;

  for (const v of visits) {
    const hour = new Date(v.timestamp).getHours();
    hourlyCounts[hour]++;

    const isLateNight = hour >= 23 || hour < 5;
    const isDaytime = hour >= 9 && hour < 18;

    if (isLateNight) {
      lateNightCount++;
      nightDomains.set(v.domain, (nightDomains.get(v.domain) ?? 0) + 1);
      for (const tok of new Set(extractTitleTokens(v.title))) {
        nightTokenCounts.set(tok, (nightTokenCounts.get(tok) ?? 0) + 1);
      }
    } else if (isDaytime) {
      dayDomains.set(v.domain, (dayDomains.get(v.domain) ?? 0) + 1);
      for (const tok of new Set(extractTitleTokens(v.title))) {
        dayTokenCounts.set(tok, (dayTokenCounts.get(tok) ?? 0) + 1);
      }
    }
  }

  let peakHour = 0;
  for (let h = 1; h < 24; h++) {
    if (hourlyCounts[h] > hourlyCounts[peakHour]) peakHour = h;
  }

  // Contrastive scoring so daytime and 2AM topics actually differ
  const topContrast = (
    primary: Map<string, number>,
    other: Map<string, number>,
    limit = 4
  ): string[] => {
    const scored: { term: string; score: number }[] = [];
    for (const [term, count] of primary.entries()) {
      const otherCount = other.get(term) ?? 0;
      const score = count * ((count + 1) / (otherCount + 1));
      scored.push({ term, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((s) => titleCase(s.term));
  };

  const daytimeTop = [...dayDomains.entries()].sort((a, b) => b[1] - a[1])[0];
  const nightTop = [...nightDomains.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    hourlyCounts,
    peakHour,
    peakHourLabel: formatHour(peakHour),
    lateNightPct: visits.length > 0 ? Math.round((lateNightCount / visits.length) * 100) : 0,
    daytimeTopics: topContrast(dayTokenCounts, nightTokenCounts, 4),
    lateNightTopics: topContrast(nightTokenCounts, dayTokenCounts, 4),
    daytimeTopDomain: daytimeTop ? prettyDomainLabel(daytimeTop[0]) : '—',
    lateNightTopDomain: nightTop ? prettyDomainLabel(nightTop[0]) : '—',
  };
}

function findOneDayObsession(visits: VisitRecord[]): OneDayObsession | null {
  const byDay = new Map<string, VisitRecord[]>();
  for (const v of visits) {
    const key = formatDayKey(v.timestamp);
    const list = byDay.get(key) ?? [];
    list.push(v);
    byDay.set(key, list);
  }

  let best: OneDayObsession | null = null;
  let bestScore = 0;

  for (const [, dayVisits] of byDay.entries()) {
    if (dayVisits.length < 6) continue;

    // Look for dominant token on that day
    const tokenVisits = new Map<string, VisitRecord[]>();
    for (const v of dayVisits) {
      for (const tok of new Set(extractTitleTokens(v.title))) {
        const list = tokenVisits.get(tok) ?? [];
        list.push(v);
        tokenVisits.set(tok, list);
      }
    }

    for (const [tok, matched] of tokenVisits.entries()) {
      if (matched.length < 4) continue;
      const share = matched.length / dayVisits.length;
      const score = matched.length * (0.5 + share);
      if (score > bestScore) {
        bestScore = score;
        const domCounts = new Map<string, number>();
        for (const m of matched) {
          domCounts.set(m.domain, (domCounts.get(m.domain) ?? 0) + 1);
        }
        const topDom = [...domCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? matched[0].domain;
        const sampleTitles = [...new Set(matched.map((m) => cleanDisplayTitle(m.title, m.domain)))].slice(0, 3);

        best = {
          dateLabel: formatShortDate(dayVisits[0].timestamp),
          topic: titleCase(tok),
          domain: prettyDomainLabel(topDom),
          visits: matched.length,
          shareOfDayPct: Math.min(100, Math.round(share * 100)),
          sampleTitles,
        };
      }
    }
  }

  return best;
}

function findUnfinishedLoop(visits: VisitRecord[]): UnfinishedLoop | null {
  const urlStats = new Map<
    string,
    { title: string; domain: string; url: string; visits: number; days: Set<string> }
  >();

  for (const v of visits) {
    let canonical = v.url;
    try {
      const parsed = new URL(v.url);
      // Skip bare homepages and generic search/feed roots so we find an actual page/article/video
      if (
        parsed.pathname === '/' ||
        parsed.pathname === '' ||
        parsed.pathname === '/news' ||
        parsed.pathname === '/search'
      ) {
        continue;
      }
      const idParams = new URLSearchParams();
      for (const key of ['v', 'id', 'p', 'article', 'story']) {
        const val = parsed.searchParams.get(key);
        if (val) idParams.set(key, val);
      }
      if (parsed.pathname === '/watch' && !idParams.has('v')) continue;
      const qs = idParams.toString();
      canonical = `${parsed.origin}${parsed.pathname.replace(/\/$/, '')}${qs ? `?${qs}` : ''}`;
    } catch {
      continue;
    }

    const existing = urlStats.get(canonical);
    const dayKey = formatDayKey(v.timestamp);
    if (existing) {
      existing.visits++;
      existing.days.add(dayKey);
      if (v.title.length > existing.title.length) existing.title = v.title;
    } else {
      urlStats.set(canonical, {
        title: v.title,
        domain: v.domain,
        url: v.url,
        visits: 1,
        days: new Set([dayKey]),
      });
    }
  }

  const candidates = [...urlStats.values()]
    .filter((item) => item.visits >= 3)
    .sort((a, b) => {
      const scoreA = a.days.size * 3 + a.visits;
      const scoreB = b.days.size * 3 + b.visits;
      return scoreB - scoreA;
    });

  const winner = candidates[0];
  if (!winner) return null;

  return {
    title: cleanDisplayTitle(winner.title, winner.domain),
    domain: prettyDomainLabel(winner.domain),
    url: winner.url,
    visits: winner.visits,
    activeDays: winner.days.size,
  };
}

function computeArchetype(
  categories: CategoryStat[],
  dayVsNight: DayVsNight,
  rabbitHole: RabbitHole | null,
  uniqueDomains: number,
  totalAnalyzed: number,
  eras: MonthlyEra[]
): CuriosityArchetype {
  const catPct = (name: string) => categories.find((c) => c.name === name)?.pct ?? 0;
  const knowledgePct = catPct('Knowledge & Rabbit Holes');
  const codePct = catPct('Code & Craft');
  const culturePct = catPct('Culture, Film & Music') + catPct('Reading & Ideas');
  const makingPct = catPct('Food & Making') + catPct('Gear & Shopping') + catPct('Travel & Places');

  if (dayVsNight.lateNightPct >= 22) {
    return {
      name: 'The 2 AM Philosopher',
      badge: 'NOCTURNAL MIND',
      tagline: 'Your best questions only appear after midnight.',
      description:
        'While everyone else is asleep, you are quietly connecting dots across obscure wikis, essays, and late-night curiosities.',
      traits: [`${dayVsNight.lateNightPct}% late-night browsing`, `Peak at ${dayVsNight.peakHourLabel}`, `${uniqueDomains} unique corners visited`],
    };
  }

  if (knowledgePct >= 20 || (rabbitHole && rabbitHole.totalSteps >= 8)) {
    return {
      name: 'The Wikipedia Time-Traveler',
      badge: 'RABBIT HOLE ROYALTY',
      tagline: 'One hyperlink away from a completely different century.',
      description:
        'You rarely stop at the first answer. A single casual lookup turns into a multi-tab expedition through history, science, and trivia.',
      traits: [
        rabbitHole ? `${rabbitHole.totalSteps}-step deepest spiral` : 'Deep session explorer',
        `${knowledgePct}% knowledge & reference`,
        `${eras.length} distinct curiosity eras`,
      ],
    };
  }

  if (codePct >= 26) {
    return {
      name: 'The Documentation Diver',
      badge: 'BUILDER BRAIN',
      tagline: 'Three docs tabs open, one problem about to surrender.',
      description:
        'You learn by going straight to the source—reading specs, GitHub issues, and technical deep dives until the mental model clicks.',
      traits: [`${codePct}% code & craft`, `Peak focus at ${dayVsNight.peakHourLabel}`, `${uniqueDomains} domains explored`],
    };
  }

  if (makingPct >= 28 && eras.length >= 3) {
    return {
      name: 'The Hobby Hopper',
      badge: 'SERIAL ENTHUSIAST',
      tagline: 'New month, new craft, full commitment.',
      description:
        'Your browser history reads like a syllabus of hyper-focused side quests—recipes, gear research, travel plans, and hands-on skills.',
      traits: [`${eras.length} distinct obsession eras`, `${makingPct}% craft, food & gear`, `Peak at ${dayVsNight.peakHourLabel}`],
    };
  }

  if (culturePct >= 30) {
    return {
      name: 'The Culture Archivist',
      badge: 'TASTE CURATOR',
      tagline: 'Always chasing the next essay, film, or record.',
      description:
        'You treat the internet like an infinite library and screening room—collecting recommendations, essays, and cultural rabbit holes.',
      traits: [`${culturePct}% culture & reading`, `${uniqueDomains} distinct sites`, `Peak at ${dayVsNight.peakHourLabel}`],
    };
  }

  const diversityRatio = totalAnalyzed > 0 ? Math.round((uniqueDomains / totalAnalyzed) * 100) : 0;
  return {
    name: 'The Digital Flâneur',
    badge: 'WIDE-SPECTRUM CURIOUS',
    tagline: 'You wander the open web without a map—and always find something good.',
    description:
      'Rather than camping on two giant feeds, you roam across niches, hobbies, essays, and tools with genuine curiosity.',
    traits: [`${uniqueDomains} unique domains`, `${diversityRatio}% discovery ratio`, `Peak at ${dayVsNight.peakHourLabel}`],
  };
}

export function generateWrappedReport(
  rawVisits: VisitRecord[],
  sourceLabel: string,
  privacy: PrivacyConfig
): WrappedReport {
  const sortedRaw = [...rawVisits].sort((a, b) => a.timestamp - b.timestamp);
  const { kept, redactedCount } = applyPrivacyFilter(sortedRaw, privacy);

  const effective = kept.length > 0 ? kept : sortedRaw;
  const startTs = effective[0]?.timestamp ?? Date.now();
  const endTs = effective[effective.length - 1]?.timestamp ?? Date.now();
  const spanDays = Math.max(1, Math.round((endTs - startTs) / 86400000) + 1);

  const endYear = new Date(endTs).getFullYear();
  let spanLabel = `Your ${endYear} in Tabs`;
  if (spanDays < 210 && spanDays >= 45) {
    spanLabel = `Your Last ${spanDays} Days in Tabs`;
  } else if (spanDays < 45) {
    spanLabel = `Your ${spanDays}-Day Web Trail`;
  }

  const dateRangeText = `${formatShortDate(startTs)} — ${formatShortDate(endTs)}`;

  const daySet = new Set<string>();
  const domainCounts = new Map<string, number>();
  const categoryCounts = new Map<string, { visits: number; color: string }>();

  for (const v of kept) {
    daySet.add(formatDayKey(v.timestamp));
    domainCounts.set(v.domain, (domainCounts.get(v.domain) ?? 0) + 1);

    const cat = categorizeVisit(v);
    const existing = categoryCounts.get(cat.category);
    if (existing) {
      existing.visits++;
    } else {
      categoryCounts.set(cat.category, { visits: 1, color: cat.color });
    }
  }

  const totalAnalyzed = kept.length;

  const topHangouts: DomainStat[] = [...domainCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([domain, visits]) => {
      const sampleVisit = kept.find((v) => v.domain === domain)!;
      const cat = categorizeVisit(sampleVisit);
      return {
        domain,
        label: prettyDomainLabel(domain),
        category: cat.category,
        visits,
        sharePct: totalAnalyzed > 0 ? Math.max(1, Math.round((visits / totalAnalyzed) * 100)) : 0,
      };
    });

  const categories: CategoryStat[] = [...categoryCounts.entries()]
    .sort((a, b) => b[1].visits - a[1].visits)
    .slice(0, 6)
    .map(([name, info]) => ({
      name,
      visits: info.visits,
      pct: totalAnalyzed > 0 ? Math.max(1, Math.round((info.visits / totalAnalyzed) * 100)) : 0,
      color: info.color,
    }));

  const eras = computeMonthlyEras(kept);
  const rabbitHole = findRabbitHole(kept);
  const dayVsNight = computeDayVsNight(kept);
  const oneDayObsession = findOneDayObsession(kept);
  const unfinishedLoop = findUnfinishedLoop(kept);
  const archetype = computeArchetype(
    categories,
    dayVsNight,
    rabbitHole,
    domainCounts.size,
    totalAnalyzed,
    eras
  );

  return {
    spanLabel,
    spanDays,
    dateRangeText,
    sourceLabel,
    totalVisits: rawVisits.length,
    analyzedVisits: totalAnalyzed,
    redactedCount,
    uniqueDomains: domainCounts.size,
    activeDays: daySet.size,
    longestStreakDays: computeStreak([...daySet]),
    topHangouts,
    categories,
    eras,
    rabbitHole,
    dayVsNight,
    oneDayObsession,
    unfinishedLoop,
    archetype,
  };
}
