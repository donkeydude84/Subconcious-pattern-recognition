import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Columns2,
  Copy,
  Eye,
  Image as ImageIcon,
  Lock,
  Repeat,
  Sparkles,
} from 'lucide-react';
import type {
  AnalysisResult,
  CheckoutIntent,
  StoredEntry,
  UserTier,
  VoiceMode,
} from '../types/analysis.ts';
import { getArchetypeAsset } from '../lib/archetypeAssets.ts';
import { SUBTEXT_SHARE_URL, formatChargeOutOfTen, formatEntryDate } from '../utils/export.ts';
import { segmentContradictionHighlights } from '../utils/textHighlight.ts';
import ArchetypeBadge from './ArchetypeBadge.tsx';
import CaseScorePlayer from './CaseScorePlayer.tsx';
import LeadCaptureCard from './LeadCaptureCard.tsx';
import ShareCardModal from './ShareCardModal.tsx';

interface AnalysisResultCardProps {
  entry: StoredEntry | null;
  allEntries: StoredEntry[];
  entryNumber?: number;
  totalLoopsCaught: number;
  isAnalyzing: boolean;
  onCancelAnalyze: () => void;
  onSelectEntry: (id: string) => void;
  onToggleWatchCompleted: (entryId: string) => void;
  onOpenFollowUp: (entry: StoredEntry, prompt: string) => void;
  onUpgradeClick: (triggerSource: string, intent?: CheckoutIntent) => void;
  onLoadSampleCase: () => void;
  userTier: UserTier;
  isRecordingVoice: boolean;
  isSampleMode: boolean;
  showLeadCapture: boolean;
  onLeadSubmitted: (weeklyBriefingOptIn: boolean) => void;
  onLeadDismissed: () => void;
  overarchingQuestion?: string;
}

export default function AnalysisResultCard({
  entry,
  allEntries,
  entryNumber,
  totalLoopsCaught,
  isAnalyzing,
  onCancelAnalyze,
  onSelectEntry,
  onToggleWatchCompleted,
  onOpenFollowUp,
  onUpgradeClick,
  onLoadSampleCase,
  userTier,
  isRecordingVoice,
  isSampleMode,
  showLeadCapture,
  onLeadSubmitted,
  onLeadDismissed,
  overarchingQuestion,
}: AnalysisResultCardProps) {
  const [compareMode, setCompareMode] = useState(false);
  const [viewMode, setViewMode] = useState<VoiceMode>('detective');
  const [showCardModal, setShowCardModal] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);

  useEffect(() => {
    setCompareMode(false);
    setViewMode(entry?.analysis.voice_mode_applied ?? 'detective');
    setShowCardModal(false);
    setCopiedCard(false);
  }, [entry?.id, entry?.analysis.voice_mode_applied]);

  const activeAnalysis: AnalysisResult | null = useMemo(() => {
    if (!entry) return null;
    if (
      entry.alternateAnalysis &&
      entry.alternateAnalysis.voice_mode_applied === viewMode
    ) {
      return entry.alternateAnalysis;
    }
    return entry.analysis;
  }, [entry, viewMode]);

  const sourceSegments = useMemo(() => {
    if (!entry?.sourceText || !activeAnalysis?.contradiction_receipt) return [];
    return segmentContradictionHighlights(
      entry.sourceText,
      activeAnalysis.contradiction_receipt,
      { crisisFlag: activeAnalysis.crisis_flag }
    );
  }, [entry?.sourceText, activeAnalysis?.contradiction_receipt, activeAnalysis?.crisis_flag]);

  const linkedPriorEntries = useMemo(() => {
    if (!entry || !activeAnalysis || activeAnalysis.crisis_flag) return [];
    const ids = new Set(activeAnalysis.matched_prior_ids ?? []);
    if (ids.size === 0) return [];
    return allEntries
      .map((item, idx) => ({ item, number: allEntries.length - idx }))
      .filter((row) => ids.has(row.item.id) && row.item.id !== entry.id);
  }, [entry, activeAnalysis, allEntries]);

  if (isAnalyzing) {
    return (
      <div className="py-10 space-y-6 dossier-enter" aria-live="polite">
        <div className="space-y-2">
          <p className="font-mono text-[11px] tracking-wider text-[#D9383A]">
            READING ENTRY
          </p>
          <h2 className="font-serif text-3xl leading-tight text-[#ECEAE4]">
            Checking wording, tension, and loops...
          </h2>
          <p className="text-sm text-[#8C93A0] max-w-md leading-relaxed">
            Running the restrained hypothesis scan. Locked Pro fields are stripped server-side on the Free tier.
          </p>
        </div>
        <div className="rounded-xl dossier-card p-5 space-y-3">
          <div className="h-4 w-2/3 rounded bg-[#181C26] animate-pulse" />
          <div className="h-4 w-full rounded bg-[#181C26] animate-pulse" />
          <div className="h-4 w-5/6 rounded bg-[#181C26] animate-pulse" />
        </div>
        <button
          type="button"
          onClick={onCancelAnalyze}
          className="min-h-[44px] px-4 rounded-lg border border-[#1E232E] text-xs font-medium text-[#8C93A0] hover:text-[#ECEAE4] hover:bg-[#151923] transition-colors"
        >
          Cancel request
        </button>
      </div>
    );
  }

  if (!entry || !activeAnalysis) {
    return (
      <section className="py-8 lg:py-14 space-y-6 dossier-enter">
        <div className="space-y-3">
          <p className="font-mono text-[11px] tracking-[0.12em] text-[#D9383A]">
            FREE HOOK → RECEIPT → FULL CASE
          </p>
          <h2 className="font-serif text-4xl sm:text-[42px] leading-[1.06] tracking-tight text-[#ECEAE4] [text-wrap:balance]">
            Catch what you dodged in 60 seconds.
          </h2>
          <p className="text-sm text-[#8C93A0] leading-relaxed max-w-prose">
            Record a voice note or paste one raw paragraph. Subtext returns a free archetype hook, flags contradictions inside your exact phrasing, and connects recurring loops across your local archive.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl dossier-card p-4 space-y-1">
            <span className="font-mono text-[10px] text-[#D9383A]">01 · FREE</span>
            <p className="font-medium text-[#ECEAE4]">Archetype &amp; Charge Hook</p>
            <p className="text-[#8C93A0] leading-snug">
              Surface summary, literary lens, and shareable dossier card.
            </p>
          </div>
          <div className="rounded-xl dossier-card p-4 space-y-1">
            <span className="font-mono text-[10px] text-[#D9383A]">02 · PRO</span>
            <p className="font-medium text-[#ECEAE4]">Contradiction Receipt</p>
            <p className="text-[#8C93A0] leading-snug">
              Exhibit A vs. Exhibit B verbatim tension plus hidden subtext.
            </p>
          </div>
          <div className="rounded-xl dossier-card p-4 space-y-1">
            <span className="font-mono text-[10px] text-[#D9383A]">03 · $29 AUDIT</span>
            <p className="font-medium text-[#ECEAE4]">30-Entry Arc Synthesis</p>
            <p className="text-[#8C93A0] leading-snug">
              One-time deep audit connecting dominant loops with no subscription.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onLoadSampleCase}
            className="min-h-[44px] px-4 rounded-lg bg-[#D9383A] hover:bg-[#E24446] text-xs font-semibold text-[#ECEAE4] inline-flex items-center gap-2 transition-colors"
          >
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Preview Sample Case</span>
          </button>

          <button
            type="button"
            onClick={() => onUpgradeClick('hidden_subtext_vault', 'pro_annual')}
            className="min-h-[44px] px-4 rounded-lg border border-[#2B3242] bg-[#0F1117] hover:border-[#D9383A]/50 text-xs font-medium text-[#ECEAE4] inline-flex items-center gap-2 transition-colors"
          >
            <span>See Pricing ($29 / $14.99 / $119)</span>
          </button>
        </div>
      </section>
    );
  }

  // 1. CRISIS OVERRIDE — never show archetypes, paywalls, audio player, lead capture, or share cards
  if (activeAnalysis.crisis_flag) {
    return (
      <section
        role="alert"
        aria-label="Immediate Support Guidance"
        className="rounded-xl border border-[#4D3B1F] bg-[#14110B] p-5 space-y-4 dossier-enter"
      >
        <div className="flex items-center gap-2.5 text-[#F0C674]">
          <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Immediate Support Guidance</h2>
        </div>
        <h3 className="font-serif text-2xl text-[#ECEAE4]">{activeAnalysis.entry_title}</h3>
        <p className="text-sm leading-relaxed text-[#F2EDE2]">{activeAnalysis.surface_summary}</p>
        <div className="flex flex-wrap gap-2.5">
          <a
            href="tel:988"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#D9383A] hover:bg-[#E24446] px-4 text-xs font-semibold text-[#ECEAE4] transition-colors whitespace-nowrap"
          >
            Call or Text 988 (US/Canada)
          </a>
          <a
            href="https://findahelpline.com/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#4D3B1F] bg-[#1F190F] hover:bg-[#2A2215] px-4 text-xs font-medium text-[#F2EDE2] transition-colors whitespace-nowrap"
          >
            International Helplines
          </a>
        </div>
        <p className="text-xs text-[#A4957A]">
          Pattern analysis, archetype lenses, follow-up threads, lead prompts, and shareable cards are paused for this entry.
        </p>
      </section>
    );
  }

  const lockedFields = new Set(activeAnalysis.locked_fields ?? []);
  const isLocked = (field: string) => lockedFields.has(field);
  const teaser = activeAnalysis.teaser_meta ?? null;
  const chargePercent = Math.round((activeAnalysis.emotional_charge ?? 0) * 100);
  const chargeOutOfTen = formatChargeOutOfTen(activeAnalysis.emotional_charge);
  const asset = getArchetypeAsset(activeAnalysis.primary_archetype);

  const hasLockedDeepVault =
    isLocked('hidden_subtext') ||
    isLocked('vocal_or_text_subtext') ||
    isLocked('pattern_link') ||
    isLocked('tomorrow_watch_for');

  const showLockedContradiction =
    isLocked('contradiction_receipt') ||
    Boolean(teaser?.has_contradiction && !activeAnalysis.contradiction_receipt);

  const hasCompare = Boolean(entry.alternateAnalysis);
  const parentEntry = entry.parentEntryId
    ? allEntries.find((item) => item.id === entry.parentEntryId) ?? null
    : null;

  async function handleCopyShareText() {
    if (!activeAnalysis?.shareable_card) return;
    const text = [
      activeAnalysis.primary_archetype,
      activeAnalysis.shareable_card.stat_line,
      activeAnalysis.shareable_card.headline,
      activeAnalysis.shareable_card.pull_quote
        ? `"${activeAnalysis.shareable_card.pull_quote}"`
        : '',
      `Charge: ${chargeOutOfTen} · ${SUBTEXT_SHARE_URL}`,
    ]
      .filter(Boolean)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCard(true);
      window.setTimeout(() => setCopiedCard(false), 1800);
    } catch {
      // Ignore blocked clipboard API
    }
  }

  const displayedEntry: StoredEntry = {
    ...entry,
    analysis: activeAnalysis,
  };

  return (
    <article
      key={`${entry.id}-${activeAnalysis.voice_mode_applied}`}
      className="space-y-4 pb-8 dossier-enter"
    >
      {/* 1. FREE HOOK HEADER */}
      <header className="rounded-xl dossier-card p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10px] text-[#8C93A0]">
              {typeof entryNumber === 'number' && (
                <>
                  <span className="text-[#ECEAE4] tabular-nums">
                    CASE #{String(entryNumber).padStart(2, '0')}
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="tabular-nums">{formatEntryDate(entry.createdAt)}</span>
              <span aria-hidden="true">·</span>
              <span className="uppercase">{activeAnalysis.voice_mode_applied}</span>
              {entry.isDemo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#181C26] border border-[#2B3242] text-[#ECEAE4]">
                    SAMPLE
                  </span>
                </>
              )}
            </div>

            <h2 className="font-serif text-3xl sm:text-[34px] leading-[1.08] tracking-tight text-[#ECEAE4] [text-wrap:balance]">
              {activeAnalysis.entry_title}
            </h2>
          </div>

          <ArchetypeBadge archetype={activeAnalysis.primary_archetype} size="lg" />
        </div>

        {/* Archetype + Charge */}
        <div className="pt-3 border-t border-[#1E232E] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-1 rounded bg-[#D9383A]/14 border border-[#D9383A]/35 font-mono text-[11px] font-semibold tracking-wider text-[#D9383A]">
                {activeAnalysis.primary_archetype || 'THE MIRROR'}
              </span>
              {activeAnalysis.defense_mechanism && (
                <span className="font-mono text-xs text-[#ECEAE4]">
                  {activeAnalysis.defense_mechanism}
                </span>
              )}
              {activeAnalysis.loops_caught_delta === 1 && (
                <span className="inline-flex items-center gap-1 font-mono text-xs text-[#D9383A]">
                  <Repeat className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>+1 LOOP</span>
                </span>
              )}
            </div>

            <div className="font-mono text-sm font-semibold tabular-nums text-[#ECEAE4]">
              CHARGE <span className="text-[#D9383A]">{chargeOutOfTen}</span>
            </div>
          </div>

          <div className="h-1.5 w-full rounded-full bg-[#1E232E] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#D9383A] transition-transform duration-300 origin-left"
              style={{ transform: `scaleX(${Math.max(0.03, chargePercent / 100)})` }}
            />
          </div>
          <p className="text-xs italic text-[#8C93A0]">{asset.tagline}</p>
        </div>

        {/* Surface Summary (Always Free) */}
        <p className="text-[15px] leading-relaxed text-[#ECEAE4]">
          {activeAnalysis.surface_summary}
        </p>

        {/* Optional Parent Thread Link & Side-by-Side Detective vs Clinical Toggle */}
        {(parentEntry || hasCompare) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1E232E]">
            {parentEntry ? (
              <button
                type="button"
                onClick={() => onSelectEntry(parentEntry.id)}
                className="min-h-[44px] px-3 rounded-lg border border-[#E5A93C]/40 bg-[#E5A93C]/10 font-mono text-[10px] text-[#E5A93C] hover:bg-[#E5A93C]/15 transition-colors"
              >
                ↩ Follow-up to: {parentEntry.analysis.entry_title}
              </button>
            ) : (
              <span />
            )}

            {hasCompare && entry.alternateAnalysis && (
              <div className="flex flex-wrap items-center gap-1.5">
                {([entry.analysis.voice_mode_applied, entry.alternateAnalysis.voice_mode_applied] as const).map(
                  (mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setCompareMode(false);
                        setViewMode(mode);
                      }}
                      className={`min-h-[44px] px-3 rounded-lg border font-mono text-[10px] uppercase transition-colors ${
                        !compareMode && viewMode === mode
                          ? 'border-[#D9383A] bg-[#D9383A]/15 text-[#ECEAE4]'
                          : 'border-[#1E232E] bg-[#07080B] text-[#8C93A0] hover:text-[#ECEAE4]'
                      }`}
                    >
                      {mode}
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => setCompareMode((prev) => !prev)}
                  className={`min-h-[44px] px-3 rounded-lg border font-mono text-[10px] uppercase inline-flex items-center gap-1.5 transition-colors ${
                    compareMode
                      ? 'border-[#E5A93C] bg-[#E5A93C]/15 text-[#ECEAE4]'
                      : 'border-[#1E232E] bg-[#07080B] text-[#8C93A0] hover:text-[#ECEAE4]'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Compare</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Linked prior IDs */}
        {linkedPriorEntries.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] text-[#8C93A0]">LINKED FILES:</span>
            {linkedPriorEntries.map((row) => (
              <button
                key={row.item.id}
                type="button"
                onClick={() => onSelectEntry(row.item.id)}
                className="min-h-[44px] px-3 rounded-lg border border-[#D9383A]/40 bg-[#D9383A]/10 hover:bg-[#D9383A]/18 font-mono text-[10px] text-[#ECEAE4] transition-colors"
              >
                Case #{String(row.number).padStart(2, '0')} · {row.item.analysis.entry_title}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Side-by-Side Detective vs Clinical Comparison */}
      {compareMode && entry.alternateAnalysis && (
        <section
          aria-label="Detective vs Clinical comparison"
          className="grid grid-cols-1 md:grid-cols-2 gap-3"
        >
          {[entry.analysis, entry.alternateAnalysis].map((lens) => (
            <div key={lens.voice_mode_applied} className="rounded-xl dossier-card p-4 space-y-2.5">
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="uppercase text-[#D9383A] font-semibold">
                  {lens.voice_mode_applied} mode
                </span>
                <span className="tabular-nums text-[#8C93A0]">
                  {formatChargeOutOfTen(lens.emotional_charge)}
                </span>
              </div>
              <p className="text-xs font-medium text-[#ECEAE4]">{lens.entry_title}</p>
              <p className="text-xs leading-relaxed text-[#8C93A0]">{lens.hidden_subtext || lens.surface_summary}</p>
              {lens.uncomfortable_question && (
                <p className="text-xs italic text-[#ECEAE4] border-l-2 border-[#D9383A] pl-2.5">
                  &ldquo;{lens.uncomfortable_question}&rdquo;
                </p>
              )}
            </div>
          ))}
        </section>
      )}

      {/* 2. BLURRED CONTRADICTION RECEIPT (CONVERSION GATE) */}
      {showLockedContradiction && (
        <section className="relative overflow-hidden rounded-xl border border-[#D9383A]/45 bg-[#0C0A0B] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold tracking-wider text-[#D9383A] inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>CONTRADICTION CAUGHT</span>
            </span>
            <span className="rounded bg-[#D9383A]/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#ECEAE4]">
              PRO
            </span>
          </div>

          <div aria-hidden="true" className="select-none space-y-2 blur-[5px] opacity-55">
            <div className="rounded-lg border-l-2 border-[#D9383A] bg-[#141112] px-3.5 py-2.5 text-xs text-[#ECEAE4]">
              &ldquo;I told myself I was completely fine letting it go without saying a word...&rdquo;
            </div>
            <div className="rounded-lg border-l-2 border-[#8C93A0] bg-[#141112] px-3.5 py-2.5 text-xs text-[#ECEAE4]">
              &ldquo;...and then I drafted three versions of the reply before midnight.&rdquo;
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            <p className="text-xs text-[#8C93A0]">
              Two verbatim phrases in this entry pull directly against each other.
            </p>
            <button
              type="button"
              onClick={() => onUpgradeClick('contradiction_receipt', 'pro_annual')}
              className="min-h-[44px] shrink-0 rounded-lg bg-[#D9383A] hover:bg-[#E24446] px-4 text-xs font-semibold text-[#ECEAE4] transition-colors whitespace-nowrap"
            >
              Unlock Receipt
            </button>
          </div>
        </section>
      )}

      {/* Unlocked Contradiction Receipt + Verbatim Passage Highlighting */}
      {activeAnalysis.contradiction_receipt && (
        <section className="rounded-xl dossier-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-mono text-[11px] tracking-wider text-[#D9383A]">
              CONTRADICTION RECEIPT
            </h3>
            <span className="font-mono text-[10px] text-[#8C93A0]">VERBATIM</span>
          </div>

          <div className="space-y-2">
            <blockquote className="rounded-lg bg-[#07080B] border-l-2 border-[#D9383A] border-y border-r border-y-[#1E232E] border-r-[#1E232E] px-3.5 py-2.5 text-sm italic text-[#ECEAE4]">
              &ldquo;{activeAnalysis.contradiction_receipt.quote_a}&rdquo;
            </blockquote>
            <div className="text-center font-mono text-[10px] uppercase tracking-[0.2em] text-[#5B6270]">
              vs.
            </div>
            <blockquote className="rounded-lg bg-[#07080B] border-l-2 border-[#E5A93C] border-y border-r border-y-[#1E232E] border-r-[#1E232E] px-3.5 py-2.5 text-sm italic text-[#ECEAE4]">
              &ldquo;{activeAnalysis.contradiction_receipt.quote_b}&rdquo;
            </blockquote>
          </div>

          <p className="text-sm leading-relaxed text-[#ECEAE4] border-l-2 border-[#D9383A] pl-3">
            {activeAnalysis.contradiction_receipt.tension}
          </p>

          {sourceSegments.length > 1 && (
            <div className="pt-3 border-t border-[#1E232E] space-y-1.5">
              <p className="font-mono text-[10px] tracking-wider text-[#8C93A0]">
                HIGHLIGHTED IN SOURCE ENTRY
              </p>
              <p className="text-xs leading-relaxed text-[#C7C3BA] bg-[#07080B] rounded-lg border border-[#1E232E] p-3">
                {sourceSegments.map((seg, idx) =>
                  seg.kind === 'quote_a' ? (
                    <mark
                      key={idx}
                      className="rounded px-1 py-0.5 bg-[#D9383A]/25 text-[#ECEAE4] border-b border-[#D9383A]"
                    >
                      {seg.text}
                    </mark>
                  ) : seg.kind === 'quote_b' ? (
                    <mark
                      key={idx}
                      className="rounded px-1 py-0.5 bg-[#E5A93C]/22 text-[#ECEAE4] border-b border-[#E5A93C]"
                    >
                      {seg.text}
                    </mark>
                  ) : (
                    <span key={idx}>{seg.text}</span>
                  )
                )}
              </p>
            </div>
          )}
        </section>
      )}

      {/* 3. BLURRED CLASSIFIED SUBTEXT VAULT (CONVERSION GATE) */}
      {hasLockedDeepVault && (
        <section className="rounded-xl border border-[#2B3242] bg-[#0B0D12] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold tracking-wider text-[#ECEAE4] inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#D9383A] shrink-0" aria-hidden="true" />
              <span>CLASSIFIED SUBTEXT VAULT</span>
            </span>
            <span className="font-mono text-[10px] text-[#8C93A0] tabular-nums">
              {lockedFields.size} withheld
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
            {teaser && teaser.subtext_word_count > 0 && (
              <span className="rounded-md bg-[#151923] border border-[#2B3242] px-2.5 py-1 text-[#ECEAE4] tabular-nums">
                {teaser.subtext_word_count} words of hidden subtext
              </span>
            )}
            {teaser && teaser.vocal_cues_detected > 0 && (
              <span className="rounded-md bg-[#151923] border border-[#2B3242] px-2.5 py-1 text-[#ECEAE4] tabular-nums">
                {teaser.vocal_cues_detected} cues flagged
              </span>
            )}
            {teaser?.has_pattern_link && (
              <span className="rounded-md bg-[#D9383A]/15 border border-[#D9383A]/40 px-2.5 py-1 text-[#ECEAE4]">
                Prior pattern link found
              </span>
            )}
            {isLocked('tomorrow_watch_for') && (
              <span className="rounded-md bg-[#151923] border border-[#2B3242] px-2.5 py-1 text-[#ECEAE4]">
                24-hr watch cue
              </span>
            )}
          </div>

          <div
            aria-hidden="true"
            className="select-none space-y-2 rounded-lg bg-[#07080B] border border-[#1E232E] p-3.5 text-xs text-[#8C93A0] blur-[5px] opacity-60"
          >
            <p>
              One reading is that operational composure takes the floor right before you have to state a direct limit.
            </p>
            <p>
              Watch tomorrow for the brief hedge right after someone asks what you want.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onUpgradeClick('hidden_subtext_vault', 'pro_annual')}
            className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#ECEAE4] hover:opacity-90 px-4 text-xs font-semibold text-[#07080B] transition-opacity"
          >
            {userTier === 'free'
              ? 'Unlock Full Case File · $119/yr or $14.99/mo'
              : 'View Plan Details'}
          </button>
        </section>
      )}

      {/* Unlocked Deep Vault */}
      {!hasLockedDeepVault && (
        <>
          {(activeAnalysis.hidden_subtext || activeAnalysis.vocal_or_text_subtext.length > 0) && (
            <section className="rounded-xl dossier-card p-5 space-y-3">
              <h3 className="font-mono text-[11px] tracking-wider text-[#D9383A]">
                HIDDEN SUBTEXT
              </h3>
              {activeAnalysis.hidden_subtext && (
                <p className="text-[15px] leading-relaxed text-[#ECEAE4]">
                  {activeAnalysis.hidden_subtext}
                </p>
              )}
              {activeAnalysis.vocal_or_text_subtext.length > 0 && (
                <ul className="pt-3 border-t border-[#1E232E] space-y-2 text-xs leading-relaxed text-[#C7C3BA]">
                  {activeAnalysis.vocal_or_text_subtext.map((cue, idx) => (
                    <li key={idx} className="flex gap-2.5">
                      <span className="font-mono text-[#D9383A] shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{cue}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {activeAnalysis.pattern_link && (
            <section className="rounded-xl dossier-card p-5 space-y-1.5 border-l-2 border-l-[#D9383A]">
              <h3 className="font-mono text-[11px] tracking-wider text-[#D9383A]">
                PATTERN LINK
              </h3>
              <p className="text-sm leading-relaxed text-[#ECEAE4]">
                {activeAnalysis.pattern_link}
              </p>
            </section>
          )}

          {activeAnalysis.tomorrow_watch_for && (
            <section className="rounded-xl dossier-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono text-[11px] tracking-wider text-[#8C93A0]">
                  <Eye className="w-3.5 h-3.5 text-[#D9383A] shrink-0" aria-hidden="true" />
                  <span>NEXT 24 HOURS — WATCH FOR</span>
                </div>
                <span className="font-mono text-[10px] text-[#8C93A0]">
                  {entry.watchCompleted ? 'CHECKED OFF' : 'PENDING'}
                </span>
              </div>

              <p
                className={`text-sm leading-relaxed ${
                  entry.watchCompleted ? 'text-[#8C93A0] line-through' : 'text-[#ECEAE4]'
                }`}
              >
                {activeAnalysis.tomorrow_watch_for}
              </p>

              <button
                type="button"
                aria-pressed={Boolean(entry.watchCompleted)}
                onClick={() => onToggleWatchCompleted(entry.id)}
                className={`min-h-[44px] w-full px-4 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                  entry.watchCompleted
                    ? 'border-[#D9383A]/50 bg-[#D9383A]/15 text-[#ECEAE4]'
                    : 'border-[#2B3242] bg-[#07080B] text-[#ECEAE4] hover:border-[#D9383A]/50'
                }`}
              >
                <CheckCircle2
                  className={`w-4 h-4 ${entry.watchCompleted ? 'text-[#D9383A]' : 'text-[#8C93A0]'}`}
                  aria-hidden="true"
                />
                <span>
                  {entry.watchCompleted ? 'Marked Noticed in Last 24h' : 'Mark 24h Watch Noticed'}
                </span>
              </button>
            </section>
          )}
        </>
      )}

      {/* 4. THE QUESTION YOU SKIPPED + FOLLOW-UP DRAWER */}
      {activeAnalysis.uncomfortable_question && (
        <section className="rounded-xl dossier-card p-5 space-y-4">
          <div className="space-y-2">
            <h3 className="font-mono text-[11px] tracking-wider text-[#D9383A]">
              THE QUESTION YOU SKIPPED
            </h3>
            <p className="font-serif italic text-2xl sm:text-[26px] leading-snug text-[#ECEAE4]">
              {activeAnalysis.uncomfortable_question}
            </p>
          </div>

          {activeAnalysis.next_thread_prompt && !isLocked('next_thread_prompt') ? (
            <button
              type="button"
              onClick={() => onOpenFollowUp(entry, activeAnalysis.next_thread_prompt)}
              className="min-h-[44px] w-full px-4 py-2.5 rounded-lg border border-[#D9383A]/45 bg-[#D9383A]/12 hover:bg-[#D9383A]/20 text-left flex items-center justify-between gap-3 transition-colors"
            >
              <span className="text-xs font-medium text-[#ECEAE4] leading-snug">
                {activeAnalysis.next_thread_prompt}
              </span>
              <span className="font-mono text-[11px] uppercase text-[#D9383A] inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                Answer
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </button>
          ) : isLocked('next_thread_prompt') ? (
            <button
              type="button"
              onClick={() => onUpgradeClick('next_thread_prompt', 'pro_annual')}
              className="min-h-[44px] w-full px-4 rounded-lg border border-[#2B3242] bg-[#07080B] hover:border-[#D9383A]/45 flex items-center justify-between gap-2 text-xs text-[#8C93A0] hover:text-[#ECEAE4] transition-colors"
            >
              <span>Unlock 2nd-turn follow-up drawer</span>
              <span className="font-mono text-[10px] font-semibold uppercase text-[#D9383A]">
                Pro
              </span>
            </button>
          ) : null}
        </section>
      )}

      {/* 5. STATIC ARCHETYPE AUDIO PLAYER (NO /api/score CALLS) */}
      <CaseScorePlayer
        primaryArchetype={activeAnalysis.primary_archetype}
        emotionalCharge={activeAnalysis.emotional_charge}
        isDucked={isRecordingVoice}
        userTier={userTier}
        onUpgradeClick={onUpgradeClick}
      />

      {/* 6. POST-FIRST-CASE-FILE LEAD CAPTURE */}
      {showLeadCapture && (
        <LeadCaptureCard
          archetype={activeAnalysis.primary_archetype}
          recommendedIntent="pro_annual"
          isSampleMode={isSampleMode}
          onSubmitted={onLeadSubmitted}
          onDismiss={onLeadDismissed}
        />
      )}

      {/* 7. SHAREABLE DOSSIER CARD (ALWAYS FREE — ORGANIC ACQUISITION) */}
      {activeAnalysis.shareable_card &&
        (activeAnalysis.shareable_card.headline || activeAnalysis.shareable_card.pull_quote) && (
          <section className="rounded-xl border border-dashed border-[#2B3242] bg-[#0A0C11] p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[#8C93A0]">
              <span className="text-[#D9383A] font-semibold">SHAREABLE DOSSIER</span>
              <span>{SUBTEXT_SHARE_URL}</span>
            </div>

            {activeAnalysis.shareable_card.headline && (
              <p className="font-serif text-2xl leading-snug text-[#ECEAE4]">
                {activeAnalysis.shareable_card.headline}
              </p>
            )}
            {activeAnalysis.shareable_card.pull_quote && (
              <p className="text-sm italic text-[#8C93A0]">
                &ldquo;{activeAnalysis.shareable_card.pull_quote}&rdquo;
              </p>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCardModal(true)}
                className="min-h-[44px] px-4 rounded-lg bg-[#D9383A] hover:bg-[#E24446] text-xs font-semibold text-[#ECEAE4] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Preview &amp; Export Card</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyShareText()}
                className="min-h-[44px] px-4 rounded-lg border border-[#2B3242] bg-[#0F1117] hover:bg-[#151923] text-xs font-medium text-[#ECEAE4] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                {copiedCard ? (
                  <Check className="w-3.5 h-3.5 text-[#D9383A]" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{copiedCard ? 'Copied' : 'Copy text'}</span>
              </button>
            </div>
          </section>
        )}

      {showCardModal && (
        <ShareCardModal
          entry={displayedEntry}
          entryNumber={entryNumber}
          totalLoopsCaught={totalLoopsCaught}
          overarchingQuestion={overarchingQuestion}
          onClose={() => setShowCardModal(false)}
        />
      )}
    </article>
  );
}
