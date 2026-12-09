import './styles.css';
import { toPng } from 'html-to-image';
import type { PrivacyConfig, WrappedReport } from './types';
import { parseHistoryFile } from './parsers/historyParser';
import {
  mergeHistoryFiles,
  type LoadedHistoryFile,
  type MergedHistoryResult,
} from './parsers/mergeHistory';
import { generateWrappedReport } from './analytics/engine';
import { generateSampleHistory } from './demo/sampleData';
import { buildSlides } from './ui/slides';
import { PATH_GUIDES, type BrowserKey, type OsKey } from './ui/pathGuides';

interface AppState {
  view: 'landing' | 'deck';
  os: OsKey;
  browser: BrowserKey;
  loading: boolean;
  error: string | null;
  copiedPath: boolean;
  loadedFiles: LoadedHistoryFile[];
  merged: MergedHistoryResult | null;
  privacy: PrivacyConfig;
  report: WrappedReport | null;
  slideIndex: number;
  showDomainDrawer: boolean;
  exporting: boolean;
}

function detectInitialOs(): OsKey {
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('win')) return 'windows';
  if (ua.includes('linux') && !ua.includes('android')) return 'linux';
  return 'mac';
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const state: AppState = {
  view: 'landing',
  os: detectInitialOs(),
  browser: 'chrome',
  loading: false,
  error: null,
  copiedPath: false,
  loadedFiles: [],
  merged: null,
  privacy: {
    strictSfw: true,
    hideUtility: true,
    hiddenDomains: [],
  },
  report: null,
  slideIndex: 0,
  showDomainDrawer: false,
  exporting: false,
};

const appEl = document.querySelector<HTMLDivElement>('#app')!;

function recomputeReport(): void {
  if (state.loadedFiles.length === 0) {
    state.merged = null;
    state.report = null;
    return;
  }
  state.merged = mergeHistoryFiles(state.loadedFiles);
  state.report = generateWrappedReport(
    state.merged.visits,
    state.merged.sourceLabel,
    state.privacy
  );
  const slides = buildSlides(state.report);
  if (state.slideIndex >= slides.length) {
    state.slideIndex = Math.max(0, slides.length - 1);
  }
}

async function handleFilesSelection(fileList: FileList | File[], append = false): Promise<void> {
  const files = Array.from(fileList);
  if (files.length === 0) return;

  state.loading = true;
  state.error = null;
  render();

  // If appending onto real files, keep existing non-demo files; otherwise start fresh
  const baseFiles = append
    ? state.loadedFiles.filter((f) => !f.isDemo)
    : [];
  const nextFiles = [...baseFiles];
  const failures: string[] = [];
  let addedAny = false;

  for (const file of files) {
    try {
      const parsed = await parseHistoryFile(file);
      if (parsed.visits.length === 0) {
        failures.push(`${file.name}: no valid web visits found`);
        continue;
      }
      const key = `${file.name}:${file.size}:${file.lastModified}`;
      const existingIdx = nextFiles.findIndex((f) => f.key === key);
      const entry: LoadedHistoryFile = {
        key,
        fileName: file.name,
        sourceLabel: parsed.sourceLabel,
        rawCount: parsed.rawCount,
        visits: parsed.visits,
      };
      if (existingIdx >= 0) {
        nextFiles[existingIdx] = entry;
      } else {
        nextFiles.push(entry);
      }
      addedAny = true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'failed to parse';
      failures.push(`${file.name}: ${msg}`);
    }
  }

  state.loading = false;

  if (addedAny && nextFiles.length > 0) {
    state.loadedFiles = nextFiles;
    if (!append) {
      state.privacy.hiddenDomains = [];
      state.slideIndex = 0;
      state.showDomainDrawer = false;
    }
    recomputeReport();
    state.view = 'deck';
    state.error = failures.length > 0 ? `Skipped ${failures.join(' · ')}` : null;
  } else {
    state.error =
      failures.length > 0
        ? failures.join(' · ')
        : 'Could not read any valid visits from the selected files.';
  }

  render();
}

function removeLoadedFile(fileKey: string): void {
  state.loadedFiles = state.loadedFiles.filter((f) => f.key !== fileKey);
  state.error = null;
  if (state.loadedFiles.length === 0) {
    state.merged = null;
    state.report = null;
    state.view = 'landing';
  } else {
    recomputeReport();
  }
  render();
}

function launchDemo(): void {
  state.error = null;
  const sample = generateSampleHistory();
  state.loadedFiles = [
    {
      key: 'demo:2026',
      fileName: 'Sample 2026 Data',
      sourceLabel: sample.sourceLabel,
      rawCount: sample.rawCount,
      visits: sample.visits,
      isDemo: true,
    },
  ];
  state.privacy.hiddenDomains = [];
  state.slideIndex = 0;
  state.showDomainDrawer = false;
  recomputeReport();
  state.view = 'deck';
  render();
}

function goSlide(delta: number): void {
  if (!state.report) return;
  const total = buildSlides(state.report).length;
  const next = Math.max(0, Math.min(total - 1, state.slideIndex + delta));
  if (next !== state.slideIndex) {
    state.slideIndex = next;
    render();
  }
}

async function exportCurrentSlidePng(): Promise<void> {
  const frame = document.querySelector<HTMLElement>('#story-card-export');
  if (!frame || !state.report || state.exporting) return;

  state.exporting = true;
  render();

  try {
    const freshFrame = document.querySelector<HTMLElement>('#story-card-export');
    if (!freshFrame) return;
    const dataUrl = await toPng(freshFrame, {
      pixelRatio: 2.5,
      cacheBust: true,
    });
    const slides = buildSlides(state.report);
    const slideId = slides[state.slideIndex]?.id ?? 'slide';
    const link = document.createElement('a');
    link.download = `year-in-tabs-${slideId}.png`;
    link.href = dataUrl;
    link.click();
  } catch (err) {
    console.error('PNG export failed:', err);
  } finally {
    state.exporting = false;
    render();
  }
}

function renderLanding(): string {
  const guide = PATH_GUIDES[state.os][state.browser];
  const osOptions: { key: OsKey; label: string }[] = [
    { key: 'mac', label: 'macOS' },
    { key: 'windows', label: 'Windows' },
    { key: 'linux', label: 'Linux' },
  ];
  const browserOptions: { key: BrowserKey; label: string }[] = [
    { key: 'chrome', label: 'Chrome / Brave / Arc' },
    { key: 'firefox', label: 'Firefox' },
    { key: 'safari', label: 'Safari' },
    { key: 'takeout', label: 'Google Takeout' },
  ];

  return `
    <main class="landing-shell">
      <header class="topbar">
        <div class="brand-mark">
          <span class="brand-dot"></span>
          <span>Year in Tabs</span>
        </div>
        <div class="privacy-pill">100% LOCAL · ZERO UPLOADS</div>
      </header>

      <section class="hero">
        <h1>Your year on the web, <em>wrapped</em>.</h1>
        <p>
          Turn your browser history into a shareable story of your rabbit holes,
          monthly obsessions, and 2 AM curiosity—computed entirely inside this tab.
        </p>
      </section>

      <section id="dropzone" class="dropzone">
        <input id="file-input" type="file" multiple hidden />
        <div class="dropzone-icon">↓</div>
        <h2>Drop one or more history files here</h2>
        <p class="dropzone-sub">
          Combine Chrome/Edge/Brave <code>History</code>, Firefox <code>places.sqlite</code>,
          Safari <code>History.db</code>, and Google Takeout <code>JSON</code> together—overlaps are deduplicated automatically.
        </p>
        <div class="dropzone-actions">
          <button id="btn-pick-file" class="btn-primary" type="button">Choose History Files</button>
          <button id="btn-demo" class="btn-secondary" type="button">Try Sample 2026 Data</button>
        </div>
        ${
          state.loading
            ? `<div class="status-banner is-loading">Reading history files locally in WebAssembly…</div>`
            : ''
        }
        ${
          state.error
            ? `<div class="status-banner is-error">${escapeHtml(state.error)}</div>`
            : ''
        }
      </section>

      <section class="trust-grid">
        <div class="trust-card">
          <h3>Disconnect Wi-Fi to verify</h3>
          <p>SQLite parsing runs in local WebAssembly right in your browser. Zero bytes ever leave your device.</p>
        </div>
        <div class="trust-card">
          <h3>Multi-Browser Merge</h3>
          <p>Drop Chrome + Firefox + Safari + Google Takeout together to combine desktop and mobile into one timeline.</p>
        </div>
        <div class="trust-card">
          <h3>Curate Before You Share</h3>
          <p>Banking, health, and utilities are auto-redacted—and you can hide any site live before exporting PNG cards.</p>
        </div>
      </section>

      <section class="guide-panel">
        <div class="guide-header">
          <h3>Where do I find my history file?</h3>
          <div class="segmented" role="tablist">
            ${osOptions
              .map(
                (o) => `
              <button
                type="button"
                class="seg-btn ${state.os === o.key ? 'is-active' : ''}"
                data-os="${o.key}"
              >${o.label}</button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="browser-tabs">
          ${browserOptions
            .map(
              (b) => `
            <button
              type="button"
              class="browser-tab ${state.browser === b.key ? 'is-active' : ''}"
              data-browser="${b.key}"
            >${b.label}</button>
          `
            )
            .join('')}
        </div>

        <div class="path-box">
          <code>${guide.path}</code>
          <button id="btn-copy-path" class="copy-btn" type="button">
            ${state.copiedPath ? 'Copied!' : 'Copy path'}
          </button>
        </div>
        <p class="guide-note">${guide.note}</p>
      </section>
    </main>
  `;
}

function renderDeck(): string {
  const report = state.report!;
  const merged = state.merged!;
  const slides = buildSlides(report);
  const current = slides[state.slideIndex] ?? slides[0];

  const visibleDomains = report.topHangouts.map((h) => h.domain);
  const hiddenDomains = state.privacy.hiddenDomains;
  const isDemoOnly = state.loadedFiles.length === 1 && Boolean(state.loadedFiles[0].isDemo);

  return `
    <main id="deck-dropzone" class="deck-shell">
      <input id="deck-add-input" type="file" multiple hidden />

      <div class="deck-header">
        <button id="btn-back" class="back-btn" type="button">← Start over</button>
        <span class="deck-source">${escapeHtml(report.sourceLabel)} · ${state.slideIndex + 1}/${slides.length}</span>
        <button id="btn-add-files" class="add-file-btn" type="button" ${state.loading ? 'disabled' : ''}>
          ${state.loading ? 'Merging…' : '+ Add file'}
        </button>
      </div>

      ${
        !isDemoOnly
          ? `
        <div class="loaded-files-bar">
          ${state.loadedFiles
            .map(
              (f) => `
            <span class="file-chip">
              <span class="file-chip-name">${escapeHtml(f.fileName)}</span>
              <span class="file-chip-count">${f.rawCount.toLocaleString('en-US')}</span>
              <button
                type="button"
                class="file-chip-remove"
                data-remove-file="${escapeHtml(f.key)}"
                aria-label="Remove ${escapeHtml(f.fileName)}"
              >×</button>
            </span>
          `
            )
            .join('')}
          ${
            merged.duplicateCount > 0
              ? `<span class="dedupe-note">${merged.duplicateCount.toLocaleString('en-US')} overlaps merged</span>`
              : ''
          }
        </div>
      `
          : ''
      }

      ${
        state.error
          ? `<div class="status-banner is-error deck-banner">${escapeHtml(state.error)}</div>`
          : ''
      }

      <div class="stage-row">
        <button
          id="btn-prev"
          class="nav-arrow"
          type="button"
          aria-label="Previous slide"
          ${state.slideIndex === 0 ? 'disabled' : ''}
        >←</button>

        <article id="story-card-export" class="story-frame ${current.themeClass}">
          <div>
            <div class="progress-bars">
              ${slides
                .map(
                  (s, i) => `
                <div
                  class="progress-seg ${i < state.slideIndex ? 'is-done' : ''} ${i === state.slideIndex ? 'is-active' : ''}"
                  data-slide="${i}"
                  title="${s.kicker}"
                ></div>
              `
                )
                .join('')}
            </div>
            <div class="slide-kicker-row">
              <span>${current.kicker}</span>
              <span>0${state.slideIndex + 1} / 0${slides.length}</span>
            </div>
          </div>

          <div class="slide-body">
            ${current.renderBody(report)}
          </div>

          <div class="slide-footer">
            <span>YEAR IN TABS</span>
            <span>LOCAL · ZERO-UPLOAD</span>
          </div>
        </article>

        <button
          id="btn-next"
          class="nav-arrow"
          type="button"
          aria-label="Next slide"
          ${state.slideIndex >= slides.length - 1 ? 'disabled' : ''}
        >→</button>
      </div>

      <section class="curate-bar">
        <div class="curate-toggles">
          <button
            id="btn-toggle-sfw"
            type="button"
            class="toggle-chip ${state.privacy.strictSfw ? 'is-on' : ''}"
          >SFW Shield: ${state.privacy.strictSfw ? 'ON' : 'OFF'}</button>
          <button
            id="btn-toggle-utility"
            type="button"
            class="toggle-chip ${state.privacy.hideUtility ? 'is-on' : ''}"
          >Hide Utilities: ${state.privacy.hideUtility ? 'ON' : 'OFF'}</button>
          <button
            id="btn-toggle-drawer"
            type="button"
            class="toggle-chip ${state.showDomainDrawer || hiddenDomains.length > 0 ? 'is-on' : ''}"
          >Hide Sites${hiddenDomains.length > 0 ? ` (${hiddenDomains.length})` : ''}</button>
        </div>

        <button
          id="btn-export-png"
          type="button"
          class="export-btn"
          ${state.exporting ? 'disabled' : ''}
        >${state.exporting ? 'Saving…' : 'Save Card PNG'}</button>
      </section>

      ${
        state.showDomainDrawer
          ? `
        <section class="domain-drawer">
          <div class="drawer-title">
            <span>Click any site to scrub it from your Wrapped</span>
            ${
              hiddenDomains.length > 0
                ? `<button id="btn-reset-hidden" type="button" class="copy-btn">Restore all</button>`
                : ''
            }
          </div>
          <div class="domain-chips">
            ${visibleDomains
              .map(
                (d) =>
                  `<button type="button" class="domain-pill" data-hide-domain="${escapeHtml(d)}">× ${escapeHtml(d)}</button>`
              )
              .join('')}
            ${hiddenDomains
              .map(
                (d) =>
                  `<button type="button" class="domain-pill is-hidden" data-restore-domain="${escapeHtml(d)}">+ ${escapeHtml(d)}</button>`
              )
              .join('')}
          </div>
        </section>
      `
          : ''
      }

      <div id="deck-drop-overlay" class="deck-drop-overlay" aria-hidden="true">
        <div class="deck-drop-box">Drop history files to merge into your Wrapped</div>
      </div>
    </main>
  `;
}

function bindLandingEvents(): void {
  const dropzone = document.querySelector<HTMLElement>('#dropzone');
  const fileInput = document.querySelector<HTMLInputElement>('#file-input');
  const pickBtn = document.querySelector<HTMLButtonElement>('#btn-pick-file');
  const demoBtn = document.querySelector<HTMLButtonElement>('#btn-demo');
  const copyBtn = document.querySelector<HTMLButtonElement>('#btn-copy-path');

  pickBtn?.addEventListener('click', () => fileInput?.click());
  demoBtn?.addEventListener('click', launchDemo);

  fileInput?.addEventListener('change', () => {
    if (fileInput.files && fileInput.files.length > 0) {
      void handleFilesSelection(fileInput.files, false);
    }
  });

  if (dropzone) {
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragging');
    });
    dropzone.addEventListener('dragleave', () => {
      dropzone.classList.remove('is-dragging');
    });
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragging');
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        void handleFilesSelection(e.dataTransfer.files, false);
      }
    });
  }

  document.querySelectorAll<HTMLButtonElement>('[data-os]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.os = btn.dataset.os as OsKey;
      state.copiedPath = false;
      render();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-browser]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.browser = btn.dataset.browser as BrowserKey;
      state.copiedPath = false;
      render();
    });
  });

  copyBtn?.addEventListener('click', async () => {
    const text = PATH_GUIDES[state.os][state.browser].path;
    try {
      await navigator.clipboard.writeText(text);
      state.copiedPath = true;
      render();
      setTimeout(() => {
        state.copiedPath = false;
        if (state.view === 'landing') render();
      }, 1600);
    } catch {
      // Clipboard may be unavailable in insecure context
    }
  });
}

let touchStartX = 0;

function bindDeckEvents(): void {
  const deckEl = document.querySelector<HTMLElement>('#deck-dropzone');
  const overlay = document.querySelector<HTMLElement>('#deck-drop-overlay');
  const addInput = document.querySelector<HTMLInputElement>('#deck-add-input');

  document.querySelector('#btn-back')?.addEventListener('click', () => {
    state.view = 'landing';
    state.error = null;
    render();
  });

  document.querySelector('#btn-add-files')?.addEventListener('click', () => {
    addInput?.click();
  });

  addInput?.addEventListener('change', () => {
    if (addInput.files && addInput.files.length > 0) {
      void handleFilesSelection(addInput.files, true);
    }
  });

  document.querySelectorAll<HTMLButtonElement>('[data-remove-file]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.removeFile;
      if (key) removeLoadedFile(key);
    });
  });

  if (deckEl && overlay) {
    let dragDepth = 0;
    deckEl.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragDepth++;
      overlay.classList.add('is-visible');
    });
    deckEl.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    deckEl.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) overlay.classList.remove('is-visible');
    });
    deckEl.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      overlay.classList.remove('is-visible');
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        void handleFilesSelection(e.dataTransfer.files, true);
      }
    });
  }

  document.querySelector('#btn-prev')?.addEventListener('click', () => goSlide(-1));
  document.querySelector('#btn-next')?.addEventListener('click', () => goSlide(1));

  document.querySelectorAll<HTMLElement>('[data-slide]').forEach((seg) => {
    seg.addEventListener('click', () => {
      const idx = Number(seg.dataset.slide);
      if (!Number.isNaN(idx)) {
        state.slideIndex = idx;
        render();
      }
    });
  });

  const card = document.querySelector<HTMLElement>('#story-card-export');
  card?.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0]?.clientX ?? 0;
  });
  card?.addEventListener('touchend', (e) => {
    const endX = e.changedTouches[0]?.clientX ?? 0;
    const diff = endX - touchStartX;
    if (Math.abs(diff) > 45) {
      goSlide(diff < 0 ? 1 : -1);
    }
  });

  // Tap left/right edges of card to navigate on mobile/desktop
  card?.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-slide]')) return;
    const rect = card.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.3) goSlide(-1);
    else if (relX > 0.7) goSlide(1);
  });

  document.querySelector('#btn-toggle-sfw')?.addEventListener('click', () => {
    state.privacy.strictSfw = !state.privacy.strictSfw;
    recomputeReport();
    render();
  });

  document.querySelector('#btn-toggle-utility')?.addEventListener('click', () => {
    state.privacy.hideUtility = !state.privacy.hideUtility;
    recomputeReport();
    render();
  });

  document.querySelector('#btn-toggle-drawer')?.addEventListener('click', () => {
    state.showDomainDrawer = !state.showDomainDrawer;
    render();
  });

  document.querySelector('#btn-export-png')?.addEventListener('click', () => {
    void exportCurrentSlidePng();
  });

  document.querySelector('#btn-reset-hidden')?.addEventListener('click', () => {
    state.privacy.hiddenDomains = [];
    recomputeReport();
    render();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-hide-domain]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const domain = btn.dataset.hideDomain;
      if (domain && !state.privacy.hiddenDomains.includes(domain)) {
        state.privacy.hiddenDomains = [...state.privacy.hiddenDomains, domain];
        recomputeReport();
        render();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-restore-domain]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const domain = btn.dataset.restoreDomain;
      if (domain) {
        state.privacy.hiddenDomains = state.privacy.hiddenDomains.filter((d) => d !== domain);
        recomputeReport();
        render();
      }
    });
  });
}

window.addEventListener('keydown', (e) => {
  if (state.view !== 'deck') return;
  if (e.key === 'ArrowRight' || e.key === ' ') {
    e.preventDefault();
    goSlide(1);
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    goSlide(-1);
  } else if (e.key === 'Escape') {
    state.view = 'landing';
    render();
  }
});

function render(): void {
  if (state.view === 'landing') {
    appEl.innerHTML = renderLanding();
    bindLandingEvents();
  } else {
    appEl.innerHTML = renderDeck();
    bindDeckEvents();
  }
}

render();
