import type { ParseResult, VisitRecord } from '../types';
import { normalizeDomain } from '../privacy/filters';

// Deterministic PRNG so sample data is stable and repeatable
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface EraSeed {
  month: number; // 0-indexed in 2026
  entries: { url: string; title: string }[];
}

const MONTHLY_ERA_SEEDS: EraSeed[] = [
  {
    month: 0, // Jan
    entries: [
      { url: 'https://www.kingarthurbaking.com/recipes/sourdough-starter-recipe', title: 'Sourdough Starter Fermentation Ratios - King Arthur Baking' },
      { url: 'https://www.seriouseats.com/sourdough-hydration-crumb-guide', title: 'High Hydration Sourdough Open Crumb Science - Serious Eats' },
      { url: 'https://www.reddit.com/r/Sourdough/comments/bulk-fermentation', title: 'Bulk fermentation timing for cold kitchens - Reddit' },
      { url: 'https://cooking.nytimes.com/recipes/tartine-country-sourdough', title: 'Country Sourdough Boule & Levain Schedule - NYT Cooking' },
    ],
  },
  {
    month: 2, // Mar
    entries: [
      { url: 'https://www.japan-guide.com/e/e2158.html', title: 'Kyoto Temple Itinerary & Early Morning Walks - Japan Guide' },
      { url: 'https://www.seat61.com/Japan.htm', title: 'Shinkansen Rail Pass vs SmartEX Ticket Calculator - Seat61' },
      { url: 'https://www.atlasobscura.com/places/philosophers-path-kyoto', title: 'Hidden Kissaten Coffee Shops in Kyoto - Atlas Obscura' },
      { url: 'https://www.seriouseats.com/kyoto-ramen-dashi-regional-styles', title: 'Kyoto Dashi Broth & Izakaya Counter Etiquette - Serious Eats' },
    ],
  },
  {
    month: 4, // May
    entries: [
      { url: 'https://doc.rust-lang.org/book/ch04-02-references-and-borrowing.html', title: 'Rust Borrow Checker Lifetimes Explained - Rust Docs' },
      { url: 'https://github.com/rustwasm/wasm-bindgen', title: 'WebAssembly Memory Layouts with wasm-bindgen - GitHub' },
      { url: 'https://news.ycombinator.com/item?id=401293', title: 'Show HN: SQLite compiled to WebAssembly in 400KB - Hacker News' },
      { url: 'https://developer.mozilla.org/en-US/docs/WebAssembly/Concepts', title: 'WebAssembly Streaming Compilation & Workers - MDN Web Docs' },
    ],
  },
  {
    month: 6, // Jul
    entries: [
      { url: 'https://letterboxd.com/films/decade/1990s/', title: 'Essential 1990s Wong Kar-wai & Taipei Cinema - Letterboxd' },
      { url: 'https://www.criterion.com/films/226-chungking-express', title: 'Chungking Express Cinematography & Handheld Lenses - Criterion' },
      { url: 'https://www.theatlantic.com/culture/slow-cinema-soundscapes', title: 'Why 1990s Neo-Noir Soundscapes Still Feel Hypnotic - The Atlantic' },
      { url: 'https://bandcamp.com/discover/ambient-soundtrack', title: 'Ambient Film Soundtracks & Analog Tape Loops - Bandcamp' },
    ],
  },
  {
    month: 8, // Sep
    entries: [
      { url: 'https://www.home-barista.com/grinders/flat-burr-vs-conical.html', title: 'Espresso Grinder Flat Burr vs Conical Extraction - Home-Barista' },
      { url: 'https://www.youtube.com/watch?v=espresso-dialing', title: 'Dialing In Light Roast Espresso Shots & Channeling - YouTube' },
      { url: 'https://www.seriouseats.com/espresso-water-chemistry-mineral-recipe', title: 'Espresso Water Chemistry & Magnesium Balance - Serious Eats' },
      { url: 'https://www.reddit.com/r/espresso/comments/pid-temperature', title: 'Espresso Boiler PID Temperature Stability Mods - Reddit' },
    ],
  },
  {
    month: 10, // Nov
    entries: [
      { url: 'https://www.keychron.com/pages/split-ergonomic-layouts', title: 'Split Mechanical Keyboard Ergonomics & Tenting Angles - Keychron' },
      { url: 'https://github.com/qmk/qmk_firmware', title: 'QMK Custom Keymaps & Home Row Mods - GitHub' },
      { url: 'https://www.rtings.com/keyboard/reviews/tactile-switches', title: 'Tactile Mechanical Switches Force Curves Compared - RTINGS' },
      { url: 'https://www.youtube.com/watch?v=keyboard-acoustics', title: 'Poron Foam vs Gasket Mount Keyboard Acoustics - YouTube' },
    ],
  },
];

const DAYTIME_WORK_ENTRIES = [
  { url: 'https://github.com/vitejs/vite/issues/18421', title: 'TypeScript Bundler Tree-Shaking & Chunk Splitting - GitHub' },
  { url: 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout', title: 'CSS Subgrid & Container Queries Layout Patterns - MDN Web Docs' },
  { url: 'https://news.ycombinator.com/news', title: 'Local-First Software Architecture Discussion - Hacker News' },
  { url: 'https://www.typescriptlang.org/docs/handbook/2/generics.html', title: 'TypeScript Conditional Types & Inference - TypeScript' },
  { url: 'https://substack.com/home/post/p-design-systems', title: 'Editorial Typography in Web Interfaces - Substack' },
  { url: 'https://are.na/editorial/web-interfaces', title: 'Tactile Interfaces & Brutalist Posters - Are.na' },
];

const LATE_NIGHT_ENTRIES = [
  { url: 'https://en.wikipedia.org/wiki/Deep-sea_gigantism', title: 'Deep-sea gigantism and abyssal ecosystems - Wikipedia' },
  { url: 'https://www.atlasobscura.com/articles/ghost-stations-subway', title: 'Abandoned Ghost Subway Stations Beneath Major Cities - Atlas Obscura' },
  { url: 'https://en.wikipedia.org/wiki/Voyager_Golden_Record', title: 'Voyager Golden Record tracklist and pulsar map - Wikipedia' },
  { url: 'https://aeon.co/essays/time-perception-memory', title: 'Why Time Accelerates When Days Become Predictable - Aeon' },
  { url: 'https://en.wikipedia.org/wiki/Antikythera_mechanism', title: 'Antikythera mechanism ancient astronomical gearwork - Wikipedia' },
  { url: 'https://www.youtube.com/watch?v=modular-synth-ambient', title: 'Late Night Modular Synth Patch & Tape Echo - YouTube' },
  { url: 'https://en.wikipedia.org/wiki/Svalbard_Global_Seed_Vault', title: 'Svalbard Global Seed Vault permafrost engineering - Wikipedia' },
];

const UTILITY_AND_SENSITIVE_NOISE = [
  { url: 'https://www.google.com/search?q=weather+today', title: 'weather today - Google Search' },
  { url: 'https://mail.google.com/mail/u/0/#inbox', title: 'Inbox (42) - Gmail' },
  { url: 'https://calendar.google.com/calendar/u/0/r', title: 'Google Calendar' },
  { url: 'https://secure.chase.com/web/auth/dashboard', title: 'Chase Online Banking - Account Summary' },
  { url: 'https://mychart.hospital.org/mychart/lab-results', title: 'MyChart - Lab Results & Prescription Renewal' },
  { url: 'https://localhost:5173/', title: 'localhost dev server' },
];

const RABBIT_HOLE_CHAIN = [
  { url: 'https://en.wikipedia.org/wiki/Cat_behavior#Kneading', title: 'Why do cats knead blankets? - Wikipedia' },
  { url: 'https://en.wikipedia.org/wiki/Domestication_of_the_cat', title: 'Domestication of the cat in the Fertile Crescent - Wikipedia' },
  { url: 'https://en.wikipedia.org/wiki/Granary', title: 'Ancient Egyptian grain silos and rodent control - Wikipedia' },
  { url: 'https://en.wikipedia.org/wiki/Port_of_Alexandria', title: 'Grain fleet of the Port of Alexandria - Wikipedia' },
  { url: 'https://en.wikipedia.org/wiki/Ostia_Antica', title: 'Ostia Antica harbor architecture - Wikipedia' },
  { url: 'https://en.wikipedia.org/wiki/Roman_concrete', title: 'Self-healing Roman marine concrete - Wikipedia' },
  { url: 'https://en.wikipedia.org/wiki/Pozzolana', title: 'Pozzolana volcanic ash from Mount Vesuvius - Wikipedia' },
  { url: 'https://en.wikipedia.org/wiki/Hagia_Sophia', title: 'Hagia Sophia dome mortar engineering - Wikipedia' },
  { url: 'https://en.wikipedia.org/wiki/Justinian_I', title: 'Reign of Justinian I in Constantinople - Wikipedia' },
  { url: 'https://en.wikipedia.org/wiki/Smuggling_of_silkworm_eggs_into_the_Byzantine_Empire', title: 'Byzantine silk smuggling in hollow bamboo canes - Wikipedia' },
];

export function generateSampleHistory(): ParseResult {
  const rand = mulberry32(20261209);
  const visits: VisitRecord[] = [];
  let nextId = 1;

  const pushVisit = (
    url: string,
    title: string,
    timestamp: number,
    fromVisitId?: number
  ): number => {
    const id = nextId++;
    visits.push({
      id,
      url,
      domain: normalizeDomain(url),
      title,
      timestamp,
      fromVisitId,
      source: 'demo',
    });
    return id;
  };

  // Generate visits across Jan 1, 2026 -> Dec 8, 2026
  const startDay = new Date(2026, 0, 1).getTime();
  const totalDays = 342;

  for (let dayOffset = 0; dayOffset < totalDays; dayOffset++) {
    // Skip a few random offline weekend days so streak is realistic (~44 days)
    if (dayOffset % 47 === 19 || dayOffset % 61 === 42) continue;

    const dayDate = new Date(startDay + dayOffset * 86400000);
    const month = dayDate.getMonth();

    // Find active era (each era spans 2 months)
    const eraIndex = Math.min(MONTHLY_ERA_SEEDS.length - 1, Math.floor(month / 2));
    const era = MONTHLY_ERA_SEEDS[eraIndex];

    const visitsToday = 3 + Math.floor(rand() * 5);
    for (let i = 0; i < visitsToday; i++) {
      const roll = rand();
      let hour: number;
      let pick: { url: string; title: string };

      if (roll < 0.24) {
        // Noise (utility / banking / health) to showcase Privacy Shield
        hour = 9 + Math.floor(rand() * 11);
        pick = UTILITY_AND_SENSITIVE_NOISE[Math.floor(rand() * UTILITY_AND_SENSITIVE_NOISE.length)];
      } else if (roll < 0.56) {
        // Monthly era obsession
        hour = 11 + Math.floor(rand() * 11);
        pick = era.entries[Math.floor(rand() * era.entries.length)];
      } else if (roll < 0.80) {
        // Daytime work / tech / essays
        hour = 9 + Math.floor(rand() * 9);
        pick = DAYTIME_WORK_ENTRIES[Math.floor(rand() * DAYTIME_WORK_ENTRIES.length)];
      } else {
        // Late-night 11pm - 3am curiosity
        const nightHours = [23, 0, 1, 2, 3];
        hour = nightHours[Math.floor(rand() * nightHours.length)];
        pick = LATE_NIGHT_ENTRIES[Math.floor(rand() * LATE_NIGHT_ENTRIES.length)];
      }

      const minute = Math.floor(rand() * 60);
      const ts = new Date(2026, dayDate.getMonth(), dayDate.getDate(), hour, minute, Math.floor(rand() * 60)).getTime();
      // Vary article/thread URLs across days so synthetic browsing mirrors distinct real pages
      const variedUrl = pick.url.includes('?')
        ? `${pick.url}-${dayOffset}-${i}`
        : `${pick.url.replace(/\/$/, '')}/${dayOffset}-${i}`;
      pushVisit(variedUrl, pick.title, ts);
    }
  }

  // Inject iconic 10-step 1:18 AM Wikipedia Rabbit Hole on March 14, 2026
  const rabbitStart = new Date(2026, 2, 14, 1, 18, 0).getTime();
  let prevId: number | undefined;
  RABBIT_HOLE_CHAIN.forEach((step, idx) => {
    const ts = rabbitStart + idx * (3 * 60 * 1000 + 25000);
    prevId = pushVisit(step.url, step.title, ts, prevId);
  });

  // Inject an unmistakable One-Day Obsession on Sept 19, 2026 (Espresso Grinder Day)
  const obsessionTitles = [
    'Niche Zero vs DF64 Gen 2 Espresso Grinder Retention Test - Home-Barista',
    'Flat Burr Alignment Shim Guide for Espresso Grinders - Home-Barista',
    'SSP High Uniformity Burr Grinder Flavor Profile - YouTube',
    'Single Dose Espresso Grinder Workflow & RDT Spray - Reddit',
    'Why Espresso Grinder Fines Cause Bitter Channeling - Serious Eats',
    'Best Hand Grinder for Travel Espresso Shots - Wirecutter',
    'Eureka Mignon vs Timemore Sculptor Grinder Noise Levels - Home-Barista',
    'Seasoning New Espresso Grinder Burrs Myth or Real? - YouTube',
  ];
  for (let i = 0; i < 18; i++) {
    const hour = 10 + Math.floor(i / 2);
    const min = (i * 17) % 60;
    const ts = new Date(2026, 8, 19, hour, min, 0).getTime();
    const title = obsessionTitles[i % obsessionTitles.length];
    pushVisit(`https://www.home-barista.com/grinders/thread-${i + 101}.html`, title, ts);
  }

  // Inject an Unfinished Loop (revisited across 13 distinct days)
  for (let i = 0; i < 13; i++) {
    const ts = new Date(2026, Math.min(11, i % 10), 4 + (i * 2), 18, 30, 0).getTime();
    pushVisit(
      'https://www.seriouseats.com/the-food-lab-complete-sourdough-starter-guide',
      "The Food Lab's Complete Sourdough Starter Troubleshooting Guide - Serious Eats",
      ts
    );
  }

  visits.sort((a, b) => a.timestamp - b.timestamp);

  return {
    visits,
    sourceLabel: 'Sample 2026 Browsing History',
    rawCount: visits.length,
  };
}
