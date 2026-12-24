import type {
  AnalysisResult,
  AnalyzeRequestPayload,
  CheckoutIntent,
  CompactLedgerEntry,
  HealthStatus,
  LedgerSynthesisResult,
  UserTier,
  VoiceMode,
} from '../types/analysis.ts';
import { getOrCreateSessionId } from '../utils/storage.ts';

export class SubtextApiError extends Error {
  status: number;
  code: string;
  upgradeRequired: boolean;
  retryable: boolean;
  recommendedIntent?: CheckoutIntent;
  retryAfterSec?: number;

  constructor(
    message: string,
    status: number,
    code = 'UNKNOWN',
    upgradeRequired = false,
    retryable = false,
    recommendedIntent?: CheckoutIntent,
    retryAfterSec?: number
  ) {
    super(message);
    this.name = 'SubtextApiError';
    this.status = status;
    this.code = code;
    this.upgradeRequired = upgradeRequired;
    this.retryable = retryable;
    this.recommendedIntent = recommendedIntent;
    this.retryAfterSec = retryAfterSec;
  }
}

export interface DevEntitlementHeaders {
  tier: UserTier;
  firstCaseFile?: boolean;
  deepAuditCredit?: boolean;
}

function parseRecommendedIntent(raw: unknown): CheckoutIntent | undefined {
  if (raw === 'pro_monthly' || raw === 'pro_annual' || raw === 'deep_audit_29') {
    return raw;
  }
  return undefined;
}

function buildHeaders(devHeaders?: DevEntitlementHeaders): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-subtext-session': getOrCreateSessionId(),
  };
  if (devHeaders) {
    headers['x-dev-tier'] = devHeaders.tier;
    headers['x-dev-first-case'] = String(Boolean(devHeaders.firstCaseFile));
    headers['x-dev-deep-audit'] = String(Boolean(devHeaders.deepAuditCredit));
  }
  return headers;
}

export async function postAnalyzeEntry(
  payload: Omit<AnalyzeRequestPayload, 'userTier'>,
  options?: { signal?: AbortSignal; devHeaders?: DevEntitlementHeaders }
): Promise<AnalysisResult> {
  const res = await fetch('/api/analyze', {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(options?.devHeaders),
    body: JSON.stringify(payload),
    signal: options?.signal,
  });

  const data = (await res.json().catch(() => ({}))) as Partial<AnalysisResult> & {
    error?: string;
    code?: string;
    upgradeRequired?: boolean;
    retryable?: boolean;
    recommendedIntent?: unknown;
    retryAfterSec?: unknown;
  };
  if (!res.ok) {
    throw new SubtextApiError(
      data.error || 'Failed to analyze entry.',
      res.status,
      data.code,
      Boolean(data.upgradeRequired),
      Boolean(data.retryable),
      parseRecommendedIntent(data.recommendedIntent),
      typeof data.retryAfterSec === 'number' ? data.retryAfterSec : undefined
    );
  }
  return data as AnalysisResult;
}

export async function postSynthesizeLedger(
  payload: {
    entries: CompactLedgerEntry[];
    voiceMode: VoiceMode;
    requestFirstCaseFile?: boolean;
    requestDeepAudit?: boolean;
  },
  options?: { signal?: AbortSignal; devHeaders?: DevEntitlementHeaders }
): Promise<LedgerSynthesisResult> {
  const res = await fetch('/api/synthesize', {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(options?.devHeaders),
    body: JSON.stringify(payload),
    signal: options?.signal,
  });

  const data = (await res.json().catch(() => ({}))) as Partial<LedgerSynthesisResult> & {
    error?: string;
    code?: string;
    upgradeRequired?: boolean;
    retryable?: boolean;
    recommendedIntent?: unknown;
    retryAfterSec?: unknown;
  };
  if (!res.ok) {
    throw new SubtextApiError(
      data.error || 'Failed to synthesize ledger arc.',
      res.status,
      data.code,
      Boolean(data.upgradeRequired),
      Boolean(data.retryable),
      parseRecommendedIntent(data.recommendedIntent),
      typeof data.retryAfterSec === 'number' ? data.retryAfterSec : undefined
    );
  }
  return data as LedgerSynthesisResult;
}

export async function postLeadCapture(payload: {
  email: string;
  archetype?: string;
  source: string;
  checkoutIntent?: CheckoutIntent;
  weeklyBriefingOptIn?: boolean;
}): Promise<{ ok: boolean; recorded: boolean; message: string }> {
  const res = await fetch('/api/leads', {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(),
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    recorded?: boolean;
    message?: string;
    error?: string;
    code?: string;
    retryable?: boolean;
    retryAfterSec?: number;
  };

  if (!res.ok) {
    throw new SubtextApiError(
      data.error || 'Unable to save briefing email right now.',
      res.status,
      data.code,
      false,
      Boolean(data.retryable),
      undefined,
      typeof data.retryAfterSec === 'number' ? data.retryAfterSec : undefined
    );
  }

  return {
    ok: Boolean(data.ok),
    recorded: Boolean(data.recorded),
    message: data.message || 'Briefing saved. You can unsubscribe anytime.',
  };
}

export async function fetchHealth(): Promise<HealthStatus | null> {
  try {
    const res = await fetch('/api/health', { credentials: 'same-origin' });
    if (!res.ok) return null;
    const data = (await res.json()) as HealthStatus;
    return typeof data?.ok === 'boolean' ? data : null;
  } catch {
    return null;
  }
}
