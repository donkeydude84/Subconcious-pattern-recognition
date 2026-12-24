import { useState } from 'react';
import { ArrowLeft, Image as ImageIcon, Loader2, RefreshCw } from 'lucide-react';
import type { LedgerSynthesisResult, StoredEntry } from '../types/analysis.ts';
import { formatEntryDate } from '../utils/export.ts';
import ShareCardModal from './ShareCardModal.tsx';

interface SynthesisViewProps {
  synthesis: LedgerSynthesisResult;
  allEntries: StoredEntry[];
  isSynthesizing: boolean;
  onResynthesize: () => void;
  onSelectEntry: (id: string) => void;
  onBack: () => void;
  errorMessage?: string | null;
}

export default function SynthesisView({
  synthesis,
  allEntries,
  isSynthesizing,
  onResynthesize,
  onSelectEntry,
  onBack,
  errorMessage,
}: SynthesisViewProps) {
  const [showExportModal, setShowExportModal] = useState(false);

  function resolveEntryLabel(id: string): { number: string; title: string } | null {
    const idx = allEntries.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    const found = allEntries[idx];
    if (!found) return null;
    const entryNumber = String(allEntries.length - idx).padStart(2, '0');
    return { number: entryNumber, title: found.analysis.entry_title };
  }

  const featuredEntry = allEntries.find((e) => !e.analysis.crisis_flag) ?? allEntries[0] ?? null;
  const totalLoops = allEntries.reduce((sum, e) => sum + e.analysis.loops_caught_delta, 0);

  return (
    <article className="space-y-5 pb-6 dossier-enter">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] -ml-2 px-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#8C93A0] hover:text-[#ECEAE4] transition-colors"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Back to Case File</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {featuredEntry && (
            <button
              type="button"
              onClick={() => setShowExportModal(true)}
              className="min-h-[44px] px-3.5 rounded-lg bg-[#D9383A] hover:bg-[#E24446] text-xs font-semibold text-[#ECEAE4] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Export Arc Dossier</span>
            </button>
          )}
          <button
            type="button"
            onClick={onResynthesize}
            disabled={isSynthesizing}
            className="min-h-[44px] px-3 rounded-lg border border-[#1E232E] bg-[#0F1117] hover:bg-[#151923] font-mono text-[11px] text-[#ECEAE4] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {isSynthesizing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D9383A]" aria-hidden="true" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isSynthesizing ? 'Updating...' : 'Re-synthesize'}</span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-[#4A2022] bg-[#190D0E] p-3.5 text-xs text-[#F2A0A2]"
        >
          {errorMessage}
        </div>
      )}

      {/* Header */}
      <header className="rounded-xl dossier-card p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-[#8C93A0]">
          <span className="text-[#D9383A]">LONGITUDINAL ARC</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{synthesis.entries_analyzed} ENTRIES</span>
          <span aria-hidden="true">·</span>
          <span className="uppercase">{synthesis.voice_mode_applied}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{formatEntryDate(synthesis.generated_at)}</span>
        </div>

        <h2 className="font-serif text-3xl sm:text-[36px] leading-[1.1] tracking-tight text-[#ECEAE4] [text-wrap:balance]">
          {synthesis.arc_title}
        </h2>
        <p className="text-xs text-[#8C93A0]">
          Cross-entry literary hypothesis compiled strictly from compact ledger records.
        </p>
      </header>

      {/* Dominant Loops */}
      {synthesis.dominant_loops.length > 0 && (
        <section className="rounded-xl dossier-card p-5 sm:p-6 space-y-4">
          <h3 className="font-mono text-[11px] tracking-wider text-[#8C93A0]">DOMINANT LOOPS</h3>
          <div className="space-y-4">
            {synthesis.dominant_loops.map((loop, idx) => (
              <div
                key={`${loop.motif}-${idx}`}
                className={idx > 0 ? 'pt-4 border-t border-[#1E232E] space-y-2' : 'space-y-2'}
              >
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-[11px] tabular-nums text-[#D9383A] shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <h4 className="font-mono text-xs uppercase tracking-wider text-[#ECEAE4]">
                    {loop.motif}
                  </h4>
                </div>
                <p className="text-sm leading-relaxed text-[#D8D5CE] pl-6">{loop.summary}</p>
                {loop.entry_ids.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pl-6 pt-1">
                    {loop.entry_ids.map((id) => {
                      const info = resolveEntryLabel(id);
                      if (!info) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSelectEntry(id)}
                          className="min-h-[44px] px-3 rounded-md border border-[#1E232E] bg-[#07080B] hover:border-[#D9383A]/50 font-mono text-[10px] text-[#8C93A0] hover:text-[#ECEAE4] transition-colors"
                        >
                          CASE #{info.number} · {info.title}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Defense Shift & Blind-Spot Hypothesis */}
      {(synthesis.defense_shift || synthesis.blind_spot_hypothesis) && (
        <section className="rounded-xl dossier-card p-5 sm:p-6 space-y-5">
          {synthesis.defense_shift && (
            <div className="space-y-1.5">
              <h3 className="font-mono text-[11px] tracking-wider text-[#8C93A0]">
                DEFENSE SHIFT UNDER CHARGE
              </h3>
              <p className="text-[15px] leading-relaxed text-[#ECEAE4]">
                {synthesis.defense_shift}
              </p>
            </div>
          )}

          {synthesis.blind_spot_hypothesis && (
            <div className="border-l-2 border-[#D9383A] pl-4 space-y-1.5">
              <h3 className="font-mono text-[11px] tracking-wider text-[#D9383A]">
                BLIND-SPOT HYPOTHESIS
              </h3>
              <p className="text-[15px] leading-relaxed text-[#ECEAE4]">
                {synthesis.blind_spot_hypothesis}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Overarching Question */}
      {synthesis.overarching_question && (
        <section className="rounded-xl dossier-card p-5 sm:p-6 space-y-2">
          <h3 className="font-mono text-[11px] tracking-wider text-[#D9383A]">
            OVERARCHING QUESTION
          </h3>
          <p className="font-serif italic text-2xl sm:text-[26px] leading-snug text-[#ECEAE4] [text-wrap:balance]">
            {synthesis.overarching_question}
          </p>
        </section>
      )}

      {showExportModal && featuredEntry && (
        <ShareCardModal
          entry={featuredEntry}
          totalLoopsCaught={totalLoops}
          overarchingQuestion={synthesis.overarching_question}
          onClose={() => setShowExportModal(false)}
        />
      )}
    </article>
  );
}
