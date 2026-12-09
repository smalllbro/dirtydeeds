import type { PrivacyConfig, VisitRecord } from '../types';

export const UTILITY_DOMAINS = new Set([
  'google.com',
  'bing.com',
  'duckduckgo.com',
  'search.yahoo.com',
  'mail.google.com',
  'gmail.com',
  'outlook.live.com',
  'outlook.office.com',
  'calendar.google.com',
  'drive.google.com',
  'docs.google.com',
  'sheets.google.com',
  'slides.google.com',
  'meet.google.com',
  'zoom.us',
  'teams.microsoft.com',
  'slack.com',
  'accounts.google.com',
  'login.microsoftonline.com',
  'auth0.com',
  'okta.com',
  '1password.com',
  'bitwarden.com',
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  'newtab',
  't.co',
  'bit.ly',
  'linktr.ee',
  'translate.google.com',
  'maps.google.com',
  'dropbox.com',
  'icloud.com',
  'notion.so',
  'linear.app',
  'jira.atlassian.com',
]);

const SENSITIVE_DOMAIN_PATTERNS: RegExp[] = [
  /(^|\.)(chase|bankofamerica|wellsfargo|citibank|capitalone|amex|americanexpress|paypal|venmo|wise|revolut|stripe|mint|fidelity|vanguard|schwab|robinhood|coinbase|turbotax|irs)\./i,
  /(^|\.)(mychart|webmd|mayoclinic|zocdoc|goodrx|cvs|walgreens|kaiserpermanente|betterhelp|talkspace|plannedparenthood)\./i,
  /(^|\.)(pornhub|xvideos|xnxx|onlyfans|chaturbate|redtube|youporn|xhamster|brazzers|stripchat|fansly|hentai|rule34|nhentai)\./i,
  /(^|\.)(tinder|bumble|hinge|grindr|okcupid|match)\./i,
  /(^|\.)(sso|auth|login|signin|oauth|checkout|billing|pay|bank)\./i,
];

const SENSITIVE_TITLE_KEYWORDS: RegExp[] = [
  /\b(sign in|log in|two-factor|2fa|verification code|reset password|account recovery|bank statement|routing number|tax return|social security|medical record|lab results|prescription|nsfw|xxx|porn)\b/i,
];

export interface CategoryRule {
  category: string;
  color: string;
  domains: string[];
  keywords: RegExp;
}

export const CATEGORY_RULES: CategoryRule[] = [
  {
    category: 'Knowledge & Rabbit Holes',
    color: '#A78BFA',
    domains: [
      'wikipedia.org',
      'en.wikipedia.org',
      'britannica.com',
      'plato.stanford.edu',
      'arxiv.org',
      'scholar.google.com',
      'jstor.org',
      'wolframalpha.com',
      'quora.com',
      'archive.org',
      'ted.com',
      'khanacademy.org',
      'coursera.org',
    ],
    keywords: /\b(wikipedia|history of|encyclopedia|paper|lecture|research|tutorial|explained)\b/i,
  },
  {
    category: 'Code & Craft',
    color: '#38BDF8',
    domains: [
      'github.com',
      'stackoverflow.com',
      'developer.mozilla.org',
      'npmjs.com',
      'crates.io',
      'pypi.org',
      'news.ycombinator.com',
      'lobste.rs',
      'dev.to',
      'css-tricks.com',
      'vitejs.dev',
      'typescriptlang.org',
      'react.dev',
      'rust-lang.org',
      'archlinux.org',
      'wiki.archlinux.org',
      'figma.com',
      'codepen.io',
      'vercel.com',
    ],
    keywords: /\b(github|docs|documentation|api|typescript|javascript|python|rust|linux|css|sql|git|programming|developer)\b/i,
  },
  {
    category: 'Culture, Film & Music',
    color: '#FB7185',
    domains: [
      'youtube.com',
      'youtu.be',
      'letterboxd.com',
      'imdb.com',
      'rottentomatoes.com',
      'pitchfork.com',
      'bandcamp.com',
      'soundcloud.com',
      'spotify.com',
      'rateyourmusic.com',
      'genius.com',
      'goodreads.com',
      'storygraph.com',
      'twitch.tv',
      'netflix.com',
      'criterion.com',
      'mubi.com',
      'discogs.com',
    ],
    keywords: /\b(movie|film|album|review|soundtrack|concert|book|novel|watch|episode|trailer|music)\b/i,
  },
  {
    category: 'Food & Making',
    color: '#FBBF24',
    domains: [
      'cooking.nytimes.com',
      'seriouseats.com',
      'bonappetit.com',
      'kingarthurbaking.com',
      'smittenkitchen.com',
      'allrecipes.com',
      'budgetbytes.com',
      'food52.com',
      'home-barista.com',
      'jameshoffmann.co.uk',
      'instructables.com',
      'ravelry.com',
    ],
    keywords: /\b(recipe|sourdough|espresso|coffee|baking|cook|ferment|kitchen|roast|brew|pasta|ramen|cocktail)\b/i,
  },
  {
    category: 'Reading & Ideas',
    color: '#34D399',
    domains: [
      'substack.com',
      'medium.com',
      'nytimes.com',
      'theatlantic.com',
      'newyorker.com',
      'theguardian.com',
      'wired.com',
      'theverge.com',
      'arstechnica.com',
      'aeon.co',
      'longreads.com',
      'economist.com',
      'bbc.com',
      'bbc.co.uk',
      'npr.org',
      'reuters.com',
      'bloomberg.com',
      '404media.co',
    ],
    keywords: /\b(essay|newsletter|magazine|article|opinion|interview|report|journal)\b/i,
  },
  {
    category: 'Travel & Places',
    color: '#2DD4BF',
    domains: [
      'airbnb.com',
      'booking.com',
      'flights.google.com',
      'skyscanner.com',
      'rome2rio.com',
      'tripadvisor.com',
      'lonelyplanet.com',
      'atlasobscura.com',
      'japan-guide.com',
      'alltrails.com',
      'komoot.com',
      'seat61.com',
    ],
    keywords: /\b(flight|hotel|itinerary|travel|guide|train|trail|hike|museum|kyoto|tokyo|lisbon|paris|alps)\b/i,
  },
  {
    category: 'Communities & Feeds',
    color: '#F97316',
    domains: [
      'reddit.com',
      'old.reddit.com',
      'x.com',
      'twitter.com',
      'bsky.app',
      'mastodon.social',
      'threads.net',
      'instagram.com',
      'pinterest.com',
      'tumblr.com',
      'discord.com',
      'are.na',
      'hackernews.com',
    ],
    keywords: /\b(reddit|subreddit|forum|thread|discussion)\b/i,
  },
  {
    category: 'Gear & Shopping',
    color: '#C084FC',
    domains: [
      'amazon.com',
      'ebay.com',
      'etsy.com',
      'ikea.com',
      'rei.com',
      'wirecutter.com',
      'rtings.com',
      'chrono24.com',
      'hodinkee.com',
      'keychron.com',
      'bhphotovideo.com',
      'sweetwater.com',
    ],
    keywords: /\b(review|best|comparison|price|buy|watch|camera|keyboard|headphones|lens|gear)\b/i,
  },
];

export function normalizeDomain(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) return '';
    return parsed.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function isSensitiveVisit(visit: VisitRecord): boolean {
  if (!visit.domain) return true;
  if (
    visit.domain === 'localhost' ||
    visit.domain.endsWith('.local') ||
    visit.domain.endsWith('.internal') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(visit.domain)
  ) {
    return true;
  }

  for (const rx of SENSITIVE_DOMAIN_PATTERNS) {
    if (rx.test(visit.domain)) return true;
  }

  for (const rx of SENSITIVE_TITLE_KEYWORDS) {
    if (rx.test(visit.title)) return true;
  }

  // Strip obvious auth/token URLs
  if (/[?&](token|access_token|auth|session|password|secret)=/i.test(visit.url)) {
    return true;
  }

  return false;
}

export function isUtilityDomain(domain: string): boolean {
  if (!domain) return true;
  if (UTILITY_DOMAINS.has(domain)) return true;
  for (const u of UTILITY_DOMAINS) {
    if (domain.endsWith(`.${u}`)) return true;
  }
  return false;
}

export function categorizeVisit(visit: VisitRecord): { category: string; color: string } {
  const domain = visit.domain;
  for (const rule of CATEGORY_RULES) {
    if (rule.domains.some((d) => domain === d || domain.endsWith(`.${d}`))) {
      return { category: rule.category, color: rule.color };
    }
  }
  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.test(visit.title)) {
      return { category: rule.category, color: rule.color };
    }
  }
  return { category: 'Everything Else', color: '#94A3B8' };
}

export function prettyDomainLabel(domain: string): string {
  const map: Record<string, string> = {
    'en.wikipedia.org': 'Wikipedia',
    'wikipedia.org': 'Wikipedia',
    'news.ycombinator.com': 'Hacker News',
    'cooking.nytimes.com': 'NYT Cooking',
    'developer.mozilla.org': 'MDN Web Docs',
    'old.reddit.com': 'Reddit',
    'reddit.com': 'Reddit',
    'youtube.com': 'YouTube',
    'github.com': 'GitHub',
    'letterboxd.com': 'Letterboxd',
    'seriouseats.com': 'Serious Eats',
    'substack.com': 'Substack',
    'atlasobscura.com': 'Atlas Obscura',
    'japan-guide.com': 'Japan Guide',
    'home-barista.com': 'Home-Barista',
    'kingarthurbaking.com': 'King Arthur Baking',
    'bandcamp.com': 'Bandcamp',
    'goodreads.com': 'Goodreads',
    'theatlantic.com': 'The Atlantic',
    'are.na': 'Are.na',
  };
  if (map[domain]) return map[domain];
  if (domain.endsWith('.substack.com')) {
    const sub = domain.replace('.substack.com', '');
    return `${sub.charAt(0).toUpperCase()}${sub.slice(1)} (Substack)`;
  }
  const base = domain.split('.')[0] ?? domain;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export function applyPrivacyFilter(
  visits: VisitRecord[],
  config: PrivacyConfig
): { kept: VisitRecord[]; redactedCount: number } {
  const hiddenSet = new Set(config.hiddenDomains.map((d) => d.toLowerCase()));
  const kept: VisitRecord[] = [];
  let redactedCount = 0;

  for (const visit of visits) {
    if (!visit.domain) {
      redactedCount++;
      continue;
    }
    if (hiddenSet.has(visit.domain)) {
      redactedCount++;
      continue;
    }
    if (config.strictSfw && isSensitiveVisit(visit)) {
      redactedCount++;
      continue;
    }
    if (config.hideUtility && isUtilityDomain(visit.domain)) {
      redactedCount++;
      continue;
    }
    kept.push(visit);
  }

  return { kept, redactedCount };
}
