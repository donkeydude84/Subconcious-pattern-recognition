import { ARCHETYPE_ASSETS } from '../components/ArchetypeEmblem.tsx';
import type { PrimaryArchetype, StoredEntry } from '../types/analysis.ts';

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeMarkdown(input: string): string {
  return input.replace(/([\\`*_{}[\]()#+\-.!|>])/g, '\\$1');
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

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function entryToMarkdown(entry: StoredEntry): string {
  const { analysis } = entry;
  const lines: string[] = [];

  lines.push(`# ${escapeMarkdown(analysis.entry_title)}`);
  lines.push('');
  lines.push(
    `Date: ${escapeMarkdown(formatEntryDate(entry.createdAt))} · Mode: ${escapeMarkdown(
      analysis.voice_mode_applied
    )} · Modality: ${escapeMarkdown(entry.inputKind)} · Charge: ${escapeMarkdown(
      formatChargeOutOfTen(analysis.emotional_charge)
    )}`
  );
  lines.push('');

  if (analysis.crisis_flag) {
    lines.push('## Immediate Support Guidance');
    lines.push('');
    lines.push(escapeMarkdown(analysis.surface_summary));
    return lines.join('\n');
  }

  lines.push('## Literary Lenses (Hypotheses)');
  lines.push('');
  lines.push(`- Primary archetype: ${escapeMarkdown(analysis.primary_archetype || 'None')}`);
  lines.push(`- Defense mechanism: ${escapeMarkdown(analysis.defense_mechanism || 'None noted')}`);
  lines.push(`- Loops caught delta: ${analysis.loops_caught_delta}`);
  lines.push('');

  if (analysis.surface_summary) {
    lines.push('## Surface Summary');
    lines.push('');
    lines.push(escapeMarkdown(analysis.surface_summary));
    lines.push('');
  }

  if (analysis.hidden_subtext) {
    lines.push('## Hidden Subtext');
    lines.push('');
    lines.push(escapeMarkdown(analysis.hidden_subtext));
    lines.push('');
  }

  if (analysis.vocal_or_text_subtext.length > 0) {
    lines.push(entry.inputKind === 'audio' ? '## Vocal Subtext Flags' : '## Text Subtext Flags');
    lines.push('');
    for (const cue of analysis.vocal_or_text_subtext) {
      lines.push(`- ${escapeMarkdown(cue)}`);
    }
    lines.push('');
  }

  if (analysis.recurring_motifs.length > 0) {
    lines.push('## Recurring Motifs');
    lines.push('');
    lines.push(analysis.recurring_motifs.map(escapeMarkdown).join(' · '));
    lines.push('');
  }

  if (analysis.pattern_link) {
    lines.push('## Pattern Link');
    lines.push('');
    lines.push(escapeMarkdown(analysis.pattern_link));
    lines.push('');
  }

  if (analysis.uncomfortable_question) {
    lines.push('## Uncomfortable Question');
    lines.push('');
    lines.push(`> ${escapeMarkdown(analysis.uncomfortable_question)}`);
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function ledgerToMarkdown(entries: StoredEntry[]): string {
  const header = [
    '# Subtext Ledger Export',
    '',
    `Exported: ${escapeMarkdown(formatEntryDate(new Date().toISOString()))} · Entries: ${entries.length}`,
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
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function loadCanvasImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCanvasFallbackGlyph(
  ctx: CanvasRenderingContext2D,
  archetype: PrimaryArchetype,
  cx: number,
  cy: number,
  radius: number
) {
  const gold = '#D98A2B';
  const goldFaint = 'rgba(217, 138, 43, 0.35)';

  ctx.save();
  ctx.strokeStyle = goldFaint;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = gold;
  ctx.fillStyle = gold;
  ctx.lineWidth = 4;

  if (archetype === 'THE SHADOW') {
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.72, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius * 0.9);
    ctx.lineTo(cx, cy + radius * 0.9);
    ctx.stroke();
  } else if (archetype === 'THE MIRROR') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius * 0.78);
    ctx.lineTo(cx + radius * 0.58, cy);
    ctx.lineTo(cx, cy + radius * 0.78);
    ctx.lineTo(cx - radius * 0.58, cy);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius * 0.78);
    ctx.lineTo(cx, cy + radius * 0.78);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius * 0.72);
    ctx.lineTo(cx + radius * 0.68, cy + radius * 0.52);
    ctx.lineTo(cx - radius * 0.68, cy + radius * 0.52);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius * 0.92);
    ctx.lineTo(cx, cy + radius * 0.92);
    ctx.stroke();
  }

  ctx.restore();
}

export async function downloadShareableCardPng(
  entry: StoredEntry,
  entryNumber?: number,
  totalLoopsCaught?: number
): Promise<boolean> {
  const card = entry.analysis.shareable_card;
  if (!card || entry.analysis.crisis_flag) return false;
  if (!card.headline && !card.pull_quote && !entry.analysis.primary_archetype) return false;

  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const bg = '#07080A';
  const surface = '#111318';
  const border = '#1F242D';
  const ink = '#E6E8EC';
  const muted = '#7D8590';
  const accent = '#D9383A';

  // Pitch-black outer canvas
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Inner obsidian card frame
  const pad = 56;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;
  ctx.fillStyle = surface;
  ctx.fillRect(pad, pad, cardW, cardH);
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, cardW, cardH);

  const innerX = pad + 64;
  const maxTextW = width - innerX * 2;

  // Top metadata row
  ctx.fillStyle = muted;
  ctx.font = '500 21px "JetBrains Mono", monospace';
  const entryTag =
    typeof entryNumber === 'number'
      ? `ENTRY #${String(entryNumber).padStart(2, '0')}`
      : 'SUBTEXT DOSSIER';
  ctx.fillText(entryTag, innerX, pad + 82);

  const modeTag = entry.analysis.voice_mode_applied.toUpperCase();
  const modeWidth = ctx.measureText(modeTag).width;
  ctx.fillText(modeTag, width - innerX - modeWidth, pad + 82);

  // Top divider
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, pad + 108);
  ctx.lineTo(width - innerX, pad + 108);
  ctx.stroke();

  // Centered Archetype Emblem Hero Box (uses uploaded PNG when available)
  const emblemBoxSize = 310;
  const emblemX = (width - emblemBoxSize) / 2;
  const emblemY = pad + 142;

  ctx.fillStyle = '#050608';
  ctx.fillRect(emblemX, emblemY, emblemBoxSize, emblemBoxSize);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(emblemX, emblemY, emblemBoxSize, emblemBoxSize);

  const assetUrl = ARCHETYPE_ASSETS[entry.analysis.primary_archetype];
  const loadedImg = assetUrl ? await loadCanvasImage(assetUrl) : null;
  if (loadedImg) {
    ctx.drawImage(loadedImg, emblemX + 4, emblemY + 4, emblemBoxSize - 8, emblemBoxSize - 8);
  } else {
    drawCanvasFallbackGlyph(
      ctx,
      entry.analysis.primary_archetype,
      emblemX + emblemBoxSize / 2,
      emblemY + emblemBoxSize / 2,
      110
    );
  }

  // Archetype label centered below emblem
  let cursorY = emblemY + emblemBoxSize + 64;
  ctx.fillStyle = accent;
  ctx.font = '600 34px "JetBrains Mono", monospace';
  const archetypeLabel = entry.analysis.primary_archetype || 'NARRATIVE READING';
  const archW = ctx.measureText(archetypeLabel).width;
  ctx.fillText(archetypeLabel, (width - archW) / 2, cursorY);

  // Crimson divider
  cursorY += 32;
  ctx.fillStyle = accent;
  ctx.fillRect(innerX, cursorY, 104, 4);
  ctx.fillStyle = border;
  ctx.fillRect(innerX + 104, cursorY + 1, maxTextW - 104, 2);

  // Headline
  cursorY += 72;
  ctx.fillStyle = ink;
  ctx.font = '600 44px "Inter", sans-serif';
  const headlineLines = wrapCanvasText(
    ctx,
    card.headline || entry.analysis.entry_title,
    maxTextW
  );
  for (const line of headlineLines.slice(0, 3)) {
    ctx.fillText(line, innerX, cursorY);
    cursorY += 58;
  }

  // Pull quote with 4px crimson left bar
  if (card.pull_quote) {
    cursorY += 26;
    ctx.font = '400 28px "Inter", sans-serif';
    const quoteLines = wrapCanvasText(ctx, `“${card.pull_quote}”`, maxTextW - 34).slice(0, 4);
    const quoteBlockH = quoteLines.length * 42;

    ctx.fillStyle = accent;
    ctx.fillRect(innerX, cursorY - 26, 4, quoteBlockH + 4);

    ctx.fillStyle = muted;
    for (const line of quoteLines) {
      ctx.fillText(line, innerX + 28, cursorY);
      cursorY += 42;
    }
  }

  // Bottom monospace stat strip
  const stripTop = height - pad - 224;
  ctx.fillStyle = '#090B0E';
  ctx.fillRect(innerX, stripTop, maxTextW, 120);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(innerX, stripTop, maxTextW, 120);

  const statPadding = 26;
  const colW = (maxTextW - statPadding * 2) / 3;

  ctx.fillStyle = muted;
  ctx.font = '400 17px "JetBrains Mono", monospace';
  ctx.fillText('CHARGE', innerX + statPadding, stripTop + 40);
  ctx.fillStyle = accent;
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillText(
    formatChargeOutOfTen(entry.analysis.emotional_charge),
    innerX + statPadding,
    stripTop + 84
  );

  ctx.fillStyle = muted;
  ctx.font = '400 17px "JetBrains Mono", monospace';
  ctx.fillText('DEFENSE LENS', innerX + statPadding + colW, stripTop + 40);
  ctx.fillStyle = ink;
  ctx.font = '500 20px "JetBrains Mono", monospace';
  const defText = (entry.analysis.defense_mechanism || 'N/A').slice(0, 18);
  ctx.fillText(defText, innerX + statPadding + colW, stripTop + 82);

  ctx.fillStyle = muted;
  ctx.font = '400 17px "JetBrains Mono", monospace';
  ctx.fillText('LOOPS', innerX + statPadding + colW * 2, stripTop + 40);
  ctx.fillStyle = ink;
  ctx.font = '600 26px "JetBrains Mono", monospace';
  const loopDisplay =
    typeof totalLoopsCaught === 'number'
      ? `${totalLoopsCaught} TOTAL`
      : `+${entry.analysis.loops_caught_delta}`;
  ctx.fillText(loopDisplay, innerX + statPadding + colW * 2, stripTop + 84);

  // Footer
  const footerY = height - pad - 48;
  ctx.fillStyle = ink;
  ctx.font = '600 22px "Inter", sans-serif';
  ctx.fillText('Subtext', innerX, footerY);

  ctx.fillStyle = muted;
  ctx.font = '400 17px "JetBrains Mono", monospace';
  const disclaimer = 'HYPOTHESIS ONLY · NOT DIAGNOSIS';
  const discW = ctx.measureText(disclaimer).width;
  ctx.fillText(disclaimer, width - innerX - discW, footerY);

  const safeSlug = (entry.analysis.entry_title || 'archetype-card')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `subtext-${safeSlug || 'card'}-1080x1350.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
