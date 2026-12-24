import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { UserTier } from '../../src/types/analysis.ts';

export type RateLimitScope = 'analyze' | 'synthesize' | 'leads';

export interface BucketRule {
  max: number;
  windowMs: number;
}

export interface TieredRateLimitConfig {
  analyze: { free: BucketRule; pro: BucketRule };
  synthesize: { free: BucketRule; pro: BucketRule };
  leads: { free: BucketRule; pro: BucketRule };
  anonymousDaily: BucketRule;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSec: number;
  scope: RateLimitScope;
  tier: UserTier;
  code: 'OK' | 'FREE_RATE_LIMITED' | 'FREE_ANONYMOUS_DAILY_LIMIT' | 'RATE_LIMITED';
  upgradeRequired: boolean;
  recommendedIntent?: 'pro_annual';
}

function readPositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export const DEFAULT_RATE_LIMITS: TieredRateLimitConfig = {
  analyze: {
    free: {
      max: readPositiveIntEnv('FREE_ANALYZE_RATE_MAX', 6),
      windowMs: readPositiveIntEnv('FREE_ANALYZE_RATE_WINDOW_MS', 15 * 60 * 1000),
    },
    pro: {
      max: readPositiveIntEnv('PRO_ANALYZE_RATE_MAX', 40),
      windowMs: 10 * 60 * 1000,
    },
  },
  synthesize: {
    free: {
      max: readPositiveIntEnv('FREE_SYNTHESIS_RATE_MAX', 3),
      windowMs: 15 * 60 * 1000,
    },
    pro: {
      max: readPositiveIntEnv('PRO_SYNTHESIS_RATE_MAX', 20),
      windowMs: 10 * 60 * 1000,
    },
  },
  leads: {
    free: { max: 10, windowMs: 60 * 60 * 1000 },
    pro: { max: 10, windowMs: 60 * 60 * 1000 },
  },
  anonymousDaily: {
    max: readPositiveIntEnv('FREE_ANONYMOUS_DAILY_MAX', 3),
    windowMs: 24 * 60 * 60 * 1000,
  },
};

const SESSION_COOKIE_NAME = 'subtext_sid';
const SESSION_ID_REGEX = /^[a-zA-Z0-9_-]{8,80}$/;
const UID_REGEX = /^[a-zA-Z0-9_-]{6,128}$/;
const MAX_BUCKETS = 1000;

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    }
  }
  return null;
}

export function resolveSessionId(req: Request, res: Response): string {
  const fromCookie = parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
  if (fromCookie && SESSION_ID_REGEX.test(fromCookie)) {
    return fromCookie;
  }

  const fromHeader = req.header('x-subtext-session')?.trim();
  if (fromHeader && SESSION_ID_REGEX.test(fromHeader)) {
    return fromHeader;
  }

  const generated = crypto.randomUUID();
  const secureAttr = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.append(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${generated}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secureAttr}`
  );
  return generated;
}

export function resolveAuthUserId(req: Request): string | null {
  const authUser = (req as Request & { user?: { uid?: unknown } }).user;
  if (typeof authUser?.uid === 'string' && UID_REGEX.test(authUser.uid.trim())) {
    return authUser.uid.trim();
  }
  const fromHeader = req.header('x-subtext-uid')?.trim();
  if (fromHeader && UID_REGEX.test(fromHeader)) {
    return fromHeader;
  }
  return null;
}

export function getClientIp(req: Request): string {
  return (req.ip || req.socket?.remoteAddress || 'unknown').trim();
}

export function createTieredRateLimiter(overrides?: Partial<TieredRateLimitConfig>) {
  const config: TieredRateLimitConfig = {
    analyze: overrides?.analyze ?? DEFAULT_RATE_LIMITS.analyze,
    synthesize: overrides?.synthesize ?? DEFAULT_RATE_LIMITS.synthesize,
    leads: overrides?.leads ?? DEFAULT_RATE_LIMITS.leads,
    anonymousDaily: overrides?.anonymousDaily ?? DEFAULT_RATE_LIMITS.anonymousDaily,
  };

  const buckets = new Map<string, number[]>();

  function pruneStale(now: number, maxWindowMs: number) {
    if (buckets.size <= MAX_BUCKETS) return;
    const cutoff = now - maxWindowMs;
    for (const [key, list] of buckets.entries()) {
      const fresh = list.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, fresh);
      }
    }
  }

  function check(params: {
    ip: string;
    sessionId: string;
    tier: UserTier;
    scope: RateLimitScope;
    isAuthenticated?: boolean;
    now?: number;
  }): RateLimitDecision {
    const now = params.now ?? Date.now();
    const rule = config[params.scope][params.tier];
    const cutoff = now - rule.windowMs;
    const maxWindowMs = Math.max(
      config.analyze.free.windowMs,
      config.analyze.pro.windowMs,
      config.synthesize.free.windowMs,
      config.synthesize.pro.windowMs,
      config.leads.free.windowMs,
      config.anonymousDaily.windowMs
    );

    // Check daily per-IP cap for anonymous free analyze calls (default: 3/day)
    const enforceAnonDaily =
      params.scope === 'analyze' &&
      params.tier === 'free' &&
      params.isAuthenticated === false;
    const anonKey = `anon-day:analyze:${params.ip}`;
    const anonCutoff = now - config.anonymousDaily.windowMs;
    const anonHits = enforceAnonDaily
      ? (buckets.get(anonKey) ?? []).filter((ts) => ts > anonCutoff)
      : [];

    if (enforceAnonDaily && anonHits.length >= config.anonymousDaily.max) {
      buckets.set(anonKey, anonHits);
      const oldestAnon = anonHits[0] ?? now;
      const retryAfterSec = Math.max(
        1,
        Math.ceil((oldestAnon + config.anonymousDaily.windowMs - now) / 1000)
      );
      return {
        allowed: false,
        limit: config.anonymousDaily.max,
        remaining: 0,
        retryAfterSec,
        scope: params.scope,
        tier: params.tier,
        code: 'FREE_ANONYMOUS_DAILY_LIMIT',
        upgradeRequired: true,
        recommendedIntent: 'pro_annual',
      };
    }

    const ipKey = `ip:${params.scope}:${params.tier}:${params.ip}`;
    const sidKey = `sid:${params.scope}:${params.tier}:${params.sessionId}`;

    const ipHits = (buckets.get(ipKey) ?? []).filter((ts) => ts > cutoff);
    const sidHits = (buckets.get(sidKey) ?? []).filter((ts) => ts > cutoff);

    const isLimited = ipHits.length >= rule.max || sidHits.length >= rule.max;
    if (isLimited) {
      buckets.set(ipKey, ipHits);
      buckets.set(sidKey, sidHits);
      const oldestIp = ipHits.length >= rule.max ? (ipHits[0] ?? now) : now;
      const oldestSid = sidHits.length >= rule.max ? (sidHits[0] ?? now) : now;
      const blockingOldest = Math.min(oldestIp, oldestSid);
      const retryAfterSec = Math.max(1, Math.ceil((blockingOldest + rule.windowMs - now) / 1000));
      const isFreeUpgrade = params.tier === 'free' && params.scope !== 'leads';
      return {
        allowed: false,
        limit: rule.max,
        remaining: 0,
        retryAfterSec,
        scope: params.scope,
        tier: params.tier,
        code: isFreeUpgrade ? 'FREE_RATE_LIMITED' : 'RATE_LIMITED',
        upgradeRequired: isFreeUpgrade,
        recommendedIntent: isFreeUpgrade ? 'pro_annual' : undefined,
      };
    }

    ipHits.push(now);
    sidHits.push(now);
    buckets.set(ipKey, ipHits);
    buckets.set(sidKey, sidHits);
    if (enforceAnonDaily) {
      anonHits.push(now);
      buckets.set(anonKey, anonHits);
    }
    pruneStale(now, maxWindowMs);

    const maxUsed = Math.max(ipHits.length, sidHits.length);
    const standardRemaining = Math.max(0, rule.max - maxUsed);
    if (enforceAnonDaily) {
      const anonRemaining = Math.max(0, config.anonymousDaily.max - anonHits.length);
      return {
        allowed: true,
        limit: Math.min(rule.max, config.anonymousDaily.max),
        remaining: Math.min(standardRemaining, anonRemaining),
        retryAfterSec: 0,
        scope: params.scope,
        tier: params.tier,
        code: 'OK',
        upgradeRequired: false,
      };
    }

    return {
      allowed: true,
      limit: rule.max,
      remaining: standardRemaining,
      retryAfterSec: 0,
      scope: params.scope,
      tier: params.tier,
      code: 'OK',
      upgradeRequired: false,
    };
  }

  function applyHeaders(res: Response, decision: RateLimitDecision): void {
    res.setHeader('X-RateLimit-Limit', String(decision.limit));
    res.setHeader('X-RateLimit-Remaining', String(decision.remaining));
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSec));
    }
  }

  function sendBlockedResponse(res: Response, decision: RateLimitDecision): void {
    applyHeaders(res, decision);
    const errorMessage =
      decision.code === 'FREE_ANONYMOUS_DAILY_LIMIT'
        ? `Daily anonymous limit (${decision.limit} reads/day) reached. Sign in with Google or upgrade to Pro to continue.`
        : decision.code === 'FREE_RATE_LIMITED'
          ? `Free tier limit reached. Upgrade to Pro for expanded readings or wait ${decision.retryAfterSec} seconds.`
          : `Too many requests. Please wait ${decision.retryAfterSec} seconds and try again.`;
    res.status(429).json({
      error: errorMessage,
      code: decision.code,
      retryable: true,
      upgradeRequired: decision.upgradeRequired,
      ...(decision.recommendedIntent
        ? { recommendedIntent: decision.recommendedIntent }
        : {}),
      retryAfterSec: decision.retryAfterSec,
    });
  }

  return {
    check,
    applyHeaders,
    sendBlockedResponse,
    reset() {
      buckets.clear();
    },
  };
}
