import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  FileText,
  Loader2,
  Repeat,
} from 'lucide-react';
import ArchetypeEmblem, { ARCHETYPE_CATALOG } from './ArchetypeEmblem.tsx';
import type { StoredEntry } from '../types/analysis.ts';
import {
  copyArchetypeCardPng,
  downloadArchetypeCard,
  type CardFormat,
  type RenderCardOptions,
} from '../utils/archetypeCard.ts';
import {
  downloadTextFile,
  entryToMarkdown,
  formatChargeOutOfTen,
  formatDuration,
  formatEntryDate,
} from '../utils/export.ts';

interface AnalysisViewProps {
  entry: StoredEntry | null;
  entryNumber?: number;
  totalLoopsCaught: number;
  isAnalyzing: boolean;
  onStartNew?: () => void;
}

export default function AnalysisView({
  entry,
  entryNumber,
  totalLoopsCaught,
  isAnalyzing,
  onStartNew,
}: AnalysisViewProps) {
  const [showJson, setShowJson] = useState(false);
  const [copiedField, setCopiedField] = useState<'card' | 'png' | 'json' | null>(null);
  const [cardFormat, setCardFormat] = useState<CardFormat>('feed');
  const [cardAction, setCardAction] = useState<'download' | 'copy' | null>(null);
  const [cardStatusNote, setCardStatusNote] = useState<string | null>(null);

  async function handleCopy(text: string, field: 'card' | 'json') {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API may be blocked in restricted contexts
    }
  }

  function buildCardOptions(target: StoredEntry): RenderCardOptions {
    const { analysis } = target;
    const card = analysis.shareable_card;
    const charge = formatChargeOutOfTen(analysis.emotional_charge);
    const domain =
      typeof window !== 'undefined' && window.location.hostname
        ? window.location.hostname.replace(/^www\./, '')
        : 'subtext.app';

    return {
      entryNumber: entryNumber ?? 1,
      format: cardFormat,
      domain,
      crisisFlag: analysis.crisis_flag,
      card: {
        headline: card?.headline || analysis.primary_archetype || analysis.entry_title,
        stat_line:
          card?.stat_line ||
          `${analysis.primary_archetype || 'READING'} · CHARGE ${charge} · ${totalLoopsCaught} LOOPS`,
        pull_quote: card?.pull_quote || analysis.uncomfortable_question || analysis.hidden_subtext,
      },
    };
  }

  async function handleDownloadCard(target: StoredEntry) {
    if (cardAction) return;
    setCardAction('download');
    setCardStatusNote(null);
    try {
      await downloadArchetypeCard(buildCardOptions(target));
    } catch (err) {
      setCardStatusNote(err instanceof Error ? err.message : 'Unable to export card PNG.');
    } finally {
      setCardAction(null);
    }
  }

  async function handleCopyCardPng(target: StoredEntry) {
    if (cardAction) return;
    setCardAction('copy');
    setCardStatusNote(null);
    try {
      const copied = await copyArchetypeCardPng(buildCardOptions(target));
      if (copied) {
        setCopiedField('png');
        window.setTimeout(() => {
          setCopiedField((prev) => (prev === 'png' ? null : prev));
        }, 1800);
      } else {
        setCardStatusNote('PNG clipboard copy is unavailable in this browser—use Download PNG.');
      }
    } finally {
      setCardAction(null);
    }
  }

  if (isAnalyzing) {
    return (
      <div className="py-12 space-y-6" aria-live="polite">
        <div className="space-y-2">
          <p className="text-xs font-mono text-[#D9383A]">READING CURRENT ENTRY</p>
          <h2 className="text-2xl font-semibold tracking-tight text-[#E6E8EC]">
            Examining narrative cues...
          </h2>
          <p className="text-sm text-[#7D8590] max-w-md leading-relaxed">
            Checking surface detail, recurring motifs, and literary lenses without overstating what
            the input supports.
          </p>
        </div>
        <div className="rounded-xl bg-[#111318] border border-[#1F242D] p-5 space-y-3">
          <div className="h-4 w-2/3 rounded bg-[#1A1E26] animate-pulse" />
          <div className="h-4 w-full rounded bg-[#1A1E26] animate-pulse" />
          <div className="h-4 w-5/6 rounded bg-[#1A1E26] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!entry) {
    return (
      <div className="py-6 lg:py-8 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-mono text-[#7D8590]">FORENSIC DOSSIER · STANDBY</p>
          <h2 className="text-2xl font-semibold tracking-tight text-[#E6E8EC] [text-wrap:balance]">
            Observant hypotheses, kept local.
          </h2>
          <p className="text-sm text-[#7D8590] leading-relaxed max-w-prose">
            Record a bedside voice note or type a raw entry to map surface cues, vocal subtext,
            literary archetypes, and recurring loops across your last 20 ledger records.
          </p>
        </div>

        {/* Archetype Codex Showcase */}
        <section className="space-y-3 pt-2">
          <div className="flex items-center justify-between font-mono text-[11px] text-[#7D8590]">
            <span>ARCHETYPE LENSES</span>
            <span>8 LITERARY FRAMES</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {ARCHETYPE_CATALOG.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-[#111318] border border-[#1F242D] p-3 flex items-center gap-3.5"
              >
                <ArchetypeEmblem archetype={item.id} size="md" />
                <div className="min-w-0 space-y-0.5">
                  <p className="font-mono text-[11px] font-semibold tracking-wide text-[#E6E8EC] truncate">
                    {item.id}
                  </p>
                  <p className="text-xs text-[#7D8590] leading-snug line-clamp-2">
                    {item.lensHint}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  const { analysis } = entry;
  const chargePercent = Math.round(analysis.emotional_charge * 100);
  const chargeOutOfTen = formatChargeOutOfTen(analysis.emotional_charge);
  const rawJsonString = JSON.stringify(analysis, null, 2);

  const hasCardContent =
    !analysis.crisis_flag &&
    analysis.shareable_card &&
    Boolean(
      analysis.shareable_card.headline ||
        analysis.shareable_card.pull_quote ||
        analysis.primary_archetype
    );

  return (
    <article className="space-y-5 pb-6">
      {/* Mobile Back to Capture trigger */}
      {onStartNew && (
        <div className="lg:hidden -mt-1">
          <button
            type="button"
            onClick={onStartNew}
            className="min-h-[44px] -ml-2 px-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#7D8590] hover:text-[#E6E8EC] transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Back to Capture</span>
          </button>
        </div>
      )}

      {/* Dossier Header Card */}
      <header className="rounded-xl bg-[#111318] border border-[#1F242D] p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-2.5 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-[#7D8590]">
              {typeof entryNumber === 'number' && (
                <>
                  <span className="tabular-nums text-[#E6E8EC]">
                    ENTRY #{String(entryNumber).padStart(2, '0')}
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="tabular-nums">{formatEntryDate(entry.createdAt)}</span>
              <span aria-hidden="true">·</span>
              <span className="uppercase">{analysis.voice_mode_applied}</span>
              <span aria-hidden="true">·</span>
              <span className="uppercase">
                {entry.inputKind}
                {entry.inputKind === 'audio' && entry.audioDurationSec
                  ? ` ${formatDuration(entry.audioDurationSec)}`
                  : ''}
              </span>
            </div>

            <h2 className="text-2xl sm:text-[26px] font-semibold leading-tight tracking-tight text-[#E6E8EC] [text-wrap:balance]">
              {analysis.entry_title}
            </h2>
          </div>

          {!analysis.crisis_flag && analysis.primary_archetype && (
            <ArchetypeEmblem archetype={analysis.primary_archetype} size="lg" />
          )}
        </div>

        {/* Archetype Badge + Charge Score (/10) */}
        {!analysis.crisis_flag && (
          <div className="pt-3 border-t border-[#1F242D] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center px-2.5 py-1 rounded bg-[#D9383A]/15 border border-[#D9383A]/40 font-mono text-xs font-semibold tracking-wider text-[#D9383A]">
                {analysis.primary_archetype || 'UNASSIGNED'}
              </span>
              {analysis.defense_mechanism && (
                <span className="font-mono text-xs text-[#E6E8EC]">
                  {analysis.defense_mechanism}
                </span>
              )}
              {analysis.loops_caught_delta === 1 && (
                <span className="inline-flex items-center gap-1 font-mono text-xs text-[#D9383A]">
                  <Repeat className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>+1 LOOP</span>
                </span>
              )}
            </div>

            <div className="font-mono text-sm font-semibold tabular-nums text-[#E6E8EC]">
              CHARGE <span className="text-[#D9383A]">{chargeOutOfTen}</span>
            </div>
          </div>
        )}

        {/* Charge intensity bar */}
        <div className="space-y-1.5">
          <div className="h-1 w-full bg-[#1F242D] overflow-hidden rounded-full">
            <div
              className={`h-full transition-transform duration-300 origin-left ${
                analysis.crisis_flag ? 'bg-[#E2B45A]' : 'bg-[#D9383A]'
              }`}
              style={{ transform: `scaleX(${Math.max(0.02, chargePercent / 100)})` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#7D8590]">
            <span>Expressed intensity, not a measure of the person.</span>
            <span className="font-mono tabular-nums shrink-0">{totalLoopsCaught} LOOPS TOTAL</span>
          </div>
        </div>
      </header>

      {/* Crisis Flag Safety Override */}
      {analysis.crisis_flag ? (
        <section
          role="alert"
          className="rounded-xl border border-[#4D3B1F] bg-[#14110B] p-5 space-y-4"
        >
          <div className="flex items-center gap-2.5 text-[#F0C674]">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Immediate Support Guidance</h3>
          </div>
          <p className="text-[15px] leading-relaxed text-[#F2EDE2]">
            {analysis.surface_summary}
          </p>
          <div className="pt-3 border-t border-[#2E2516] space-y-2 text-xs text-[#D6C6A8]">
            <p className="font-medium">Direct options right now:</p>
            <ul className="space-y-1.5 list-disc pl-4">
              <li>
                Call your local emergency services (911 in the US/Canada, 999 in the UK, 112 in the
                EU).
              </li>
              <li>Call or text 988 (US &amp; Canada Suicide &amp; Crisis Lifeline), available 24/7.</li>
              <li>Contact a trusted friend, family member, or person nearby to stay with you.</li>
            </ul>
            <p className="pt-1 text-[#A4957A]">
              Pattern analysis, archetype lenses, and shareable cards are paused for this entry.
            </p>
          </div>
        </section>
      ) : (
        <>
          {/* Surface Summary & Hidden Subtext Card */}
          <section className="rounded-xl bg-[#111318] border border-[#1F242D] p-5 space-y-5">
            {analysis.surface_summary && (
              <div className="space-y-1.5">
                <h3 className="font-mono text-[11px] tracking-wider text-[#7D8590]">
                  SURFACE SUMMARY
                </h3>
                <p className="text-[15px] leading-relaxed text-[#E6E8EC]">
                  {analysis.surface_summary}
                </p>
              </div>
            )}

            {analysis.hidden_subtext && (
              <div className="space-y-1.5 pt-4 border-t border-[#1F242D]">
                <h3 className="font-mono text-[11px] tracking-wider text-[#D9383A]">
                  HIDDEN SUBTEXT
                </h3>
                <p className="text-[15px] leading-relaxed text-[#E6E8EC]">
                  {analysis.hidden_subtext}
                </p>
              </div>
            )}
          </section>

          {/* Vocal / Text Subtext Flags Card */}
          {analysis.vocal_or_text_subtext.length > 0 && (
            <section className="rounded-xl bg-[#111318] border border-[#1F242D] p-5 space-y-3">
              <h3 className="font-mono text-[11px] tracking-wider text-[#7D8590]">
                {entry.inputKind === 'audio' ? 'VOCAL SUBTEXT FLAGS' : 'TEXT SUBTEXT FLAGS'}
              </h3>
              <ul className="space-y-2.5 text-sm leading-relaxed text-[#E6E8EC]">
                {analysis.vocal_or_text_subtext.map((cue, index) => (
                  <li key={index} className="flex items-baseline gap-3">
                    <span
                      className="font-mono text-[11px] tabular-nums text-[#D9383A] shrink-0"
                      aria-hidden="true"
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span>{cue}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Pattern Link (with 2px crimson left border) & Motifs */}
          {(analysis.pattern_link || analysis.recurring_motifs.length > 0) && (
            <section className="rounded-xl bg-[#111318] border border-[#1F242D] p-5 space-y-4">
              {analysis.pattern_link && (
                <div className="border-l-2 border-[#D9383A] pl-4 space-y-1.5">
                  <h3 className="font-mono text-[11px] tracking-wider text-[#D9383A]">
                    PATTERN LINK
                  </h3>
                  <p className="text-sm leading-relaxed text-[#E6E8EC]">
                    {analysis.pattern_link}
                  </p>
                </div>
              )}

              {analysis.recurring_motifs.length > 0 && (
                <div className="space-y-1.5 pt-3 border-t border-[#1F242D]">
                  <h3 className="font-mono text-[11px] tracking-wider text-[#7D8590]">
                    RECURRING MOTIFS
                  </h3>
                  <p className="font-mono text-xs text-[#E6E8EC] leading-relaxed">
                    {analysis.recurring_motifs.map((motif, i) => (
                      <span key={i}>
                        {i > 0 && (
                          <span className="mx-2 text-[#7D8590]" aria-hidden="true">
                            ·
                          </span>
                        )}
                        <span>{motif}</span>
                      </span>
                    ))}
                  </p>
                </div>
              )}
            </section>
          )}

          {/* Uncomfortable Question Card */}
          {analysis.uncomfortable_question && (
            <section className="rounded-xl bg-[#111318] border border-[#1F242D] p-5 space-y-2">
              <h3 className="font-mono text-[11px] tracking-wider text-[#D9383A]">
                UNCOMFORTABLE QUESTION
              </h3>
              <p className="text-lg font-medium leading-snug text-[#E6E8EC] [text-wrap:balance]">
                {analysis.uncomfortable_question}
              </p>
            </section>
          )}

          {/* Archetype Card Preview & 1080x1350 / 1080x1920 PNG Generator */}
          {hasCardContent && analysis.shareable_card && (
            <section className="rounded-xl bg-[#111318] border border-[#1F242D] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[#D9383A] font-semibold">
                  {analysis.primary_archetype || 'ARCHETYPE CARD'}
                </span>

                {/* Feed vs Story Format Switch */}
                <div
                  role="radiogroup"
                  aria-label="Card dimensions"
                  className="inline-flex p-0.5 rounded-lg bg-[#07080A] border border-[#1F242D]"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={cardFormat === 'feed'}
                    onClick={() => {
                      setCardFormat('feed');
                      setCardStatusNote(null);
                    }}
                    className={`min-h-[44px] px-3 rounded-md font-mono text-[11px] transition-colors whitespace-nowrap ${
                      cardFormat === 'feed'
                        ? 'bg-[#191D26] text-[#E6E8EC]'
                        : 'text-[#7D8590] hover:text-[#E6E8EC]'
                    }`}
                  >
                    Feed 4:5
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={cardFormat === 'story'}
                    onClick={() => {
                      setCardFormat('story');
                      setCardStatusNote(null);
                    }}
                    className={`min-h-[44px] px-3 rounded-md font-mono text-[11px] transition-colors whitespace-nowrap ${
                      cardFormat === 'story'
                        ? 'bg-[#191D26] text-[#E6E8EC]'
                        : 'text-[#7D8590] hover:text-[#E6E8EC]'
                    }`}
                  >
                    Story 9:16
                  </button>
                </div>
              </div>

              {analysis.primary_archetype && (
                <div className="py-2 flex justify-center">
                  <ArchetypeEmblem archetype={analysis.primary_archetype} size="xl" />
                </div>
              )}

              <div className="h-[2px] w-20 bg-[#D9383A]" aria-hidden="true" />

              {analysis.shareable_card.headline && (
                <p className="text-lg font-extrabold tracking-tight uppercase leading-snug text-[#E6E8EC]">
                  {analysis.shareable_card.headline}
                </p>
              )}

              {analysis.shareable_card.stat_line && (
                <p className="inline-block px-3 py-1.5 rounded-lg bg-[#07080A] border border-[#1F242D] font-mono text-[11px] uppercase tabular-nums text-[#E6E8EC]">
                  {analysis.shareable_card.stat_line}
                </p>
              )}

              {analysis.shareable_card.pull_quote && (
                <p className="text-sm leading-relaxed text-[#D0D4DC]">
                  &ldquo;{analysis.shareable_card.pull_quote}&rdquo;
                </p>
              )}

              <div className="pt-3 border-t border-[#1F242D] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-[#7D8590]">
                <span>{cardFormat === 'feed' ? '1080×1350 PNG' : '1080×1920 PNG'}</span>
                <span>CHARGE {chargeOutOfTen}</span>
                <span>{totalLoopsCaught} LOOPS</span>
              </div>

              <div className="pt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={cardAction !== null}
                  onClick={() => handleDownloadCard(entry)}
                  className="min-h-[44px] px-4 rounded-lg bg-[#D9383A] hover:bg-[#E24446] text-[#E6E8EC] text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {cardAction === 'download' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {cardAction === 'download'
                      ? 'Rendering PNG...'
                      : `Download ${cardFormat === 'feed' ? 'Feed' : 'Story'} PNG`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={cardAction !== null}
                  onClick={() => handleCopyCardPng(entry)}
                  className="min-h-[44px] px-4 rounded-lg border border-[#1F242D] text-xs font-medium text-[#E6E8EC] hover:bg-[#191D26] inline-flex items-center gap-2 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {cardAction === 'copy' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                  ) : copiedField === 'png' ? (
                    <Check className="w-3.5 h-3.5 text-[#D9383A]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedField === 'png' ? 'PNG Copied' : 'Copy PNG'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const cardText = [
                      analysis.primary_archetype,
                      analysis.shareable_card?.headline,
                      analysis.shareable_card?.pull_quote
                        ? `"${analysis.shareable_card.pull_quote}"`
                        : '',
                      analysis.shareable_card?.stat_line || `Charge: ${chargeOutOfTen}`,
                    ]
                      .filter(Boolean)
                      .join('\n\n');
                    handleCopy(cardText, 'card');
                  }}
                  className="min-h-[44px] px-4 rounded-lg border border-[#1F242D] text-xs font-medium text-[#E6E8EC] hover:bg-[#191D26] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  {copiedField === 'card' ? (
                    <Check className="w-3.5 h-3.5 text-[#D9383A]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedField === 'card' ? 'Copied' : 'Copy text'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const slug = (analysis.entry_title || 'reading')
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, '')
                      .slice(0, 40);
                    downloadTextFile(
                      `subtext-${slug || 'reading'}.md`,
                      entryToMarkdown(entry),
                      'text/markdown;charset=utf-8'
                    );
                  }}
                  className="min-h-[44px] px-4 rounded-lg border border-[#1F242D] text-xs font-medium text-[#E6E8EC] hover:bg-[#191D26] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Export .md</span>
                </button>
              </div>

              {cardStatusNote && (
                <p role="status" className="text-xs text-[#7D8590]">
                  {cardStatusNote}
                </p>
              )}
            </section>
          )}
        </>
      )}

      {/* Raw JSON Output Disclosure */}
      <section className="rounded-xl bg-[#111318] border border-[#1F242D] px-4 py-1">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowJson((prev) => !prev)}
            aria-expanded={showJson}
            className="min-h-[44px] inline-flex items-center gap-2 font-mono text-xs text-[#7D8590] hover:text-[#E6E8EC] transition-colors"
          >
            <Code2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>RAW JSON OUTPUT</span>
            {showJson ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleCopy(rawJsonString, 'json')}
            className="min-h-[44px] px-2 inline-flex items-center gap-1.5 font-mono text-xs text-[#7D8590] hover:text-[#E6E8EC] transition-colors whitespace-nowrap"
          >
            {copiedField === 'json' ? (
              <Check className="w-3.5 h-3.5 text-[#D9383A]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedField === 'json' ? 'COPIED' : 'COPY'}</span>
          </button>
        </div>

        {showJson && (
          <pre className="mb-3 p-3.5 rounded-lg border border-[#1F242D] bg-[#07080A] text-xs font-mono leading-relaxed text-[#E6E8EC] overflow-x-auto">
            <code>{rawJsonString}</code>
          </pre>
        )}
      </section>
    </article>
  );
}
