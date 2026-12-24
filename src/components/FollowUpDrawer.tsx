import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, Loader2, X } from 'lucide-react';
import type { StoredEntry } from '../types/analysis.ts';

interface FollowUpDrawerProps {
  parentEntry: StoredEntry;
  prompt: string;
  isSubmitting: boolean;
  isSampleMode: boolean;
  onSubmitFollowUp: (text: string, parentEntryId: string, prompt: string) => Promise<boolean>;
  onClose: () => void;
}

export default function FollowUpDrawer({
  parentEntry,
  prompt,
  isSubmitting,
  isSampleMode,
  onSubmitFollowUp,
  onClose,
}: FollowUpDrawerProps) {
  const [draft, setDraft] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  async function handleSubmit() {
    const trimmed = draft.trim();
    if (!trimmed) {
      setLocalError('Write at least one sentence to file this follow-up.');
      return;
    }
    setLocalError(null);
    if (isSampleMode) {
      setLocalError(
        'Sample Case mode is read-only. Exit Sample Mode to run a live linked 2nd-turn entry.'
      );
      return;
    }
    const ok = await onSubmitFollowUp(trimmed, parentEntry.id, prompt);
    if (ok) {
      setDraft('');
      onClose();
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="followup-drawer-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#040507]/80 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-t-2xl border-t border-x border-[#2B3242] bg-[#0B0D12] p-5 sm:p-6 space-y-4 max-h-[88dvh] overflow-y-auto subtext-scroll dossier-enter">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="font-mono text-[10px] tracking-widest text-[#D9383A]">
              2ND-TURN INTERROGATION · LINKED TO {parentEntry.analysis.entry_title.toUpperCase().slice(0, 32)}
            </p>
            <h2
              id="followup-drawer-title"
              className="font-serif text-2xl sm:text-[26px] leading-snug text-[#ECEAE4]"
            >
              {prompt}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close follow-up drawer"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-lg text-[#8C93A0] hover:text-[#ECEAE4] hover:bg-[#151923] transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {parentEntry.analysis.uncomfortable_question && (
          <div className="rounded-xl bg-[#07080B] border border-[#1E232E] px-4 py-3 text-xs text-[#8C93A0]">
            <span className="font-mono text-[10px] text-[#8C93A0] block mb-1">
              PARENT QUESTION
            </span>
            <span className="italic text-[#E3E0D8]">
              &ldquo;{parentEntry.analysis.uncomfortable_question}&rdquo;
            </span>
          </div>
        )}

        <div className="space-y-2">
          <label
            htmlFor="followup-textarea"
            className="font-mono text-[10px] tracking-wider text-[#8C93A0] block"
          >
            YOUR DIRECT RESPONSE
          </label>
          <textarea
            id="followup-textarea"
            rows={4}
            autoFocus
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder="Skip the caveat. Write the plain version..."
            className="w-full p-3.5 rounded-xl border border-[#2B3242] bg-[#07080B] text-sm leading-relaxed text-[#ECEAE4] placeholder:text-[#5B6270] focus:outline-none focus:border-[#D9383A] resize-y"
          />
        </div>

        {localError && (
          <p role="alert" className="text-xs text-[#F2A0A2]">
            {localError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-lg border border-[#1E232E] text-xs font-medium text-[#8C93A0] hover:text-[#ECEAE4] hover:bg-[#151923] transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={isSubmitting || !draft.trim()}
            onClick={() => void handleSubmit()}
            className="min-h-[44px] px-5 rounded-lg bg-[#D9383A] hover:bg-[#E24446] text-xs font-semibold text-[#ECEAE4] inline-flex items-center gap-2 transition-colors disabled:opacity-45"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{isSubmitting ? 'Analyzing...' : 'Submit Linked Follow-Up'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
