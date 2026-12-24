import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, Loader2, X } from 'lucide-react';
import type { CardAspect, StoredEntry } from '../types/analysis.ts';
import {
  copyArchetypeCardPng,
  downloadArchetypeCard,
  renderArchetypeCardBlob,
  type RenderCardOptions as ViralRenderCardOptions,
} from '../utils/archetypeCard.ts';
import {
  SUBTEXT_SHARE_URL,
  copyShareableCardPng,
  downloadShareableCardPng,
  formatChargeOutOfTen,
  renderShareableCardDataUrl,
} from '../utils/export.ts';

type CardStyle = 'editorial' | 'viral';

interface ShareCardModalProps {
  entry: StoredEntry;
  entryNumber?: number;
  totalLoopsCaught: number;
  overarchingQuestion?: string;
  onClose: () => void;
}

export default function ShareCardModal({
  entry,
  entryNumber,
  totalLoopsCaught,
  overarchingQuestion,
  onClose,
}: ShareCardModalProps) {
  const [cardStyle, setCardStyle] = useState<CardStyle>('editorial');
  const [aspect, setAspect] = useState<CardAspect>('portrait');
  const [includeArcQuestion, setIncludeArcQuestion] = useState(Boolean(overarchingQuestion));
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(true);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'unsupported'>('idle');
  const [isDownloading, setIsDownloading] = useState(false);

  const effectiveQuestion = includeArcQuestion ? overarchingQuestion : undefined;

  const viralOptions = useMemo<ViralRenderCardOptions>(() => {
    const rawCard = entry.analysis.shareable_card;
    const headline =
      rawCard?.headline?.trim() ||
      entry.analysis.primary_archetype ||
      entry.analysis.entry_title;
    const statLine =
      rawCard?.stat_line?.trim() ||
      [
        `CHARGE ${formatChargeOutOfTen(entry.analysis.emotional_charge)}`,
        entry.analysis.loops_caught_delta === 1 ? 'LOOP CAUGHT' : '',
        entry.analysis.defense_mechanism || '',
      ]
        .filter(Boolean)
        .join(' · ');
    const pullQuote =
      rawCard?.pull_quote?.trim() ||
      entry.analysis.entry_title;

    return {
      entryNumber: entryNumber ?? 1,
      card: {
        headline,
        stat_line: statLine,
        pull_quote: pullQuote,
      },
      domain: SUBTEXT_SHARE_URL,
      format: aspect === 'story' ? 'story' : 'feed',
      crisisFlag: entry.analysis.crisis_flag,
    };
  }, [entry, entryNumber, aspect]);

  useEffect(() => {
    setIncludeArcQuestion(Boolean(overarchingQuestion));
  }, [overarchingQuestion]);

  useEffect(() => {
    if (cardStyle === 'viral' && aspect === 'square') {
      setAspect('portrait');
    }
  }, [cardStyle, aspect]);

  useEffect(() => {
    let active = true;
    let objectUrlToRevoke: string | null = null;
    setIsRendering(true);

    const renderPromise =
      cardStyle === 'viral'
        ? renderArchetypeCardBlob(viralOptions).then((blob) => {
            const url = URL.createObjectURL(blob);
            objectUrlToRevoke = url;
            return url;
          })
        : renderShareableCardDataUrl(entry, {
            aspect,
            entryNumber,
            totalLoopsCaught,
            overarchingQuestion: effectiveQuestion,
            footerUrl: SUBTEXT_SHARE_URL,
          });

    renderPromise
      .then((url) => {
        if (active) {
          setPreviewUrl(url);
          setIsRendering(false);
        } else if (objectUrlToRevoke) {
          URL.revokeObjectURL(objectUrlToRevoke);
          objectUrlToRevoke = null;
        }
      })
      .catch(() => {
        if (active) {
          setPreviewUrl(null);
          setIsRendering(false);
        }
        if (objectUrlToRevoke) {
          URL.revokeObjectURL(objectUrlToRevoke);
          objectUrlToRevoke = null;
        }
      });

    return () => {
      active = false;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
        objectUrlToRevoke = null;
      }
    };
  }, [cardStyle, viralOptions, entry, aspect, entryNumber, totalLoopsCaught, effectiveQuestion]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handleDownload() {
    setIsDownloading(true);
    try {
      if (cardStyle === 'viral') {
        await downloadArchetypeCard(viralOptions);
      } else {
        await downloadShareableCardPng(entry, {
          aspect,
          entryNumber,
          totalLoopsCaught,
          overarchingQuestion: effectiveQuestion,
          footerUrl: SUBTEXT_SHARE_URL,
        });
      }
    } finally {
      setIsDownloading(false);
    }
  }

  async function handleCopyImage() {
    const ok =
      cardStyle === 'viral'
        ? await copyArchetypeCardPng(viralOptions)
        : await copyShareableCardPng(entry, {
            aspect,
            entryNumber,
            totalLoopsCaught,
            overarchingQuestion: effectiveQuestion,
            footerUrl: SUBTEXT_SHARE_URL,
          });
    setCopyState(ok ? 'copied' : 'unsupported');
    window.setTimeout(() => setCopyState('idle'), 2200);
  }

  if (typeof document === 'undefined') return null;

  const aspectOptions =
    cardStyle === 'viral'
      ? ([
          { value: 'story', label: '9:16 Story', dims: '1080×1920' },
          { value: 'portrait', label: '4:5 Feed', dims: '1080×1350' },
        ] as const)
      : ([
          { value: 'story', label: '9:16 Story', dims: '1080×1920' },
          { value: 'portrait', label: '4:5 Portrait', dims: '1080×1350' },
          { value: 'square', label: '1:1 Square', dims: '1080×1080' },
        ] as const);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-card-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040507]/85 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[92dvh] overflow-y-auto subtext-scroll rounded-2xl dossier-card p-5 sm:p-6 space-y-4 dossier-enter">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="font-mono text-[10px] tracking-widest text-[#8C93A0]">
              SHAREABLE DOSSIER · FOOTER: {SUBTEXT_SHARE_URL.toUpperCase()}
            </p>
            <h2
              id="share-card-modal-title"
              className="font-serif text-2xl sm:text-[28px] leading-tight text-[#ECEAE4]"
            >
              Archetype Card Preview
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close card preview"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-lg text-[#8C93A0] hover:text-[#ECEAE4] hover:bg-[#151923] transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Card Style Switch */}
        <div
          role="radiogroup"
          aria-label="Card renderer style"
          className="grid grid-cols-2 p-1 gap-1 rounded-xl bg-[#07080B] border border-[#1E232E]"
        >
          {(
            [
              { value: 'editorial', label: 'Editorial Plate', sub: 'Canva WebP + Telemetry' },
              { value: 'viral', label: 'Viral Dossier', sub: 'Matte Grain + Hook Footer' },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={cardStyle === option.value}
              onClick={() => setCardStyle(option.value)}
              className={`min-h-[44px] px-2.5 py-1.5 rounded-lg font-mono flex flex-col items-center justify-center gap-0.5 leading-tight transition-colors ${
                cardStyle === option.value
                  ? 'bg-[#171B26] text-[#ECEAE4] border border-[#D9383A]/50'
                  : 'text-[#8C93A0] hover:text-[#ECEAE4] border border-transparent'
              }`}
            >
              <span className="text-[11px] font-medium">{option.label}</span>
              <span className="text-[9px] text-[#8C93A0]">{option.sub}</span>
            </button>
          ))}
        </div>

        {/* Aspect ratio segmented switch */}
        <div
          role="radiogroup"
          aria-label="Export card format"
          className={`grid p-1 gap-1 rounded-xl bg-[#07080B] border border-[#1E232E] ${
            cardStyle === 'viral' ? 'grid-cols-2' : 'grid-cols-3'
          }`}
        >
          {aspectOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={aspect === option.value}
              onClick={() => setAspect(option.value)}
              className={`min-h-[46px] px-2 py-1.5 rounded-lg font-mono flex flex-col items-center justify-center gap-0.5 leading-tight transition-colors whitespace-nowrap ${
                aspect === option.value
                  ? 'bg-[#151923] text-[#ECEAE4] border border-[#2B3242]'
                  : 'text-[#8C93A0] hover:text-[#ECEAE4] border border-transparent'
              }`}
            >
              <span className="text-[11px] font-medium">{option.label}</span>
              <span className="text-[9px] text-[#8C93A0] tabular-nums">{option.dims}</span>
            </button>
          ))}
        </div>

        {cardStyle === 'editorial' && overarchingQuestion && (
          <label className="min-h-[44px] px-3 rounded-lg border border-[#1E232E] bg-[#07080B] flex items-center justify-between gap-3 cursor-pointer text-xs text-[#ECEAE4]">
            <span>Include Arc Question</span>
            <input
              type="checkbox"
              checked={includeArcQuestion}
              onChange={(e) => setIncludeArcQuestion(e.target.checked)}
              className="w-4 h-4 accent-[#D9383A]"
            />
          </label>
        )}

        {/* Rendered canvas preview */}
        <div className="rounded-xl bg-[#07080B] border border-[#1E232E] p-3 flex items-center justify-center min-h-[260px]">
          {isRendering ? (
            <div className="flex flex-col items-center gap-2.5 text-[#8C93A0] py-14">
              <Loader2 className="w-5 h-5 animate-spin text-[#D9383A]" aria-hidden="true" />
              <span className="font-mono text-[11px]">RENDERING PLATE...</span>
            </div>
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt={`${entry.analysis.primary_archetype} shareable card preview`}
              className={`w-full rounded-lg border border-[#1E232E] object-contain ${
                aspect === 'square' ? 'max-h-[380px]' : 'max-h-[440px]'
              }`}
            />
          ) : (
            <p className="text-xs text-[#8C93A0] py-12">
              Unable to render preview for this entry.
            </p>
          )}
        </div>

        <p className="font-mono text-[10px] text-[#8C93A0]">
          {cardStyle === 'viral' ? (
            <>
              Watermark footer:{' '}
              <span className="text-[#ECEAE4]">
                RUN YOUR 60-SECOND BLIND-SPOT READ → {SUBTEXT_SHARE_URL.toUpperCase()}
              </span>
            </>
          ) : (
            <>
              Footer URL stamped on card:{' '}
              <span className="text-[#ECEAE4]">{SUBTEXT_SHARE_URL}</span>
            </>
          )}
        </p>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!previewUrl || isDownloading}
              onClick={() => void handleDownload()}
              className="min-h-[44px] px-4 rounded-lg bg-[#D9383A] hover:bg-[#E24446] text-[#ECEAE4] text-xs font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{isDownloading ? 'Saving...' : 'Download PNG'}</span>
            </button>

            <button
              type="button"
              disabled={!previewUrl}
              onClick={() => void handleCopyImage()}
              className="min-h-[44px] px-4 rounded-lg border border-[#1E232E] bg-[#0B0D12] hover:bg-[#151923] text-xs font-medium text-[#ECEAE4] inline-flex items-center gap-2 transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              {copyState === 'copied' ? (
                <Check className="w-3.5 h-3.5 text-[#D9383A]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {copyState === 'copied'
                  ? 'Image copied'
                  : copyState === 'unsupported'
                    ? 'Copy unavailable'
                    : 'Copy Image'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-3 text-xs font-medium text-[#8C93A0] hover:text-[#ECEAE4] transition-colors whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
