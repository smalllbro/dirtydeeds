export type OsKey = 'mac' | 'windows' | 'linux';
export type BrowserKey = 'chrome' | 'firefox' | 'safari' | 'takeout';

export interface PathGuide {
  browserLabel: string;
  fileName: string;
  path: string;
  note: string;
}

export const PATH_GUIDES: Record<OsKey, Record<BrowserKey, PathGuide>> = {
  mac: {
    chrome: {
      browserLabel: 'Chrome / Brave / Arc',
      fileName: 'History',
      path: '~/Library/Application Support/Google/Chrome/Default/History',
      note: 'Press Cmd+Shift+G in the file picker and paste this path. Chrome keeps ~90 days locally; use Google Takeout for a full year.',
    },
    firefox: {
      browserLabel: 'Firefox',
      fileName: 'places.sqlite',
      path: '~/Library/Application Support/Firefox/Profiles/',
      note: 'Open your *.default-release folder and select places.sqlite. Firefox usually keeps a full year+ of visits.',
    },
    safari: {
      browserLabel: 'Safari',
      fileName: 'History.db',
      path: '~/Library/Safari/History.db',
      note: 'You may need to copy History.db to your Desktop first in Finder if macOS restricts browser access to ~/Library/Safari.',
    },
    takeout: {
      browserLabel: 'Google Takeout (Full Year)',
      fileName: 'History.json / MyActivity.json',
      path: 'https://takeout.google.com',
      note: 'Export "Chrome" (History.json) or "My Activity → Chrome / Search" in JSON format, unzip, and drop the JSON file here.',
    },
  },
  windows: {
    chrome: {
      browserLabel: 'Chrome / Edge / Brave',
      fileName: 'History',
      path: '%LOCALAPPDATA%\\Google\\Chrome\\User Data\\Default\\History',
      note: 'Tip: Chrome locks this file while open on Windows—copy it to your Desktop first (or close Chrome briefly). Local history spans ~90 days.',
    },
    firefox: {
      browserLabel: 'Firefox',
      fileName: 'places.sqlite',
      path: '%APPDATA%\\Mozilla\\Firefox\\Profiles\\',
      note: 'Open your *.default-release profile folder and drop places.sqlite here. Usually contains 1+ year of history.',
    },
    safari: {
      browserLabel: 'Safari',
      fileName: 'macOS only',
      path: 'Safari history export is only available on macOS.',
      note: 'Use Chrome, Edge, Firefox, or Google Takeout JSON on Windows.',
    },
    takeout: {
      browserLabel: 'Google Takeout (Full Year)',
      fileName: 'History.json / MyActivity.json',
      path: 'https://takeout.google.com',
      note: 'Export "Chrome" or "My Activity" as JSON from Google Takeout for a full 12-month Wrapped across desktop + mobile.',
    },
  },
  linux: {
    chrome: {
      browserLabel: 'Chrome / Chromium / Brave',
      fileName: 'History',
      path: '~/.config/google-chrome/Default/History',
      note: 'For Chromium use ~/.config/chromium/Default/History. Chrome retains ~90 days locally; use Takeout for a full year.',
    },
    firefox: {
      browserLabel: 'Firefox',
      fileName: 'places.sqlite',
      path: '~/.mozilla/firefox/',
      note: 'Inside your *.default-release profile folder, pick places.sqlite (or copy it to /tmp if Firefox has it locked).',
    },
    safari: {
      browserLabel: 'Safari',
      fileName: 'macOS only',
      path: 'Safari is only available on macOS.',
      note: 'Use Chrome, Chromium, Firefox, or Google Takeout JSON on Linux.',
    },
    takeout: {
      browserLabel: 'Google Takeout (Full Year)',
      fileName: 'History.json / MyActivity.json',
      path: 'https://takeout.google.com',
      note: 'Export "Chrome" or "My Activity" as JSON from Google Takeout, unzip, and drop the JSON file here.',
    },
  },
};
