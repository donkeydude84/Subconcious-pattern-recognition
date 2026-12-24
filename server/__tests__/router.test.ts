import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';
import { resolveUserEntitlement } from '../routes/analysisRouter.ts';

function mockReq(
  headers: Record<string, string>,
  user?: { tier?: 'free' | 'pro'; canUseFirstCaseFile?: boolean; hasDeepAuditCredit?: boolean }
): Request {
  const normalized: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    normalized[k.toLowerCase()] = v;
  }
  return {
    header: (name: string) => normalized[name.toLowerCase()],
    user,
  } as unknown as Request;
}

describe('resolveUserEntitlement', () => {
  it('ignores x-dev-* headers when ALLOW_DEV_TIER_HEADER is not true', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevFlag = process.env.ALLOW_DEV_TIER_HEADER;
    try {
      process.env.NODE_ENV = 'development';
      delete process.env.ALLOW_DEV_TIER_HEADER;
      const ent = await resolveUserEntitlement(
        mockReq({
          'x-dev-tier': 'pro',
          'x-dev-first-case': 'true',
          'x-dev-deep-audit': 'true',
        })
      );
      assert.deepEqual(ent, {
        tier: 'free',
        canUseFirstCaseFile: false,
        hasDeepAuditCredit: false,
      });
    } finally {
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
      if (prevFlag === undefined) delete process.env.ALLOW_DEV_TIER_HEADER;
      else process.env.ALLOW_DEV_TIER_HEADER = prevFlag;
    }
  });

  it('ignores x-dev-* headers in production even if ALLOW_DEV_TIER_HEADER is true', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevFlag = process.env.ALLOW_DEV_TIER_HEADER;
    try {
      process.env.NODE_ENV = 'production';
      process.env.ALLOW_DEV_TIER_HEADER = 'true';
      const ent = await resolveUserEntitlement(
        mockReq(
          { 'x-dev-tier': 'pro', 'x-dev-first-case': 'true' },
          { tier: 'free', canUseFirstCaseFile: false, hasDeepAuditCredit: true }
        )
      );
      assert.deepEqual(ent, {
        tier: 'free',
        canUseFirstCaseFile: false,
        hasDeepAuditCredit: true,
      });
    } finally {
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
      if (prevFlag === undefined) delete process.env.ALLOW_DEV_TIER_HEADER;
      else process.env.ALLOW_DEV_TIER_HEADER = prevFlag;
    }
  });

  it('reads x-dev-* headers in non-production when ALLOW_DEV_TIER_HEADER=true', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevFlag = process.env.ALLOW_DEV_TIER_HEADER;
    try {
      process.env.NODE_ENV = 'development';
      process.env.ALLOW_DEV_TIER_HEADER = 'true';
      const pro = await resolveUserEntitlement(
        mockReq({
          'x-dev-tier': 'pro',
          'x-dev-first-case': 'false',
          'x-dev-deep-audit': 'true',
        })
      );
      assert.deepEqual(pro, {
        tier: 'pro',
        canUseFirstCaseFile: false,
        hasDeepAuditCredit: true,
      });

      const firstCase = await resolveUserEntitlement(
        mockReq({
          'x-dev-tier': 'free',
          'x-dev-first-case': 'true',
        })
      );
      assert.deepEqual(firstCase, {
        tier: 'free',
        canUseFirstCaseFile: true,
        hasDeepAuditCredit: false,
      });
    } finally {
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
      if (prevFlag === undefined) delete process.env.ALLOW_DEV_TIER_HEADER;
      else process.env.ALLOW_DEV_TIER_HEADER = prevFlag;
    }
  });
});
