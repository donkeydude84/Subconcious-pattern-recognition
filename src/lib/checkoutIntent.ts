import type { CheckoutIntent, UserTier } from '../types/analysis.ts';

export interface CheckoutPlanMeta {
  intent: CheckoutIntent;
  label: string;
  priceLabel: string;
  cadenceLabel: string;
  badge?: string;
  summary: string;
  ctaLabel: string;
  checkoutEnvUrl?: string;
}

export interface CheckoutIntentEvent {
  intent: CheckoutIntent;
  triggerSource: string;
  tierAtTrigger: UserTier;
  action?: 'open' | 'select' | 'checkout_cta';
  timestamp: string;
}

const STORAGE_KEY = 'subtext_checkout_intents_v1';
const MAX_HISTORY = 50;

const metaEnv =
  typeof import.meta !== 'undefined' && 'env' in import.meta
    ? (import.meta as { env?: Record<string, string | undefined> }).env ?? {}
    : {};

export const CHECKOUT_PLANS: Record<CheckoutIntent, CheckoutPlanMeta> = {
  pro_annual: {
    intent: 'pro_annual',
    label: 'Pro Annual',
    priceLabel: '$119/yr',
    cadenceLabel: '$9.92/mo billed annually',
    badge: 'BEST VALUE · SAVE 34%',
    summary: 'Full dossiers, verbatim receipts, 20-entry memory, 5m audio & Arc Synthesis.',
    ctaLabel: 'Continue · $119/yr',
    checkoutEnvUrl: metaEnv.VITE_CHECKOUT_URL_PRO_ANNUAL,
  },
  pro_monthly: {
    intent: 'pro_monthly',
    label: 'Pro Monthly',
    priceLabel: '$14.99/mo',
    cadenceLabel: 'Cancel anytime',
    summary: 'Full Pro access month-to-month with expanded rate limits and 5m audio.',
    ctaLabel: 'Continue · $14.99/mo',
    checkoutEnvUrl: metaEnv.VITE_CHECKOUT_URL_PRO_MONTHLY,
  },
  deep_audit_29: {
    intent: 'deep_audit_29',
    label: 'Deep Audit',
    priceLabel: '$29',
    cadenceLabel: 'One-time · No subscription',
    summary: 'Single 30-entry Longitudinal Arc Synthesis across your full local ledger.',
    ctaLabel: 'Unlock Deep Audit · $29',
    checkoutEnvUrl: metaEnv.VITE_CHECKOUT_URL_DEEP_AUDIT,
  },
};

export const CHECKOUT_PLAN_ORDER: CheckoutIntent[] = [
  'pro_annual',
  'pro_monthly',
  'deep_audit_29',
];

export function resolveDefaultCheckoutIntent(triggerSource: string): CheckoutIntent {
  switch (triggerSource) {
    case 'arc_synthesis':
    case 'deep_audit':
      return 'deep_audit_29';
    case 'payload_limit':
      return 'pro_monthly';
    case 'contradiction_receipt':
    case 'hidden_subtext_vault':
    case 'next_thread_prompt':
    case 'case_score_player':
    case 'rate_limit':
    case 'header':
    default:
      return 'pro_annual';
  }
}

function hasLocalStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function getCheckoutIntentHistory(): CheckoutIntentEvent[] {
  if (!hasLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is CheckoutIntentEvent => {
        if (!item || typeof item !== 'object') return false;
        const rec = item as Record<string, unknown>;
        return (
          (rec.intent === 'pro_monthly' ||
            rec.intent === 'pro_annual' ||
            rec.intent === 'deep_audit_29') &&
          typeof rec.triggerSource === 'string' &&
          typeof rec.timestamp === 'string'
        );
      })
      .slice(-MAX_HISTORY);
  } catch {
    return [];
  }
}

export function getLastCheckoutIntent(): CheckoutIntentEvent | null {
  const history = getCheckoutIntentHistory();
  return history.at(-1) ?? null;
}

export function recordCheckoutIntent(
  intent: CheckoutIntent,
  triggerSource: string,
  tierAtTrigger: UserTier,
  action: CheckoutIntentEvent['action'] = 'open'
): CheckoutIntentEvent {
  const event: CheckoutIntentEvent = {
    intent,
    triggerSource: triggerSource.trim().slice(0, 64) || 'unknown',
    tierAtTrigger: tierAtTrigger === 'pro' ? 'pro' : 'free',
    action,
    timestamp: new Date().toISOString(),
  };

  if (hasLocalStorage()) {
    try {
      const next = [...getCheckoutIntentHistory(), event].slice(-MAX_HISTORY);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors for analytics events
    }
  }
  return event;
}
