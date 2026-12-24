import { useState, type FormEvent } from 'react';
import { Check, Loader2, Mail, X } from 'lucide-react';
import type { CheckoutIntent, PrimaryArchetype } from '../types/analysis.ts';
import { postLeadCapture, SubtextApiError } from '../services/api.ts';

interface LeadCaptureCardProps {
  archetype: PrimaryArchetype | string | null | undefined;
  recommendedIntent?: CheckoutIntent;
  isSampleMode?: boolean;
  onSubmitted: (weeklyBriefingOptIn: boolean) => void;
  onDismiss: () => void;
}

const EMAIL_CHECK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function LeadCaptureCard({
  archetype,
  recommendedIntent = 'pro_annual',
  isSampleMode = false,
  onSubmitted,
  onDismiss,
}: LeadCaptureCardProps) {
  const [email, setEmail] = useState('');
  const [weeklyOptIn, setWeeklyOptIn] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!EMAIL_CHECK.test(trimmed)) {
      setError('Enter a valid email address.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const res = await postLeadCapture({
        email: trimmed,
        archetype: archetype || 'THE MIRROR',
        source: isSampleMode ? 'sample_first_case' : 'post_first_case',
        checkoutIntent: recommendedIntent,
        weeklyBriefingOptIn: weeklyOptIn,
      });
      setSuccessMsg(res.message);
      onSubmitted(weeklyOptIn);
    } catch (err) {
      if (err instanceof SubtextApiError) {
        setError(err.message);
      } else {
        setError('Could not save your email right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section
      aria-label="Save your First Case briefing"
      className="rounded-xl border border-[#2B3242] bg-[#0B0D12] p-5 space-y-3.5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-mono text-[10px] tracking-widest text-[#D9383A] inline-flex items-center gap-1.5">
            <Mail className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>POST-FIRST-CASE BRIEFING</span>
          </p>
          <h3 className="font-serif text-2xl leading-tight text-[#ECEAE4]">
            Save your archetype note &amp; unlock prompts.
          </h3>
          <p className="text-xs leading-relaxed text-[#8C93A0]">
            Get one restrained weekly blind-spot prompt and early access pricing. Journal text stays on your device and is never emailed.
          </p>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss briefing email card"
          className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-lg text-[#8C93A0] hover:text-[#ECEAE4] hover:bg-[#151923] transition-colors shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {successMsg ? (
        <div className="rounded-lg border border-[#D9383A]/40 bg-[#D9383A]/10 px-4 py-3 flex items-center gap-2 text-xs text-[#ECEAE4]">
          <Check className="w-4 h-4 text-[#D9383A] shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              placeholder="you@domain.com"
              aria-label="Email address for briefing"
              className="flex-1 min-h-[44px] px-3.5 rounded-lg border border-[#2B3242] bg-[#07080B] text-sm text-[#ECEAE4] placeholder:text-[#5B6270] focus:outline-none focus:border-[#D9383A]"
            />
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] px-5 rounded-lg bg-[#ECEAE4] hover:opacity-90 text-xs font-semibold text-[#07080B] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-opacity disabled:opacity-50"
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              <span>Save Briefing</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="min-h-[44px] inline-flex items-center gap-2 text-xs text-[#8C93A0] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={weeklyOptIn}
                onChange={(e) => setWeeklyOptIn(e.target.checked)}
                className="w-4 h-4 accent-[#D9383A] rounded"
              />
              <span>Send weekly blind-spot prompt</span>
            </label>

            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[44px] px-3 text-xs font-medium text-[#8C93A0] hover:text-[#ECEAE4] transition-colors"
            >
              Not now
            </button>
          </div>

          {error && (
            <p role="alert" className="text-xs text-[#F2A0A2]">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
