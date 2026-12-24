import type { CardAspect, StoredEntry } from '../types/analysis.ts';
import { formatArchetypeTitle, getArchetypeAsset } from '../lib/archetypeAssets.ts';

export const SUBTEXT_SHARE_URL = 'subtext.app';

export function sanitizeMarkdownHeading(input: string): string {
  return input
    .replace(/\r?\n+/g, ' ')
    .replace(/^(\s*)(#{1,6}|>+)/, '$1\\$2')
    .trim();
}

export function sanitizeMarkdownLine(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^(\s*)(#{1,6}\s)/, '$1\\$2'))
    .join('\n')
    .trim();
}

export function formatChargeOutOfTen(charge: number): string {
  const scaled = Math.min(10, Math.max(0, charge * 10));
  return `${scaled.toFixed(1)}/10`;
}

export function formatEntryDate(iso: string): string {
  try {
    const date = new Date(iso);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return iso.slice(0, 10);
  }
}

export function formatShortDate(iso: string): string {
  try {
    const date = new Date(iso);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return iso.slice(0, 10);
  }
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function entryToMarkdown(entry: StoredEntry): string {
  const { analysis } = entry;
  const lines: string[] = [];

  lines.push(`# ${sanitizeMarkdownHeading(analysis.entry_title)}`);
  lines.push('');
  lines.push(
    `Date: ${formatEntryDate(entry.createdAt)} · Mode: ${analysis.voice_mode_applied} · Modality: ${entry.inputKind} · Charge: ${formatChargeOutOfTen(analysis.emotional_charge)}`
  );
  lines.push('');

  if (analysis.crisis_flag) {
    lines.push('## Immediate Support Guidance');
    lines.push('');
    lines.push(sanitizeMarkdownLine(analysis.surface_summary));
    lines.push('');
    return lines.join('\n').trim() + '\n';
  }

  lines.push('## Literary Lenses (Hypotheses)');
  lines.push('');
  lines.push(`- Primary archetype: ${analysis.primary_archetype || 'None'}`);
  lines.push(`- Defense mechanism: ${analysis.defense_mechanism || 'None noted'}`);
  lines.push(`- Loops caught delta: ${analysis.loops_caught_delta}`);
  if (analysis.shareable_card?.stat_line) {
    lines.push(`- Stat line: ${sanitizeMarkdownHeading(analysis.shareable_card.stat_line)}`);
  }
  lines.push('');

  if (entry.sourceText?.trim()) {
    lines.push('## Original Entry');
    lines.push('');
    lines.push(sanitizeMarkdownLine(entry.sourceText));
    lines.push('');
  }

  if (analysis.surface_summary) {
    lines.push('## Surface Summary');
    lines.push('');
    lines.push(sanitizeMarkdownLine(analysis.surface_summary));
    lines.push('');
  }

  if (analysis.hidden_subtext) {
    lines.push('## Hidden Subtext');
    lines.push('');
    lines.push(sanitizeMarkdownLine(analysis.hidden_subtext));
    lines.push('');
  }

  if (analysis.contradiction_receipt) {
    lines.push('## Contradiction Receipt');
    lines.push('');
    lines.push(`- Exhibit A: "${sanitizeMarkdownLine(analysis.contradiction_receipt.quote_a).replace(/\n/g, ' ')}"`);
    lines.push(`- Exhibit B: "${sanitizeMarkdownLine(analysis.contradiction_receipt.quote_b).replace(/\n/g, ' ')}"`);
    lines.push(`- Tension: ${sanitizeMarkdownLine(analysis.contradiction_receipt.tension).replace(/\n/g, ' ')}`);
    lines.push('');
  }

  if (analysis.vocal_or_text_subtext.length > 0) {
    lines.push(entry.inputKind === 'audio' ? '## Vocal Subtext Flags' : '## Text Subtext Flags');
    lines.push('');
    for (const cue of analysis.vocal_or_text_subtext) {
      lines.push(`- ${sanitizeMarkdownLine(cue).replace(/\n/g, ' ')}`);
    }
    lines.push('');
  }

  if (analysis.recurring_motifs.length > 0) {
    lines.push('## Recurring Motifs');
    lines.push('');
    lines.push(analysis.recurring_motifs.map(sanitizeMarkdownHeading).join(' · '));
    lines.push('');
  }

  if (analysis.pattern_link) {
    lines.push('## Pattern Link');
    lines.push('');
    lines.push(sanitizeMarkdownLine(analysis.pattern_link));
    lines.push('');
  }

  if (analysis.uncomfortable_question) {
    lines.push('## Uncomfortable Question');
    lines.push('');
    lines.push(
      sanitizeMarkdownLine(analysis.uncomfortable_question)
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n')
    );
    lines.push('');
  }

  if (analysis.next_thread_prompt) {
    lines.push('## Next Thread Prompt');
    lines.push('');
    lines.push(sanitizeMarkdownLine(analysis.next_thread_prompt));
    lines.push('');
  }

  if (analysis.tomorrow_watch_for) {
    lines.push('## 24-Hour Watch');
    lines.push('');
    lines.push(sanitizeMarkdownLine(analysis.tomorrow_watch_for));
    lines.push('');
  }

  if (entry.reflectionNote?.trim()) {
    lines.push('## Personal Reflection');
    lines.push('');
    lines.push(sanitizeMarkdownLine(entry.reflectionNote));
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function ledgerToMarkdown(entries: StoredEntry[]): string {
  const header = [
    '# Subtext Ledger Export',
    '',
    `Exported: ${formatEntryDate(new Date().toISOString())} · Entries: ${entries.length}`,
    '',
    '---',
    '',
  ].join('\n');

  const body = entries.map((e) => entryToMarkdown(e)).join('\n---\n\n');
  return header + body;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width > maxWidth) {
        let partial = '';
        for (const ch of word) {
          if (ctx.measureText(partial + ch).width <= maxWidth) {
            partial += ch;
          } else {
            if (partial) lines.push(partial);
            partial = ch;
          }
        }
        current = partial;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRegistrationTicks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  color: string
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  // Top-right
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + len);
  // Bottom-left
  ctx.moveTo(x, y + h - len);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x + len, y + h);
  // Bottom-right
  ctx.moveTo(x + w - len, y + h);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w, y + h - len);
  ctx.stroke();
}

export interface RenderCardOptions {
  aspect: CardAspect;
  entryNumber?: number;
  totalLoopsCaught?: number;
  overarchingQuestion?: string;
  footerUrl?: string;
}

function drawMonogramMedallion(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  archetype: string,
  accentHex: string
) {
  ctx.fillStyle = '#0A0B0D';
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, size, size);
  const monogram = formatArchetypeTitle(archetype)
    .replace(/^The\s+/i, '')
    .split(/\s+/)
    .map((p) => p.charAt(0).toUpperCase())
    .join('')
    .slice(0, 2);
  ctx.fillStyle = accentHex;
  ctx.font = `700 ${Math.round(size * 0.36)}px "JetBrains Mono", monospace`;
  const w = ctx.measureText(monogram).width;
  ctx.fillText(monogram, x + (size - w) / 2, y + size * 0.62);
}

function loadCanvasImage(src: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined' || !src) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    const timer = window.setTimeout(() => {
      img.onload = null;
      img.onerror = null;
      resolve(null);
    }, 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawTelemetryStrip(
  ctx: CanvasRenderingContext2D,
  entry: StoredEntry,
  options: RenderCardOptions,
  x: number,
  top: number,
  width: number,
  height: number,
  palette: { stripBg: string; border: string; ink: string; muted: string; accent: string }
) {
  ctx.fillStyle = palette.stripBg;
  ctx.fillRect(x, top, width, height);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, top, width, height);

  const colPad = height <= 130 ? 20 : 26;
  const col1W = Math.round(width * 0.28);
  const col2W = Math.round(width * 0.48);
  const col3W = width - col1W - col2W;

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + col1W, top + 16);
  ctx.lineTo(x + col1W, top + height - 16);
  ctx.moveTo(x + col1W + col2W, top + 16);
  ctx.lineTo(x + col1W + col2W, top + height - 16);
  ctx.stroke();

  // Stat 1: Charge / 10 + mini bar
  ctx.fillStyle = palette.muted;
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('CHARGE', x + colPad, top + 38);
  ctx.fillStyle = palette.accent;
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillText(formatChargeOutOfTen(entry.analysis.emotional_charge), x + colPad, top + 78);

  const barW = Math.max(40, col1W - colPad * 2);
  ctx.fillStyle = '#1E232E';
  ctx.fillRect(x + colPad, top + height - 30, barW, 5);
  ctx.fillStyle = palette.accent;
  ctx.fillRect(
    x + colPad,
    top + height - 30,
    Math.max(6, Math.round(barW * Math.min(1, Math.max(0, entry.analysis.emotional_charge)))),
    5
  );

  // Stat 2: Defense Lens (wrapped cleanly)
  const col2X = x + col1W + colPad;
  const defMaxW = col2W - colPad * 2;
  ctx.fillStyle = palette.muted;
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('DEFENSE LENS', col2X, top + 38);

  const defenseText = entry.analysis.defense_mechanism || 'Unassigned';
  ctx.fillStyle = palette.ink;
  ctx.font = '500 20px "JetBrains Mono", monospace';
  let defLines = wrapCanvasText(ctx, defenseText, defMaxW);
  if (defLines.length > 2) {
    ctx.font = '500 17px "JetBrains Mono", monospace';
    defLines = wrapCanvasText(ctx, defenseText, defMaxW).slice(0, 2);
    const line0 = defLines[0];
    const line1 = defLines[1];
    if (line0) ctx.fillText(line0, col2X, top + 72);
    if (line1) ctx.fillText(line1, col2X, top + 98);
  } else if (defLines.length === 2) {
    const line0 = defLines[0];
    const line1 = defLines[1];
    if (line0) ctx.fillText(line0, col2X, top + 72);
    if (line1) ctx.fillText(line1, col2X, top + 100);
  } else {
    ctx.fillText(defLines[0] ?? 'N/A', col2X, top + 80);
  }

  // Stat 3: Loops Caught
  const col3X = x + col1W + col2W + colPad;
  ctx.fillStyle = palette.muted;
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('LOOPS', col3X, top + 38);
  ctx.fillStyle = palette.ink;
  const loopText =
    typeof options.totalLoopsCaught === 'number'
      ? `${options.totalLoopsCaught} TOTAL`
      : `+${entry.analysis.loops_caught_delta}`;
  ctx.font = '600 24px "JetBrains Mono", monospace';
  const fittedLoopFont = ctx.measureText(loopText).width > col3W - colPad * 2 ? 19 : 24;
  ctx.font = `600 ${fittedLoopFont}px "JetBrains Mono", monospace`;
  ctx.fillText(loopText, col3X, top + 80);
}

export async function renderShareableCardCanvas(
  entry: StoredEntry,
  options: RenderCardOptions
): Promise<HTMLCanvasElement | null> {
  const card = entry.analysis.shareable_card;
  if (!card || entry.analysis.crisis_flag) return null;
  if (!card.headline && !card.pull_quote && !entry.analysis.primary_archetype) return null;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Continue with fallback fonts if font loading fails
    }
  }

  const isStory = options.aspect === 'story';
  const isSquare = options.aspect === 'square';
  const width = 1080;
  const height = isStory ? 1920 : isSquare ? 1080 : 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const bg = '#07080B';
  const surface = '#0F1117';
  const stripBg = '#0A0C11';
  const border = '#1E232E';
  const tickColor = '#3A4150';
  const ink = '#ECEAE4';
  const muted = '#8C93A0';
  const accent = '#D9383A';
  const gold = '#E5A93C';

  const archetypeAsset = getArchetypeAsset(entry.analysis.primary_archetype);
  const footerUrl = (options.footerUrl || SUBTEXT_SHARE_URL).trim();
  const arcQuestion = options.overarchingQuestion?.trim() || '';
  const headlineText = card.headline || entry.analysis.entry_title;
  const quoteText = card.pull_quote ? `“${card.pull_quote}”` : '';

  // 9:16 Story — Composite onto custom Canva Case File Backplate WebP when available
  if (isStory) {
    const backplateImg = await loadCanvasImage(archetypeAsset.dossierBgSrc);
    if (backplateImg) {
      ctx.drawImage(backplateImg, 0, 0, width, height);

      // Measured Canva dotted box: x=110..970, y=700..1564 -> safe inner rect:
      const innerX = 156;
      const maxTextW = 768;
      const boxTop = 746;
      const boxBottom = 1518;

      // Top metadata row inside dotted box
      const metaY = boxTop + 18;
      ctx.fillStyle = muted;
      ctx.font = '500 18px "JetBrains Mono", monospace';
      const entryTag =
        typeof options.entryNumber === 'number'
          ? `CASE #${String(options.entryNumber).padStart(2, '0')} · ${formatShortDate(entry.createdAt).toUpperCase()}`
          : `SUBTEXT DOSSIER · ${formatShortDate(entry.createdAt).toUpperCase()}`;
      ctx.fillText(entryTag, innerX, metaY);

      const modeTag = `${entry.analysis.voice_mode_applied.toUpperCase()} LENS`;
      ctx.fillText(modeTag, innerX + maxTextW - ctx.measureText(modeTag).width, metaY);

      const hairlineY = metaY + 22;
      ctx.strokeStyle = '#262A34';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(innerX, hairlineY);
      ctx.lineTo(innerX + maxTextW, hairlineY);
      ctx.stroke();

      let cursorY = hairlineY + 34;
      if (card.stat_line) {
        ctx.fillStyle = gold;
        ctx.font = '600 17px "JetBrains Mono", monospace';
        const statLines = wrapCanvasText(ctx, card.stat_line.toUpperCase(), maxTextW).slice(0, 2);
        for (const line of statLines) {
          ctx.fillText(line, innerX, cursorY);
          cursorY += 26;
        }
        cursorY += 6;
      }

      // Accent rule beneath eyebrow
      ctx.fillStyle = accent;
      ctx.fillRect(innerX, cursorY, 76, 4);
      ctx.fillStyle = '#262A34';
      ctx.fillRect(innerX + 76, cursorY + 1, maxTextW - 76, 2);

      // Optional overarching question band above telemetry strip
      const stripH = 124;
      const stripTop = boxBottom - stripH;
      let arcQHeight = 0;
      let arcQLines: string[] = [];
      if (arcQuestion) {
        ctx.font = 'italic 20px "Instrument Serif", Georgia, serif';
        arcQLines = wrapCanvasText(ctx, `ARC Q: ${arcQuestion}`, maxTextW - 24).slice(0, 2);
        arcQHeight = arcQLines.length * 28 + 30;
      }

      const contentTop = cursorY + 38;
      const contentBottom = stripTop - arcQHeight - 24;
      const availableH = Math.max(150, contentBottom - contentTop);

      const storyHeadlineSizes = [54, 48, 42, 36];
      let chosenHSize = storyHeadlineSizes[storyHeadlineSizes.length - 1] ?? 36;
      let chosenHLines: string[] = [];
      let chosenQSize = 24;
      let chosenQLines: string[] = [];
      let chosenGap = 28;

      for (const hSize of storyHeadlineSizes) {
        const hLineH = Math.round(hSize * 1.14);
        ctx.font = `400 ${hSize}px "Instrument Serif", Georgia, serif`;
        const hLines = wrapCanvasText(ctx, headlineText, maxTextW).slice(0, 4);
        const hHeight = hLines.length * hLineH;

        const qSize = Math.max(20, Math.min(25, Math.round(hSize * 0.45)));
        const qLineH = Math.round(qSize * 1.44);
        ctx.font = `400 ${qSize}px "Inter", sans-serif`;
        const qLines = quoteText ? wrapCanvasText(ctx, quoteText, maxTextW - 32).slice(0, 4) : [];
        const qHeight = qLines.length * qLineH;
        const gap = qLines.length > 0 ? 28 : 0;

        chosenHSize = hSize;
        chosenHLines = hLines;
        chosenQSize = qSize;
        chosenQLines = qLines;
        chosenGap = gap;
        if (hHeight + gap + qHeight <= availableH) {
          break;
        }
      }

      const hLineH = Math.round(chosenHSize * 1.14);
      const qLineH = Math.round(chosenQSize * 1.44);
      const totalBlockH =
        chosenHLines.length * hLineH +
        (chosenQLines.length > 0 ? chosenGap + chosenQLines.length * qLineH : 0);
      const extraSpace = Math.max(0, availableH - totalBlockH);
      let textY = contentTop + Math.min(extraSpace * 0.3, 40) + chosenHSize * 0.8;

      ctx.fillStyle = ink;
      ctx.font = `400 ${chosenHSize}px "Instrument Serif", Georgia, serif`;
      for (const line of chosenHLines) {
        ctx.fillText(line, innerX, textY);
        textY += hLineH;
      }

      if (chosenQLines.length > 0) {
        const qStartY = textY - hLineH + chosenGap + chosenQSize;
        const ruleTop = qStartY - chosenQSize + 4;
        const maxSafeLines = Math.max(1, Math.floor((contentBottom - ruleTop) / qLineH));
        const visibleQLines = chosenQLines.slice(0, maxSafeLines);
        const clampedRuleH = visibleQLines.length * qLineH - (qLineH - chosenQSize) + 4;

        ctx.fillStyle = accent;
        ctx.fillRect(innerX, ruleTop, 4, Math.max(chosenQSize, clampedRuleH));

        ctx.fillStyle = muted;
        ctx.font = `400 ${chosenQSize}px "Inter", sans-serif`;
        let qY = qStartY;
        for (const line of visibleQLines) {
          ctx.fillText(line, innerX + 28, qY);
          qY += qLineH;
        }
      }

      if (arcQLines.length > 0) {
        const aqTop = stripTop - arcQHeight + 8;
        ctx.fillStyle = gold;
        ctx.fillRect(innerX, aqTop, 3, arcQLines.length * 28);
        ctx.fillStyle = ink;
        ctx.font = 'italic 20px "Instrument Serif", Georgia, serif';
        arcQLines.forEach((line, i) => {
          ctx.fillText(line, innerX + 18, aqTop + 20 + i * 28);
        });
      }

      drawTelemetryStrip(ctx, entry, options, innerX, stripTop, maxTextW, stripH, {
        stripBg: 'rgba(10, 12, 17, 0.92)',
        border: '#262A34',
        ink,
        muted,
        accent,
      });

      // Stamped footer URL below Canva dotted box
      const storyFooterText = `${footerUrl.toUpperCase()}  ·  FIND YOUR ARCHETYPE`;
      ctx.font = '600 18px "JetBrains Mono", monospace';
      const sfW = ctx.measureText(storyFooterText).width;
      const pillPadX = 22;
      const pillW = sfW + pillPadX * 2;
      const pillX = (width - pillW) / 2;
      const pillY = 1810;
      ctx.fillStyle = 'rgba(7, 8, 11, 0.85)';
      ctx.fillRect(pillX, pillY, pillW, 44);
      ctx.strokeStyle = 'rgba(217, 56, 58, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pillX, pillY, pillW, 44);
      ctx.fillStyle = ink;
      ctx.fillText(storyFooterText, pillX + pillPadX, pillY + 29);

      return canvas;
    }
  }

  // Procedural plate frame (4:5 Portrait, 1:1 Square, and fallback for 9:16 Story)
  const emblemImg = await loadCanvasImage(archetypeAsset.imageSrc);

  // Pitch-obsidian outer canvas
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle top ambient warmth gradient
  const glow = ctx.createRadialGradient(width * 0.5, 0, 20, width * 0.5, 0, width * 0.9);
  glow.addColorStop(0, 'rgba(217, 56, 58, 0.08)');
  glow.addColorStop(1, 'rgba(7, 8, 11, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Inner archival plate frame
  const pad = isSquare ? 52 : 60;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;
  ctx.fillStyle = surface;
  ctx.fillRect(pad, pad, cardW, cardH);
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, cardW, cardH);

  // Inner inset highlight rule + corner registration ticks
  drawRegistrationTicks(ctx, pad + 18, pad + 18, cardW - 36, cardH - 36, 18, tickColor);

  const innerX = pad + 72;
  const maxTextW = width - innerX * 2;

  // Top metadata header
  const topY = pad + (isSquare ? 82 : 94);
  ctx.fillStyle = muted;
  ctx.font = '500 20px "JetBrains Mono", monospace';
  const entryTag =
    typeof options.entryNumber === 'number'
      ? `CASE #${String(options.entryNumber).padStart(2, '0')} · ${formatShortDate(entry.createdAt).toUpperCase()}`
      : `SUBTEXT DOSSIER · ${formatShortDate(entry.createdAt).toUpperCase()}`;
  ctx.fillText(entryTag, innerX, topY);

  const modeTag = `${entry.analysis.voice_mode_applied.toUpperCase()} LENS`;
  const modeWidth = ctx.measureText(modeTag).width;
  ctx.fillText(modeTag, width - innerX - modeWidth, topY);

  // Top hairline
  const hairlineY = topY + 28;
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, hairlineY);
  ctx.lineTo(width - innerX, hairlineY);
  ctx.stroke();

  // Framed top-right Canva archetype emblem medallion (or procedural monogram fallback)
  const emblemSize = isSquare ? 140 : 164;
  const emblemX = width - innerX - emblemSize;
  const emblemY = hairlineY + 28;
  const headerMaxW = maxTextW - emblemSize - 28;

  if (emblemImg) {
    ctx.fillStyle = '#0A0B0D';
    ctx.fillRect(emblemX, emblemY, emblemSize, emblemSize);
    ctx.drawImage(emblemImg, emblemX, emblemY, emblemSize, emblemSize);
    ctx.strokeStyle = '#2B3242';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(emblemX, emblemY, emblemSize, emblemSize);
  } else {
    drawMonogramMedallion(
      ctx,
      emblemX,
      emblemY,
      emblemSize,
      archetypeAsset.archetype,
      archetypeAsset.accentHex
    );
  }

  // Archetype display header (constrained so it never overlaps the emblem)
  ctx.fillStyle = accent;
  ctx.font = '600 36px "JetBrains Mono", monospace';
  const archetypeLabel = entry.analysis.primary_archetype || 'NARRATIVE READING';
  const archLines = wrapCanvasText(ctx, archetypeLabel, headerMaxW).slice(0, 2);
  let cursorY = hairlineY + (isSquare ? 68 : 82);
  for (const line of archLines) {
    ctx.fillText(line, innerX, cursorY);
    cursorY += 46;
  }

  // Optional stat_line directly beneath archetype
  if (card.stat_line) {
    ctx.fillStyle = muted;
    ctx.font = '500 18px "JetBrains Mono", monospace';
    const statLines = wrapCanvasText(ctx, card.stat_line.toUpperCase(), headerMaxW).slice(0, 3);
    for (const line of statLines) {
      ctx.fillText(line, innerX, cursorY);
      cursorY += 28;
    }
  }

  // Ensure divider bar clears the emblem bottom cleanly
  cursorY = Math.max(cursorY, emblemY + emblemSize + 10);

  // Vermilion accent bar
  cursorY += isSquare ? 14 : 20;
  ctx.fillStyle = accent;
  ctx.fillRect(innerX, cursorY, 92, 4);
  ctx.fillStyle = border;
  ctx.fillRect(innerX + 92, cursorY + 1, maxTextW - 92, 2);

  // Bottom strip geometry
  const footerY = height - pad - 48;
  const stripH = isSquare ? 132 : 144;
  const stripTop = footerY - 38 - stripH;

  let arcQHeight = 0;
  let arcQLines: string[] = [];
  if (arcQuestion) {
    ctx.font = `italic ${isSquare ? 20 : 22}px "Instrument Serif", Georgia, serif`;
    arcQLines = wrapCanvasText(ctx, `ARC Q: ${arcQuestion}`, maxTextW - 28).slice(0, 2);
    arcQHeight = arcQLines.length * (isSquare ? 26 : 30) + 28;
  }

  const contentTop = cursorY + (isSquare ? 42 : 56);
  const contentBottom = stripTop - arcQHeight - 28;
  const availableH = Math.max(150, contentBottom - contentTop);

  // Dynamic sizing so headline + pull_quote never overlap arc question or bottom strip
  const headlineSizes = isSquare ? [54, 48, 42, 36] : isStory ? [74, 66, 58, 50] : [70, 62, 54, 46];
  let chosenHeadlineSize = headlineSizes[headlineSizes.length - 1] ?? 46;
  let chosenHeadlineLines: string[] = [];
  let chosenQuoteSize = isSquare ? 24 : 28;
  let chosenQuoteLines: string[] = [];
  let chosenGap = isSquare ? 26 : 36;

  for (const hSize of headlineSizes) {
    const hLineHeight = Math.round(hSize * 1.12);
    ctx.font = `400 ${hSize}px "Instrument Serif", Georgia, serif`;
    const hLines = wrapCanvasText(ctx, headlineText, maxTextW).slice(0, 4);
    const hHeight = hLines.length * hLineHeight;

    const qSize = Math.max(20, Math.min(isSquare ? 25 : 28, Math.round(hSize * 0.44)));
    const qLineHeight = Math.round(qSize * 1.46);
    ctx.font = `400 ${qSize}px "Inter", sans-serif`;
    const qLines = quoteText ? wrapCanvasText(ctx, quoteText, maxTextW - 34).slice(0, 4) : [];
    const qHeight = qLines.length * qLineHeight;
    const gap = qLines.length > 0 ? (isSquare ? 26 : 36) : 0;

    chosenHeadlineSize = hSize;
    chosenHeadlineLines = hLines;
    chosenQuoteSize = qSize;
    chosenQuoteLines = qLines;
    chosenGap = gap;

    if (hHeight + gap + qHeight <= availableH) {
      break;
    }
  }

  // Draw headline vertically balanced within available area
  const hLineHeight = Math.round(chosenHeadlineSize * 1.12);
  const qLineHeight = Math.round(chosenQuoteSize * 1.46);
  const totalBlockH =
    chosenHeadlineLines.length * hLineHeight +
    (chosenQuoteLines.length > 0 ? chosenGap + chosenQuoteLines.length * qLineHeight : 0);
  const extraSpace = Math.max(0, availableH - totalBlockH);
  let textY = contentTop + Math.min(extraSpace * 0.3, 48) + chosenHeadlineSize * 0.78;

  ctx.fillStyle = ink;
  ctx.font = `400 ${chosenHeadlineSize}px "Instrument Serif", Georgia, serif`;
  for (const line of chosenHeadlineLines) {
    ctx.fillText(line, innerX, textY);
    textY += hLineHeight;
  }

  // Draw pull quote with left crimson rule
  if (chosenQuoteLines.length > 0) {
    const qStartY = textY - hLineHeight + chosenGap + chosenQuoteSize;
    const ruleTop = qStartY - chosenQuoteSize + 4;
    const ruleH = chosenQuoteLines.length * qLineHeight - (qLineHeight - chosenQuoteSize) + 2;

    const maxSafeLines = Math.max(
      1,
      Math.floor((contentBottom - ruleTop) / qLineHeight)
    );
    const visibleQuoteLines = chosenQuoteLines.slice(0, maxSafeLines);
    const clampedRuleH = Math.min(
      ruleH,
      visibleQuoteLines.length * qLineHeight - (qLineHeight - chosenQuoteSize) + 6
    );

    ctx.fillStyle = accent;
    ctx.fillRect(innerX, ruleTop, 4, Math.max(chosenQuoteSize, clampedRuleH));

    ctx.fillStyle = muted;
    ctx.font = `400 ${chosenQuoteSize}px "Inter", sans-serif`;
    let qY = qStartY;
    for (const line of visibleQuoteLines) {
      ctx.fillText(line, innerX + 30, qY);
      qY += qLineHeight;
    }
  }

  if (arcQLines.length > 0) {
    const lineStep = isSquare ? 26 : 30;
    const aqTop = stripTop - arcQHeight + 4;
    ctx.fillStyle = gold;
    ctx.fillRect(innerX, aqTop, 3, arcQLines.length * lineStep);
    ctx.fillStyle = ink;
    ctx.font = `italic ${isSquare ? 20 : 22}px "Instrument Serif", Georgia, serif`;
    arcQLines.forEach((line, i) => {
      ctx.fillText(line, innerX + 20, aqTop + (isSquare ? 19 : 21) + i * lineStep);
    });
  }

  drawTelemetryStrip(ctx, entry, options, innerX, stripTop, maxTextW, stripH, {
    stripBg,
    border,
    ink,
    muted,
    accent,
  });

  // Footer caption with share URL
  ctx.fillStyle = ink;
  ctx.font = '600 22px "Inter", sans-serif';
  ctx.fillText('Subtext', innerX, footerY);
  const brandW = ctx.measureText('Subtext').width;
  ctx.fillStyle = accent;
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(`  ·  ${footerUrl}`, innerX + brandW, footerY);

  ctx.fillStyle = muted;
  ctx.font = '500 15px "JetBrains Mono", monospace';
  const disclaimer = 'HYPOTHESIS ONLY · NOT DIAGNOSIS';
  const discW = ctx.measureText(disclaimer).width;
  ctx.fillText(disclaimer, width - innerX - discW, footerY);

  return canvas;
}

export async function renderShareableCardDataUrl(
  entry: StoredEntry,
  options: RenderCardOptions
): Promise<string | null> {
  const canvas = await renderShareableCardCanvas(entry, options);
  if (!canvas) return null;
  return canvas.toDataURL('image/png');
}

export async function downloadShareableCardPng(
  entry: StoredEntry,
  options: RenderCardOptions
): Promise<boolean> {
  const dataUrl = await renderShareableCardDataUrl(entry, options);
  if (!dataUrl) return false;

  const safeSlug = (entry.analysis.entry_title || 'archetype-card')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

  const dims =
    options.aspect === 'story'
      ? '1080x1920'
      : options.aspect === 'square'
        ? '1080x1080'
        : '1080x1350';
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `subtext-${safeSlug || 'card'}-${dims}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}

export async function copyShareableCardPng(
  entry: StoredEntry,
  options: RenderCardOptions
): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== 'function' ||
    typeof ClipboardItem === 'undefined'
  ) {
    return false;
  }

  const canvas = await renderShareableCardCanvas(entry, options);
  if (!canvas) return false;

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) return false;

  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}
