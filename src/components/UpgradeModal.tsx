import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Lock, Sparkles, X } from 'lucide-react';
import type { CheckoutIntent, UserTier } from '../types/analysis.ts';
import { CHECKOUT_PLANS, CHECKOUT_PLAN_ORDER } from '../lib/checkoutIntent.ts';
import { SubtextApiError, postBillingCheckout } from '../services/api.ts';
import type { PlanState } from '../utils/storage.ts';

interface UpgradeModalProps {
  triggerSource: string;
  initialIntent: CheckoutIntent;
  planState: PlanState;
  userTier: UserTier;
  entryCount?: number;
  authUid?: string | null;
  authEmail?: string | null;
  devTierHeadersEnabled: boolean;
  onSelectPlanState: (next: PlanState) => void;
  onTrackCheckoutIntent: (
    intent: CheckoutIntent,
    action: 'select' | 'checkout_cta'
  ) => void;
  onClose: () => void;
}

const DEFAULT_TRIGGER_COPY = {
  eyebrow: 'UPGRADE SHEET',
  title: 'Unlock the full Subtext desk.',
  detail:
    'Server-authoritative entitlements protect every tier. Crisis guidance is always free and un-gated.',
};

const TRIGGER_COPY: Record<string, { eyebrow: string; title: string; detail: string }> = {
  contradiction_receipt: {
    eyebrow: 'CONTRADICTION RECEIPT · PRO',
    title: 'Unlock verbatim tension receipts.',
    detail:
      'Side-by-side Exhibit A vs. Exhibit B quotes pulled from your exact wording are stripped server-side on the Free tier.',
  },
  hidden_subtext_vault: {
    eyebrow: 'CLASSIFIED SUBTEXT VAULT · PRO',
    title: 'Open the full forensic dossier.',
    detail:
      'Read hidden subtext, vocal/text cues, cross-entry loop links, and the 24-hour behavioral watch cue.',
  },
  next_thread_prompt: {
    eyebrow: '2ND-TURN INTERROGATION · PRO',
    title: 'Continue the thread directly.',
    detail:
      'Answer the skipped question inside a linked second-turn drawer tracked against your parent case.',
  },
  case_score_player: {
    eyebrow: 'STATIC ARCHETYPE AUDIO · PRO',
    title: 'Expand your archetype desk.',
    detail:
      'Standard accounts use static archetype audio fallbacks. Upgrade to unlock full dossiers and expanded readings.',
  },
  arc_synthesis: {
    eyebrow: 'LONGITUDINAL ARC SYNTHESIS',
    title: 'Connect loops across your archive.',
    detail:
      'Choose a one-time $29 Deep Audit (unlocked at Entry #10, powered by gemini-4-carbon) or Pro ($14.99/mo or $119/yr).',
  },
  deep_audit_entry_10: {
    eyebrow: 'ENTRY #10 · DEEP PATTERN AUDIT',
    title: 'Unlock your 10-entry Deep Pattern Audit.',
    detail:
      'One-time $29 synthesis across up to 30 compact Ledger Records powered by gemini-4-carbon.',
  },
  payload_limit: {
    eyebrow: 'PAYLOAD LIMIT REACHED',
    title: 'Record longer, analyze deeper.',
    detail:
      'Free voice entries cap at ~60 seconds (1.5 MB). Pro expands audio capture to 5 minutes (10 MB).',
  },
  rate_limit: {
    eyebrow: 'FREE LIMIT REACHED',
    title: 'Remove the anonymous daily cap.',
    detail:
      'Free anonymous reads cap at 3/day per IP. Sign in with Google or upgrade to Pro for expanded readings.',
  },
  header: DEFAULT_TRIGGER_COPY,
};

export default function UpgradeModal({
  triggerSource,
  initialIntent,
  planState,
  entryCount = 0,
  authUid = null,
  authEmail = null,
  devTierHeadersEnabled,
  onSelectPlanState,
  onTrackCheckoutIntent,
  onClose,
}: UpgradeModalProps) {
  const [selectedIntent, setSelectedIntent] = useState<CheckoutIntent>(initialIntent);
  const [checkoutNote, setCheckoutNote] = useState<string | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  useEffect(() => {
    setSelectedIntent(initialIntent);
    setCheckoutNote(null);
  }, [initialIntent, triggerSource]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  const copy = TRIGGER_COPY[triggerSource] ?? DEFAULT_TRIGGER_COPY;
  const activePlan = CHECKOUT_PLANS[selectedIntent];

  function handleSelectIntent(intent: CheckoutIntent) {
    setSelectedIntent(intent);
    setCheckoutNote(null);
    onTrackCheckoutIntent(intent, 'select');
  }

  async function handleCheckoutCta() {
    if (checkoutBusy) return;
    onTrackCheckoutIntent(selectedIntent, 'checkout_cta');
    if (activePlan.checkoutEnvUrl) {
      window.open(activePlan.checkoutEnvUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    setCheckoutBusy(true);
    setCheckoutNote(null);
    try {
      const res = await postBillingCheckout({
        intent: selectedIntent,
        entryCount,
        email: authEmail,
        uid: authUid,
      });
      if (res.mode === 'stripe' && res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      setCheckoutNote(res.message);
    } catch (err) {
      if (err instanceof SubtextApiError) {
        setCheckoutNote(err.message);
      } else {
        setCheckoutNote(
          `Checkout intent recorded: ${activePlan.label} (${activePlan.priceLabel}, id="${selectedIntent}").`
        );
      }
    } finally {
      setCheckoutBusy(false);
    }
  }

  const presets: Array<{ label: string; desc: string; state: PlanState }> = [
    {
      label: 'Pro',
      desc: 'Full dossier, 5m audio, 20-entry memory, Arc Synthesis',
      state: {
        tier: 'pro',
        firstCaseUnlocked: true,
        firstCaseCompleted: false,
        deepAuditCredit: false,
      },
    },
    {
      label: 'Free (Gated)',
      desc: '60s audio, blurred receipt/vault, 6 readings/15m',
      state: {
        tier: 'free',
        firstCaseUnlocked: false,
        firstCaseCompleted: true,
        deepAuditCredit: false,
      },
    },
    {
      label: 'Free + First Case File',
      desc: 'Day-1 hook: full dossier & up to 3-entry synthesis',
      state: {
        tier: 'free',
        firstCaseUnlocked: true,
        firstCaseCompleted: false,
        deepAuditCredit: false,
      },
    },
    {
      label: 'Free + $29 Deep Audit',
      desc: 'Free daily entries + one-time 30-entry Arc Synthesis credit',
      state: {
        tier: 'free',
        firstCaseUnlocked: false,
        firstCaseCompleted: true,
        deepAuditCredit: true,
      },
    },
  ];

  const isPresetActive = (p: PlanState) => {
    if (p.tier === 'pro') return planState.tier === 'pro';
    if (p.deepAuditCredit) return planState.tier === 'free' && planState.deepAuditCredit;
    if (p.firstCaseUnlocked && !p.firstCaseCompleted) {
      return (
        planState.tier === 'free' &&
        !planState.deepAuditCredit &&
        planState.firstCaseUnlocked &&
        !planState.firstCaseCompleted
      );
    }
    return (
      planState.tier === 'free' &&
      !planState.deepAuditCredit &&
      (!planState.firstCaseUnlocked || planState.firstCaseCompleted)
    );
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040507]/85 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[92dvh] overflow-y-auto subtext-scroll rounded-2xl dossier-card p-5 sm:p-6 space-y-5 dossier-enter">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <p className="font-mono text-[10px] tracking-widest text-[#D9383A] inline-flex items-center gap-1.5">
              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{copy.eyebrow}</span>
            </p>
            <h2
              id="upgrade-modal-title"
              className="font-serif text-3xl leading-tight text-[#ECEAE4]"
            >
              {copy.title}
            </h2>
            <p className="text-xs leading-relaxed text-[#8C93A0]">{copy.detail}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade sheet"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-lg text-[#8C93A0] hover:text-[#ECEAE4] hover:bg-[#151923] transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* 3 Selectable Monetization Plans */}
        <div role="radiogroup" aria-label="Choose a Subtext plan" className="space-y-2.5">
          {CHECKOUT_PLAN_ORDER.map((intentKey) => {
            const plan = CHECKOUT_PLANS[intentKey];
            const selected = selectedIntent === intentKey;
            return (
              <button
                key={intentKey}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => handleSelectIntent(intentKey)}
                className={`w-full min-h-[44px] p-4 rounded-xl border text-left transition-colors ${
                  selected
                    ? 'border-[#D9383A] bg-[#160D0E]'
                    : 'border-[#1E232E] bg-[#07080B] hover:border-[#2B3242]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#ECEAE4]">
                        {plan.label}
                      </span>
                      {plan.badge && (
                        <span className="rounded bg-[#D9383A]/20 border border-[#D9383A]/45 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#ECEAE4]">
                          {plan.badge}
                        </span>
                      )}
                      {intentKey === 'deep_audit_29' && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold border ${
                            entryCount >= 10
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : 'bg-[#0F1117] border-[#2B3242] text-[#8C93A0]'
                          }`}
                        >
                          {entryCount >= 10 ? 'ENTRY #10 UNLOCKED' : `ENTRY ${entryCount}/10`}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#8C93A0] leading-snug">{plan.summary}</p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#ECEAE4] block">
                      {plan.priceLabel}
                    </span>
                    <span className="font-mono text-[10px] text-[#8C93A0] block">
                      {plan.cadenceLabel}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Included highlights */}
        <div className="rounded-xl bg-[#07080B] border border-[#1E232E] p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#C7C3BA]">
          {[
            'Verbatim Contradiction Receipts',
            'Hidden subtext & 24h Watch check-offs',
            '20-entry memory & 2nd-turn threads',
            'Crisis support always free & un-gated',
          ].map((item) => (
            <div key={item} className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-[#D9383A] shrink-0" aria-hidden="true" />
              <span>{item}</span>
            </div>
          ))}
        </div>

        {/* Primary Checkout CTA */}
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={checkoutBusy}
            onClick={() => void handleCheckoutCta()}
            className="min-h-[44px] w-full rounded-xl bg-[#D9383A] hover:bg-[#E24446] text-xs font-semibold text-[#ECEAE4] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{checkoutBusy ? 'Preparing Checkout...' : activePlan.ctaLabel}</span>
          </button>

          <p className="text-center font-mono text-[10px] text-[#8C93A0]">
            checkoutIntent: <span className="text-[#ECEAE4]">{selectedIntent}</span> · trigger:{' '}
            <span className="text-[#ECEAE4]">{triggerSource}</span>
          </p>

          {checkoutNote && (
            <div
              role="status"
              className="rounded-lg border border-[#D9383A]/40 bg-[#D9383A]/10 p-3 text-xs leading-relaxed text-[#ECEAE4]"
            >
              {checkoutNote}
            </div>
          )}
        </div>

        {/* Interactive Dev Entitlement Simulator (shown only when ALLOW_DEV_TIER_HEADER=true) */}
        {devTierHeadersEnabled && (
          <div className="pt-3 border-t border-[#1E232E] space-y-2.5">
            <p className="font-mono text-[10px] tracking-wider text-[#8C93A0]">
              LOCAL DEV ENTITLEMENT SIMULATOR (x-dev-* HEADERS)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {presets.map((preset) => {
                const active = isPresetActive(preset.state);
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      onSelectPlanState(preset.state);
                      onClose();
                    }}
                    className={`min-h-[44px] p-3 rounded-lg border text-left transition-colors ${
                      active
                        ? 'border-[#D9383A] bg-[#D9383A]/12 text-[#ECEAE4]'
                        : 'border-[#1E232E] bg-[#07080B] hover:border-[#2B3242] text-[#ECEAE4]'
                    }`}
                  >
                    <span className="font-mono text-[11px] font-semibold block">
                      {preset.label} {active ? '· ACTIVE' : ''}
                    </span>
                    <span className="text-[11px] text-[#8C93A0] block mt-0.5 leading-snug">
                      {preset.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-lg border border-[#1E232E] text-xs font-medium text-[#8C93A0] hover:text-[#ECEAE4] hover:bg-[#151923] transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
