import type { ParseResult, VisitRecord } from '../types';

export interface LoadedHistoryFile {
  key: string;
  fileName: string;
  sourceLabel: string;
  rawCount: number;
  visits: VisitRecord[];
  isDemo?: boolean;
}

export interface MergedHistoryResult extends ParseResult {
  fileCount: number;
  duplicateCount: number;
}

function dedupeKey(visit: VisitRecord): string {
  // Collapse identical URL visits occurring within the same 5-second bucket
  const bucket = Math.floor(visit.timestamp / 5000);
  const normalizedUrl = visit.url.replace(/#.*$/, '').replace(/\/$/, '');
  return `${bucket}|${normalizedUrl}`;
}

export function mergeHistoryFiles(files: LoadedHistoryFile[]): MergedHistoryResult {
  if (files.length === 0) {
    return {
      visits: [],
      sourceLabel: 'No files loaded',
      rawCount: 0,
      fileCount: 0,
      duplicateCount: 0,
    };
  }

  // Rebase visit IDs per file so fromVisitId click-chains never collide across files
  const rebased: VisitRecord[] = [];
  let idOffset = 0;

  for (const file of files) {
    let maxLocalId = 0;
    for (const v of file.visits) {
      if (v.id > maxLocalId) maxLocalId = v.id;
    }

    for (const v of file.visits) {
      rebased.push({
        ...v,
        id: v.id + idOffset,
        fromVisitId: v.fromVisitId !== undefined ? v.fromVisitId + idOffset : undefined,
      });
    }

    idOffset += maxLocalId + 1;
  }

  // Deduplicate overlapping exports (e.g., Chrome local History + Google Takeout)
  // Keep records with fromVisitId when both exist, and remap any child links if needed.
  const keptByKey = new Map<string, VisitRecord>();
  const idRemap = new Map<number, number>();
  let duplicateCount = 0;

  for (const v of rebased) {
    const key = dedupeKey(v);
    const existing = keptByKey.get(key);
    if (!existing) {
      keptByKey.set(key, v);
      continue;
    }

    duplicateCount++;
    const preferIncoming =
      (v.fromVisitId !== undefined && existing.fromVisitId === undefined) ||
      (v.fromVisitId === undefined &&
        existing.fromVisitId === undefined &&
        v.title.length > existing.title.length);

    if (preferIncoming) {
      idRemap.set(existing.id, v.id);
      keptByKey.set(key, v);
    } else {
      idRemap.set(v.id, existing.id);
    }
  }

  const mergedVisits: VisitRecord[] = [];
  for (const v of keptByKey.values()) {
    const remappedParent =
      v.fromVisitId !== undefined ? (idRemap.get(v.fromVisitId) ?? v.fromVisitId) : undefined;
    mergedVisits.push(
      remappedParent !== v.fromVisitId ? { ...v, fromVisitId: remappedParent } : v
    );
  }

  mergedVisits.sort((a, b) => a.timestamp - b.timestamp);

  const uniqueSources = [...new Set(files.map((f) => f.sourceLabel))];
  let sourceLabel: string;
  if (files.length === 1) {
    sourceLabel = files[0].sourceLabel;
  } else if (uniqueSources.length <= 2) {
    sourceLabel = `${files.length} files · ${uniqueSources.join(' + ')}`;
  } else {
    sourceLabel = `${files.length} history files merged`;
  }

  return {
    visits: mergedVisits,
    sourceLabel,
    rawCount: rebased.length,
    fileCount: files.length,
    duplicateCount,
  };
}
