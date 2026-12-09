import type { WrappedReport } from '../types';

export interface SlideDefinition {
  id: string;
  themeClass: string;
  kicker: string;
  renderBody: (report: WrappedReport) => string;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

export function buildSlides(report: WrappedReport): SlideDefinition[] {
  const slides: SlideDefinition[] = [
    {
      id: 'cover',
      themeClass: 'theme-lime',
      kicker: 'YEAR IN TABS',
      renderBody: (r) => `
        <div class="slide-stack slide-cover">
          <div class="pill-badge">${escapeHtml(r.dateRangeText)}</div>
          <h1 class="display-title">${escapeHtml(r.spanLabel)}</h1>
          <p class="lead-copy">
            You opened <strong>${formatNumber(r.totalVisits)}</strong> pages across
            <strong>${formatNumber(r.uniqueDomains)}</strong> corners of the web.
          </p>
          <div class="stat-grid-3">
            <div class="mini-stat">
              <span class="mini-num">${formatNumber(r.activeDays)}</span>
              <span class="mini-label">Active Days</span>
            </div>
            <div class="mini-stat">
              <span class="mini-num">${r.longestStreakDays}d</span>
              <span class="mini-label">Best Streak</span>
            </div>
            <div class="mini-stat">
              <span class="mini-num">${formatNumber(r.redactedCount)}</span>
              <span class="mini-label">Auto-Redacted</span>
            </div>
          </div>
          <div class="cover-footnote">
            Privacy Shield automatically filtered out utility noise & sensitive pages locally in your browser.
          </div>
        </div>
      `,
    },
  ];

  if (report.eras.length > 0) {
    slides.push({
      id: 'eras',
      themeClass: 'theme-cream',
      kicker: 'YOUR INTERNET ERAS',
      renderBody: (r) => `
        <div class="slide-stack">
          <h2 class="slide-heading">Every few weeks, a new <em>obsession</em> took over.</h2>
          <div class="era-list">
            ${r.eras
              .map(
                (era, idx) => `
              <div class="era-row">
                <div class="era-meta">
                  <span class="era-index">0${idx + 1}</span>
                  <span class="era-month">${escapeHtml(era.monthLabel)}</span>
                </div>
                <div class="era-content">
                  <div class="era-headline">${escapeHtml(era.headline)}</div>
                  <div class="era-sub">Mostly on ${escapeHtml(era.topDomain)} · ${formatNumber(era.visits)} visits</div>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `,
    });
  }

  if (report.topHangouts.length > 0) {
    slides.push({
      id: 'hangouts',
      themeClass: 'theme-cobalt',
      kicker: 'DIGITAL HANGOUTS',
      renderBody: (r) => {
        const topFive = r.topHangouts.slice(0, 5);
        const maxVisits = topFive[0]?.visits || 1;
        return `
          <div class="slide-stack">
            <h2 class="slide-heading">Where you actually spent your <em>curiosity</em>.</h2>
            <p class="sub-copy">Search engines, email, and work utilities stripped out.</p>
            <div class="hangout-bars">
              ${topFive
                .map((h, i) => {
                  const width = Math.max(18, Math.round((h.visits / maxVisits) * 100));
                  return `
                    <div class="hangout-item">
                      <div class="hangout-top">
                        <span class="hangout-rank">#${i + 1}</span>
                        <span class="hangout-name">${escapeHtml(h.label)}</span>
                        <span class="hangout-count">${formatNumber(h.visits)}</span>
                      </div>
                      <div class="hangout-track">
                        <div class="hangout-fill" style="width:${width}%"></div>
                      </div>
                      <div class="hangout-cat">${escapeHtml(h.category)} · ${escapeHtml(h.domain)}</div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        `;
      },
    });
  }

  if (report.rabbitHole) {
    slides.push({
      id: 'rabbithole',
      themeClass: 'theme-violet',
      kicker: 'DEEPEST RABBIT HOLE',
      renderBody: (r) => {
        const rh = r.rabbitHole!;
        return `
          <div class="slide-stack">
            <div class="pill-badge">${escapeHtml(rh.dateLabel)} · ${escapeHtml(rh.timeLabel)}</div>
            <h2 class="slide-heading">You fell <em>${rh.totalSteps} tabs deep</em> in ${rh.durationMinutes} min.</h2>
            <div class="rabbit-trail">
              ${rh.steps
                .map((step, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === rh.steps.length - 1;
                  const tag = isFirst ? 'STARTED AT' : isLast ? 'ENDED UP AT' : '→';
                  return `
                    <div class="trail-node ${isFirst ? 'is-start' : ''} ${isLast ? 'is-end' : ''}">
                      <div class="trail-dot"></div>
                      <div class="trail-card">
                        <div class="trail-tag">${tag} · ${escapeHtml(step.domain)}</div>
                        <div class="trail-title">${escapeHtml(step.title)}</div>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        `;
      },
    });
  }

  slides.push({
    id: 'dayvsnight',
    themeClass: 'theme-midnight',
    kicker: 'DAYTIME YOU VS. 2 AM YOU',
    renderBody: (r) => {
      const dn = r.dayVsNight;
      const maxH = Math.max(...dn.hourlyCounts, 1);
      const bars = dn.hourlyCounts
        .map((c, h) => {
          const pct = Math.max(6, Math.round((c / maxH) * 100));
          const isNight = h >= 23 || h < 5;
          const isPeak = h === dn.peakHour;
          return `<div class="hour-bar ${isNight ? 'is-night' : ''} ${isPeak ? 'is-peak' : ''}" style="height:${pct}%" title="${h}:00 (${c})"></div>`;
        })
        .join('');

      return `
        <div class="slide-stack">
          <h2 class="slide-heading">Peak curiosity hits at <em>${escapeHtml(dn.peakHourLabel)}</em>.</h2>
          <div class="sparkline-wrap">
            <div class="sparkline-bars">${bars}</div>
            <div class="sparkline-axis">
              <span>12 AM</span>
              <span>6 AM</span>
              <span>12 PM</span>
              <span>6 PM</span>
              <span>11 PM</span>
            </div>
          </div>
          <div class="split-compare">
            <div class="compare-card is-day">
              <div class="compare-label">9 AM – 5 PM</div>
              <div class="compare-site">${escapeHtml(dn.daytimeTopDomain)}</div>
              <div class="compare-chips">
                ${(dn.daytimeTopics.length ? dn.daytimeTopics : ['Docs', 'News'])
                  .map((t) => `<span class="chip">${escapeHtml(t)}</span>`)
                  .join('')}
              </div>
            </div>
            <div class="compare-card is-night">
              <div class="compare-label">AFTER 11 PM (${dn.lateNightPct}%)</div>
              <div class="compare-site">${escapeHtml(dn.lateNightTopDomain)}</div>
              <div class="compare-chips">
                ${(dn.lateNightTopics.length ? dn.lateNightTopics : ['Late trivia', 'Essays'])
                  .map((t) => `<span class="chip">${escapeHtml(t)}</span>`)
                  .join('')}
              </div>
            </div>
          </div>
        </div>
      `;
    },
  });

  if (report.oneDayObsession) {
    slides.push({
      id: 'obsession',
      themeClass: 'theme-crimson',
      kicker: 'THE ONE-DAY OBSESSION',
      renderBody: (r) => {
        const obs = r.oneDayObsession!;
        return `
          <div class="slide-stack">
            <div class="pill-badge">${escapeHtml(obs.dateLabel)}</div>
            <h2 class="slide-heading">One day, <em>${escapeHtml(obs.topic)}</em> took over ${obs.shareOfDayPct}% of your brain.</h2>
            <div class="big-callout">
              <span class="callout-num">${obs.visits}</span>
              <span class="callout-unit">visits in a single day · mostly on ${escapeHtml(obs.domain)}</span>
            </div>
            <div class="sample-list">
              ${obs.sampleTitles
                .map((t) => `<div class="sample-pill">“${escapeHtml(t)}”</div>`)
                .join('')}
            </div>
          </div>
        `;
      },
    });
  }

  if (report.unfinishedLoop || report.categories.length > 0) {
    slides.push({
      id: 'loop',
      themeClass: 'theme-emerald',
      kicker: 'CURIOSITY DNA & LOOPS',
      renderBody: (r) => {
        const loop = r.unfinishedLoop;
        return `
          <div class="slide-stack">
            ${
              loop
                ? `
              <h2 class="slide-heading">The page you kept <em>coming back to</em>.</h2>
              <div class="loop-card">
                <div class="loop-domain">${escapeHtml(loop.domain)}</div>
                <div class="loop-title">${escapeHtml(loop.title)}</div>
                <div class="loop-meta">Reopened <strong>${loop.visits} times</strong> across <strong>${loop.activeDays} different days</strong></div>
              </div>
            `
                : `<h2 class="slide-heading">Your curiosity <em>breakdown</em>.</h2>`
            }
            <div class="dna-section">
              <div class="dna-label">YOUR WEB MIX</div>
              <div class="dna-bar">
                ${r.categories
                  .map(
                    (c) =>
                      `<div class="dna-seg" style="width:${c.pct}%;background:${c.color}" title="${escapeHtml(c.name)} ${c.pct}%"></div>`
                  )
                  .join('')}
              </div>
              <div class="dna-legend">
                ${r.categories
                  .slice(0, 4)
                  .map(
                    (c) => `
                  <div class="dna-item">
                    <span class="dna-swatch" style="background:${c.color}"></span>
                    <span class="dna-name">${escapeHtml(c.name)}</span>
                    <span class="dna-pct">${c.pct}%</span>
                  </div>
                `
                  )
                  .join('')}
              </div>
            </div>
          </div>
        `;
      },
    });
  }

  slides.push({
    id: 'archetype',
    themeClass: 'theme-holo',
    kicker: 'YOUR CURIOSITY ARCHETYPE',
    renderBody: (r) => {
      const a = r.archetype;
      const topHangout = r.topHangouts[0]?.label ?? 'The Open Web';
      const topEra = r.eras[r.eras.length - 1]?.headline ?? 'Deep Dives';
      return `
        <div class="slide-stack slide-summary">
          <div class="archetype-badge">${escapeHtml(a.badge)}</div>
          <h2 class="archetype-name">${escapeHtml(a.name)}</h2>
          <p class="archetype-tagline">“${escapeHtml(a.tagline)}”</p>
          <p class="archetype-desc">${escapeHtml(a.description)}</p>
          <div class="trait-row">
            ${a.traits.map((t) => `<span class="trait-chip">${escapeHtml(t)}</span>`).join('')}
          </div>
          <div class="summary-footer-grid">
            <div>
              <span class="sf-label">TOP HANGOUT</span>
              <span class="sf-val">${escapeHtml(topHangout)}</span>
            </div>
            <div>
              <span class="sf-label">LATEST ERA</span>
              <span class="sf-val">${escapeHtml(topEra)}</span>
            </div>
            <div>
              <span class="sf-label">PEAK HOUR</span>
              <span class="sf-val">${escapeHtml(r.dayVsNight.peakHourLabel)}</span>
            </div>
            <div>
              <span class="sf-label">SITES EXPLORED</span>
              <span class="sf-val">${formatNumber(r.uniqueDomains)}</span>
            </div>
          </div>
        </div>
      `;
    },
  });

  return slides;
}
