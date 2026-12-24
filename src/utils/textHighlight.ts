import type { ContradictionReceipt } from '../types/analysis.ts';

export interface HighlightSegment {
  text: string;
  kind: 'plain' | 'quote_a' | 'quote_b';
}

interface MatchSpan {
  start: number;
  end: number;
  kind: 'quote_a' | 'quote_b';
}

interface NormalizedMap {
  normalized: string;
  indexMap: number[];
}

/**
 * Normalizes smart quotes, dashes, and collapsed whitespace while keeping
 * a 1:1 index map back to the original sourceText character positions.
 */
function buildNormalizedMap(input: string): NormalizedMap {
  let normalized = '';
  const indexMap: number[] = [];
  let prevWasSpace = false;

  for (let i = 0; i < input.length; i++) {
    let ch = input[i] ?? '';

    if (ch === '\u2018' || ch === '\u2019') ch = "'";
    else if (ch === '\u201C' || ch === '\u201D') ch = '"';
    else if (ch === '\u2013' || ch === '\u2014') ch = '-';

    const isSpace = /\s/.test(ch);
    if (isSpace) {
      if (!prevWasSpace && normalized.length > 0) {
        normalized += ' ';
        indexMap.push(i);
      }
      prevWasSpace = true;
      continue;
    }

    prevWasSpace = false;
    const lower = ch.toLowerCase();
    for (const lowerCh of lower) {
      normalized += lowerCh;
      indexMap.push(i);
    }
  }

  const trimmed = normalized.trimEnd();
  return { normalized: trimmed, indexMap: indexMap.slice(0, trimmed.length) };
}

function normalizeNeedle(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function segmentContradictionHighlights(
  sourceText: string,
  receipt: ContradictionReceipt | null | undefined,
  options?: { crisisFlag?: boolean }
): HighlightSegment[] {
  if (!sourceText) return [];
  if (options?.crisisFlag || !receipt) {
    return [{ text: sourceText, kind: 'plain' }];
  }

  const candidates: Array<{ needle: string; kind: 'quote_a' | 'quote_b' }> = [
    { needle: normalizeNeedle(receipt.quote_a), kind: 'quote_a' as const },
    { needle: normalizeNeedle(receipt.quote_b), kind: 'quote_b' as const },
  ].filter((c) => c.needle.length >= 4);

  if (candidates.length === 0) {
    return [{ text: sourceText, kind: 'plain' }];
  }

  const { normalized, indexMap } = buildNormalizedMap(sourceText);
  const rawSpans: MatchSpan[] = [];

  for (const candidate of candidates) {
    const idx = normalized.indexOf(candidate.needle);
    if (idx === -1) continue;

    const origStart = indexMap[idx];
    const origEndBase = indexMap[idx + candidate.needle.length - 1];
    if (origStart === undefined || origEndBase === undefined) continue;

    rawSpans.push({
      start: origStart,
      end: origEndBase + 1,
      kind: candidate.kind,
    });
  }

  if (rawSpans.length === 0) {
    return [{ text: sourceText, kind: 'plain' }];
  }

  rawSpans.sort((a, b) => a.start - b.start || b.end - a.end);

  const nonOverlapping: MatchSpan[] = [];
  let cursor = 0;
  for (const span of rawSpans) {
    if (span.start < cursor) continue;
    nonOverlapping.push(span);
    cursor = span.end;
  }

  const segments: HighlightSegment[] = [];
  let pos = 0;
  for (const span of nonOverlapping) {
    if (span.start > pos) {
      segments.push({ text: sourceText.slice(pos, span.start), kind: 'plain' });
    }
    segments.push({
      text: sourceText.slice(span.start, span.end),
      kind: span.kind,
    });
    pos = span.end;
  }
  if (pos < sourceText.length) {
    segments.push({ text: sourceText.slice(pos), kind: 'plain' });
  }

  return segments;
}
