import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import {
  PayloadLimitError,
  TierGateError,
  analyzeEntry,
  extractErrorStatus,
  runDeepAudit,
  sanitizePreviousEntries,
  synthesizeLedger,
} from '../analyzer.ts';
import {
  buildDeterministicCrisisResult,
  detectCrisisKeywords,
} from '../crisisCheck.ts';
import {
  createTieredRateLimiter,
  getClientIp,
  resolveAuthUserId,
  resolveSessionId,
} from '../middleware/rateLimit.ts';
import { getArchetypeAsset } from '../../src/lib/archetypeAssets.ts';
import type {
  AnalyzeRequestPayload,
  CheckoutIntent,
  CompactLedgerEntry,
  SynthesisAccessMode,
  UserTier,
  VoiceMode,
} from '../../src/types/analysis.ts';

export const analysisRouter = Router();

export interface UserEntitlement {
  tier: UserTier;
  canUseFirstCaseFile: boolean;
  hasDeepAuditCredit: boolean;
}

const REQUEST_TIMEOUT_MS = 60_000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const VALID_CHECKOUT_INTENTS = new Set<CheckoutIntent>([
  'pro_monthly',
  'pro_annual',
  'deep_audit_29',
]);
const MAX_LEADS = 500;

interface LeadRecord {
  emailHash: string;
  archetype: string;
  source: string;
  checkoutIntent?: CheckoutIntent;
  weeklyBriefingOptIn: boolean;
  createdAt: string;
}

const recordedLeads = new Map<string, LeadRecord>();
const rateLimiter = createTieredRateLimiter();

function stripDataPrefix(input: string): string {
  const commaIdx = input.indexOf(',');
  if (input.startsWith('data:') && commaIdx !== -1) {
    return input.slice(commaIdx + 1).trim();
  }
  return input.trim();
}

function looksLikeBase64(input: string): boolean {
  const trimmed = stripDataPrefix(input).replace(/\s+/g, '');
  if (trimmed.length < 16) return false;
  return /^[A-Za-z0-9+/=_-]+$/.test(trimmed);
}

/**
 * Replace this stub with your real auth/billing lookup (e.g., Stripe/PayPal DB record).
 * Never trust `req.body.userTier` in production.
 * For local testing on localhost:3000, set ALLOW_DEV_TIER_HEADER=true in .env.local
 * and send header `x-dev-tier: pro` or `x-dev-tier: free`.
 */
export async function resolveUserEntitlement(req: Request): Promise<UserEntitlement> {
  if (
    process.env.NODE_ENV !== 'production' &&
    process.env.ALLOW_DEV_TIER_HEADER === 'true'
  ) {
    const devTier = req.header('x-dev-tier');
    const devFirstCase = req.header('x-dev-first-case') === 'true';
    const devAudit = req.header('x-dev-deep-audit') === 'true';
    return {
      tier: devTier === 'pro' ? 'pro' : 'free',
      canUseFirstCaseFile: devFirstCase,
      hasDeepAuditCredit: devAudit,
    };
  }

  // Production default until auth/billing middleware attaches req.user
  const authUser = (req as Request & { user?: Partial<UserEntitlement> }).user;
  return {
    tier: authUser?.tier === 'pro' ? 'pro' : 'free',
    canUseFirstCaseFile: Boolean(authUser?.canUseFirstCaseFile),
    hasDeepAuditCredit: Boolean(authUser?.hasDeepAuditCredit),
  };
}

function attachAbortController(res: Response): {
  controller: AbortController;
  didTimeout: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  const onClose = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  // Use res.on('close') with !res.writableEnded so normal request body completion doesn't trigger abort
  res.on('close', onClose);

  return {
    controller,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      res.off('close', onClose);
    },
  };
}

function handleRouteError(
  err: unknown,
  res: Response,
  entitlement: UserEntitlement,
  timedOut: boolean
): void {
  if (res.headersSent || res.writableEnded) {
    return;
  }

  if (timedOut) {
    res.status(503).json({
      error: 'The analysis engine is temporarily busy. Try again in a few seconds.',
      code: 'UPSTREAM_BUSY',
      retryable: true,
    });
    return;
  }

  if (err instanceof Error && err.name === 'AbortError') {
    res.status(499).json({ error: 'Request cancelled by client.', code: 'ABORTED' });
    return;
  }

  if (err instanceof TierGateError) {
    res.status(402).json({
      error: err.message,
      code: 'TIER_REQUIRED',
      upgradeRequired: true,
      recommendedIntent: 'deep_audit_29',
    });
    return;
  }

  if (err instanceof PayloadLimitError) {
    res.status(413).json({
      error: err.message,
      code: 'PAYLOAD_TOO_LARGE',
      upgradeRequired: entitlement.tier === 'free',
      recommendedIntent: 'pro_monthly',
    });
    return;
  }

  const status = extractErrorStatus(err);
  const message = err instanceof Error ? err.message : 'Unexpected server error.';

  if (status === 401 || status === 403) {
    console.error('Gemini auth/config error:', message);
    res.status(500).json({
      error: 'Analysis service is misconfigured on the server.',
      code: 'SERVICE_CONFIG_ERROR',
    });
    return;
  }

  if (status === 429 || status === 503 || status === 504) {
    res.status(503).json({
      error: 'The analysis engine is temporarily busy. Try again in a few seconds.',
      code: 'UPSTREAM_BUSY',
      retryable: true,
    });
    return;
  }

  // Client validation errors thrown by analyzeEntry / synthesizeLedger
  if (
    message.includes('Invalid inputKind') ||
    message.includes('cannot be empty') ||
    message.includes('payload is missing') ||
    message.includes('payload is empty') ||
    message.includes('valid base64') ||
    message.includes('At least 2 entries')
  ) {
    res.status(400).json({ error: message, code: 'INVALID_INPUT' });
    return;
  }

  console.error('Unhandled analysis route error:', err);
  res.status(500).json({
    error: 'Analysis failed. Please try again.',
    code: 'INTERNAL_ERROR',
  });
}

// Disable unthrottled dynamic score generation for standard users; serve static fallback metadata
analysisRouter.all('/api/score', (req: Request, res: Response) => {
  const rawBodyArchetype =
    req.body && typeof req.body === 'object' && 'archetype' in req.body
      ? String((req.body as { archetype?: unknown }).archetype ?? '')
      : '';
  const rawQueryArchetype =
    typeof req.query?.archetype === 'string' ? req.query.archetype : '';
  const asset = getArchetypeAsset(rawBodyArchetype || rawQueryArchetype || 'THE MIRROR');

  res.status(403).json({
    error:
      'Dynamic score generation is disabled for standard users. Use static archetype audio fallbacks.',
    code: 'SCORE_API_DISABLED',
    staticFallbackOnly: true,
    fallbackAudioSrc: asset.ambientAudioSrc,
  });
});

// Post-First-Case-File lead capture endpoint (never stores or logs journal text or raw email)
analysisRouter.post('/api/leads', async (req: Request, res: Response) => {
  const entitlement = await resolveUserEntitlement(req);
  const sessionId = resolveSessionId(req, res);
  const decision = rateLimiter.check({
    ip: getClientIp(req),
    sessionId,
    tier: entitlement.tier,
    scope: 'leads',
  });
  if (!decision.allowed) {
    rateLimiter.sendBlockedResponse(res, decision);
    return;
  }
  rateLimiter.applyHeaders(res, decision);

  const body = (req.body ?? {}) as Record<string, unknown>;
  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
    res.status(400).json({
      error: 'Please enter a valid email address.',
      code: 'INVALID_EMAIL',
    });
    return;
  }

  const archetype =
    typeof body.archetype === 'string'
      ? getArchetypeAsset(body.archetype).archetype
      : 'THE MIRROR';
  const source =
    typeof body.source === 'string' && body.source.trim()
      ? body.source.trim().slice(0, 64)
      : 'post_first_case';
  const rawIntent = typeof body.checkoutIntent === 'string' ? body.checkoutIntent : '';
  const checkoutIntent = VALID_CHECKOUT_INTENTS.has(rawIntent as CheckoutIntent)
    ? (rawIntent as CheckoutIntent)
    : undefined;
  const weeklyBriefingOptIn = Boolean(body.weeklyBriefingOptIn);

  const emailHash = crypto.createHash('sha256').update(rawEmail).digest('hex').slice(0, 16);
  const emailDomain = rawEmail.split('@')[1] || 'unknown';
  const record: LeadRecord = {
    emailHash,
    archetype,
    source,
    checkoutIntent,
    weeklyBriefingOptIn,
    createdAt: new Date().toISOString(),
  };

  if (recordedLeads.size >= MAX_LEADS && !recordedLeads.has(emailHash)) {
    const oldestKey = recordedLeads.keys().next().value;
    if (oldestKey) recordedLeads.delete(oldestKey);
  }
  recordedLeads.set(emailHash, record);

  const webhookUrl = process.env.LEAD_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: rawEmail,
        archetype,
        source,
        checkoutIntent,
        weeklyBriefingOptIn,
        createdAt: record.createdAt,
      }),
      signal: controller.signal,
    })
      .catch((err) => {
        console.warn('Lead webhook forwarding failed:', err instanceof Error ? err.message : 'error');
      })
      .finally(() => clearTimeout(timer));
  } else {
    console.info(
      `Lead recorded (hash=${emailHash}, domain=${emailDomain}, source=${source}, optIn=${weeklyBriefingOptIn})`
    );
  }

  res.status(201).json({
    ok: true,
    recorded: true,
    message: 'Briefing saved. You can unsubscribe anytime.',
  });
});

analysisRouter.post('/api/analyze', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Partial<AnalyzeRequestPayload>;

  // Deterministic crisis pre-check runs BEFORE rate limiting or Gemini inference.
  if (
    body.inputKind === 'text' &&
    typeof body.text === 'string' &&
    detectCrisisKeywords(body.text).matched
  ) {
    res.status(200).json(buildDeterministicCrisisResult());
    return;
  }

  const entitlement = await resolveUserEntitlement(req);
  const sessionId = resolveSessionId(req, res);
  const authUserId = resolveAuthUserId(req);
  const decision = rateLimiter.check({
    ip: getClientIp(req),
    sessionId,
    tier: entitlement.tier,
    scope: 'analyze',
    isAuthenticated: Boolean(authUserId),
  });
  if (!decision.allowed) {
    rateLimiter.sendBlockedResponse(res, decision);
    return;
  }
  rateLimiter.applyHeaders(res, decision);

  const { controller, didTimeout, cleanup } = attachAbortController(res);
  let payload: AnalyzeRequestPayload | null = null;

  try {
    if (body.inputKind !== 'text' && body.inputKind !== 'audio') {
      res.status(400).json({
        error: 'Invalid inputKind. Expected "text" or "audio".',
        code: 'INVALID_INPUT',
      });
      return;
    }

    const inputKind = body.inputKind;
    const voiceMode: VoiceMode = body.voiceMode === 'clinical' ? 'clinical' : 'detective';

    if (inputKind === 'audio') {
      const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      if (!audioBase64) {
        res.status(400).json({ error: 'Audio payload is missing.', code: 'INVALID_INPUT' });
        return;
      }
      if (!looksLikeBase64(audioBase64)) {
        res.status(400).json({
          error: 'Audio payload does not appear to be valid base64 data.',
          code: 'INVALID_INPUT',
        });
        return;
      }
    }

    // Only allow First Case File unlock if the server confirms eligibility
    const isFirstCaseFile =
      Boolean(body.isFirstCaseFile) && entitlement.canUseFirstCaseFile;

    payload = {
      inputKind,
      voiceMode,
      text: typeof body.text === 'string' ? body.text : undefined,
      audioBase64: typeof body.audioBase64 === 'string' ? body.audioBase64 : undefined,
      audioMimeType: typeof body.audioMimeType === 'string' ? body.audioMimeType : undefined,
      previousEntries: sanitizePreviousEntries(body.previousEntries, 20),
      userTier: entitlement.tier, // Server-authoritative; req.body.userTier is ignored
      isFirstCaseFile,
    };

    const result = await analyzeEntry(payload, controller.signal);
    if (!res.writableEnded) {
      res.status(200).json(result);
    }
  } catch (err) {
    handleRouteError(err, res, entitlement, didTimeout());
  } finally {
    // Drop references to raw uploaded audio immediately after inference
    if (payload) {
      payload.audioBase64 = undefined;
      payload = null;
    }
    if (body && typeof body === 'object' && 'audioBase64' in body) {
      body.audioBase64 = undefined;
    }
    cleanup();
  }
});

analysisRouter.post('/api/synthesize', async (req: Request, res: Response) => {
  const entitlement = await resolveUserEntitlement(req);
  const sessionId = resolveSessionId(req, res);
  const decision = rateLimiter.check({
    ip: getClientIp(req),
    sessionId,
    tier: entitlement.tier,
    scope: 'synthesize',
  });
  if (!decision.allowed) {
    rateLimiter.sendBlockedResponse(res, decision);
    return;
  }
  rateLimiter.applyHeaders(res, decision);

  const { controller, didTimeout, cleanup } = attachAbortController(res);

  try {
    const body = (req.body ?? {}) as {
      entries?: CompactLedgerEntry[];
      voiceMode?: VoiceMode;
      requestFirstCaseFile?: boolean;
      requestDeepAudit?: boolean;
    };

    const voiceMode: VoiceMode = body.voiceMode === 'clinical' ? 'clinical' : 'detective';

    let accessMode: SynthesisAccessMode = 'locked';
    if (body.requestDeepAudit && entitlement.hasDeepAuditCredit) {
      accessMode = 'deep_audit';
    } else if (entitlement.tier === 'pro') {
      accessMode = 'pro';
    } else if (body.requestFirstCaseFile && entitlement.canUseFirstCaseFile) {
      accessMode = 'first_case_file';
    }

    const maxSanitize = accessMode === 'deep_audit' ? 30 : 20;
    const entries = sanitizePreviousEntries(body.entries, maxSanitize);

    const synthesis = await synthesizeLedger(entries, voiceMode, {
      userTier: entitlement.tier,
      accessMode,
      signal: controller.signal,
    });

    if (!res.writableEnded) {
      res.status(200).json(synthesis);
    }
  } catch (err) {
    handleRouteError(err, res, entitlement, didTimeout());
  } finally {
    cleanup();
  }
});

analysisRouter.post('/api/deep-audit', async (req: Request, res: Response) => {
  const entitlement = await resolveUserEntitlement(req);
  const sessionId = resolveSessionId(req, res);
  const decision = rateLimiter.check({
    ip: getClientIp(req),
    sessionId,
    tier: entitlement.tier,
    scope: 'synthesize',
  });
  if (!decision.allowed) {
    rateLimiter.sendBlockedResponse(res, decision);
    return;
  }
  rateLimiter.applyHeaders(res, decision);

  const { controller, didTimeout, cleanup } = attachAbortController(res);

  try {
    const body = (req.body ?? {}) as {
      entries?: CompactLedgerEntry[];
      voiceMode?: VoiceMode;
    };

    const voiceMode: VoiceMode = body.voiceMode === 'clinical' ? 'clinical' : 'detective';

    let accessMode: SynthesisAccessMode = 'locked';
    if (entitlement.hasDeepAuditCredit) {
      accessMode = 'deep_audit';
    } else if (entitlement.tier === 'pro') {
      accessMode = 'pro';
    }

    const entries = sanitizePreviousEntries(body.entries, 30);

    const synthesis = await runDeepAudit(entries, voiceMode, {
      userTier: entitlement.tier,
      accessMode,
      signal: controller.signal,
    });

    if (!res.writableEnded) {
      res.status(200).json(synthesis);
    }
  } catch (err) {
    handleRouteError(err, res, entitlement, didTimeout());
  } finally {
    cleanup();
  }
});
