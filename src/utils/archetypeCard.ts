export type CardFormat = 'feed' | 'story';

export interface ShareableCardPayload {
  headline: string;
  stat_line: string;
  pull_quote: string;
}

export interface RenderCardOptions {
  entryNumber: number;
  card: ShareableCardPayload;
  domain: string;
  format?: CardFormat; // 'feed' = 1080x1350, 'story' = 1080x1920
  crisisFlag?: boolean;
}

const DIMENSIONS: Record<CardFormat, { width: number; height: number }> = {
  feed: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
};

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function applySubtleFilmGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    const noise = (Math.random() - 0.5) * 8; // ultra-subtle matte grain
    data[i] = Math.max(0, Math.min(255, (data[i] ?? 0) + noise));
    data[i + 1] = Math.max(0, Math.min(255, (data[i + 1] ?? 0) + noise));
    data[i + 2] = Math.max(0, Math.min(255, (data[i + 2] ?? 0) + noise));
  }

  ctx.putImageData(imageData, 0, 0);
}

export async function renderArchetypeCardBlob(
  options: RenderCardOptions
): Promise<Blob> {
  if (options.crisisFlag) {
    throw new Error('Shareable card generation is disabled during crisis mode.');
  }

  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Continue with fallback fonts if font loading fails
    }
  }

  const format = options.format ?? 'feed';
  const { width, height } = DIMENSIONS[format];
  const isStory = format === 'story';

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const padX = 96;
  const maxWidth = width - padX * 2;

  // 1. Matte obsidian background (#07080A) + 1px dark-slate frame (#1F242D)
  ctx.fillStyle = '#07080A';
  ctx.fillRect(0, 0, width, height);
  applySubtleFilmGrain(ctx, width, height);

  ctx.strokeStyle = '#1F242D';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Vertical anchor shifts cleanly between 1080x1350 and 1080x1920
  let y = isStory ? 180 : 120;

  // 2. Top Header (Monospace, 24px, #7D8590)
  const entryLabel = String(options.entryNumber).padStart(2, '0');
  ctx.fillStyle = '#7D8590';
  ctx.font = '500 24px "JetBrains Mono", "IBM Plex Mono", monospace';
  if ('letterSpacing' in ctx) {
    ctx.letterSpacing = '4px';
  }
  ctx.fillText(`FORENSIC DOSSIER  //  ENTRY #${entryLabel}`, padX, y);
  if ('letterSpacing' in ctx) {
    ctx.letterSpacing = '0px';
  }

  // 3. Crimson Divider (#D9383A, 3px, 35% width, left-aligned)
  y += 44;
  ctx.fillStyle = '#D9383A';
  ctx.fillRect(padX, y, Math.round(width * 0.35), 3);

  // 4. Archetype Title (Heavy geometric sans, 78px, #E6E8EC)
  y += isStory ? 130 : 105;
  ctx.fillStyle = '#E6E8EC';
  ctx.font = '800 78px "Inter", system-ui, sans-serif';
  const headlineLines = wrapLines(
    ctx,
    options.card.headline.toUpperCase(),
    maxWidth
  );
  for (const line of headlineLines) {
    ctx.fillText(line, padX, y);
    y += 90;
  }

  // 5. Stat Strip (Monospace pill bar, #111318 fill, #E6E8EC text)
  y += 20;
  ctx.font = '500 24px "JetBrains Mono", "IBM Plex Mono", monospace';
  const statText = options.card.stat_line.toUpperCase();
  const pillPaddingX = 28;
  const pillHeight = 58;
  const pillWidth = Math.min(
    maxWidth,
    ctx.measureText(statText).width + pillPaddingX * 2
  );

  ctx.fillStyle = '#111318';
  drawRoundedRect(ctx, padX, y, pillWidth, pillHeight, 8);
  ctx.fill();
  ctx.strokeStyle = '#1F242D';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#E6E8EC';
  ctx.fillText(
    statText,
    padX + pillPaddingX,
    y + 37,
    maxWidth - pillPaddingX * 2
  );

  // 6. Viral Hook Quote (Medium sans, 42px, #D0D4DC)
  y += isStory ? 180 : 140;
  ctx.fillStyle = '#D0D4DC';
  ctx.font = '400 42px "Inter", system-ui, sans-serif';
  const quoteLines = wrapLines(ctx, `"${options.card.pull_quote}"`, maxWidth);
  for (const line of quoteLines) {
    ctx.fillText(line, padX, y);
    y += 62;
  }

  // 7. Bottom Watermark Footer (Monospace, 22px, #7D8590)
  const footerY = height - (isStory ? 110 : 88);
  ctx.fillStyle = '#7D8590';
  ctx.font = '500 22px "JetBrains Mono", "IBM Plex Mono", monospace';
  ctx.fillText(
    `RUN YOUR 60-SECOND BLIND-SPOT READ  →  ${options.domain.toUpperCase()}`,
    padX,
    footerY
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Failed to export Archetype Card PNG.'));
        else resolve(blob);
      },
      'image/png',
      1.0
    );
  });
}

export async function downloadArchetypeCard(
  options: RenderCardOptions
): Promise<void> {
  const blob = await renderArchetypeCardBlob(options);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `archetype-entry-${String(options.entryNumber).padStart(2, '0')}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export async function copyArchetypeCardPng(
  options: RenderCardOptions
): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === 'undefined'
  ) {
    return false;
  }

  try {
    const blob = await renderArchetypeCardBlob(options);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}
