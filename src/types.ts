export type HistorySource = 'chrome' | 'firefox' | 'safari' | 'takeout' | 'demo';

export interface VisitRecord {
  id: number;
  url: string;
  domain: string;
  title: string;
  timestamp: number; // Unix epoch ms
  fromVisitId?: number;
  source: HistorySource;
}

export interface ParseResult {
  visits: VisitRecord[];
  sourceLabel: string;
  rawCount: number;
}

export interface PrivacyConfig {
  strictSfw: boolean;
  hideUtility: boolean;
  hiddenDomains: string[];
}

export interface DomainStat {
  domain: string;
  label: string;
  category: string;
  visits: number;
  sharePct: number;
}

export interface CategoryStat {
  name: string;
  visits: number;
  pct: number;
  color: string;
}

export interface MonthlyEra {
  monthKey: string;
  monthLabel: string;
  headline: string;
  keywords: string[];
  topDomain: string;
  visits: number;
}

export interface RabbitHoleStep {
  title: string;
  domain: string;
  url: string;
}

export interface RabbitHole {
  dateLabel: string;
  timeLabel: string;
  steps: RabbitHoleStep[];
  totalSteps: number;
  durationMinutes: number;
  method: 'click-chain' | 'session';
}

export interface DayVsNight {
  hourlyCounts: number[]; // length 24
  peakHour: number;
  peakHourLabel: string;
  lateNightPct: number;
  daytimeTopics: string[];
  lateNightTopics: string[];
  daytimeTopDomain: string;
  lateNightTopDomain: string;
}

export interface OneDayObsession {
  dateLabel: string;
  topic: string;
  domain: string;
  visits: number;
  shareOfDayPct: number;
  sampleTitles: string[];
}

export interface UnfinishedLoop {
  title: string;
  domain: string;
  url: string;
  visits: number;
  activeDays: number;
}

export interface CuriosityArchetype {
  name: string;
  tagline: string;
  description: string;
  badge: string;
  traits: string[];
}

export interface WrappedReport {
  spanLabel: string;
  spanDays: number;
  dateRangeText: string;
  sourceLabel: string;
  totalVisits: number;
  analyzedVisits: number;
  redactedCount: number;
  uniqueDomains: number;
  activeDays: number;
  longestStreakDays: number;
  topHangouts: DomainStat[];
  categories: CategoryStat[];
  eras: MonthlyEra[];
  rabbitHole: RabbitHole | null;
  dayVsNight: DayVsNight;
  oneDayObsession: OneDayObsession | null;
  unfinishedLoop: UnfinishedLoop | null;
  archetype: CuriosityArchetype;
}
