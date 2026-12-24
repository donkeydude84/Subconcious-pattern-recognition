import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { getDeepAuditModel } from '../analyzer.ts';
import {
  buildDeterministicCrisisResult,
  detectCrisisKeywords,
} from '../crisisCheck.ts';
import { createTieredRateLimiter } from '../middleware/rateLimit.ts';
import { toCompactLedgerTokenBudget } from '../../src/lib/firestoreLedger.ts';
import type { StoredEntry } from '../../src/types/analysis.ts';

describe('crisis keyword pre-check', () => {
  it('detects acute self-harm and suicidal intent phrases', () => {
    assert.equal(detectCrisisKeywords('I want to die tonight.').matched, true);
    assert.equal(detectCrisisKeywords('Thinking about killing myself').matched, true);
    assert.equal(detectCrisisKeywords('I keep hurting myself after work').matched, true);
  });

  it('ignores normal reflective journaling text', () => {
    assert.equal(detectCrisisKeywords('I procrastinated on my presentation again.').matched, false);
    assert.equal(detectCrisisKeywords('Felt frustrated after the meeting ended.').matched, false);
    assert.equal(detectCrisisKeywords('').matched, false);
  });

  it('returns an un-gated clinical crisis response with empty analysis fields', () => {
    const res = buildDeterministicCrisisResult();
    assert.equal(res.crisis_flag, true);
    assert.equal(res.voice_mode_applied, 'clinical');
    assert.equal(res.primary_archetype, '');
    assert.equal(res.contradiction_receipt, null);
    assert.deepEqual(res.locked_fields, []);
    assert.match(res.surface_summary, /988/);
  });
});

describe('anonymous daily rate limit (3/day per IP)', () => {
  it('blocks the 4th anonymous free analyze read per day even across session IDs', () => {
    const limiter = createTieredRateLimiter({
      analyze: { free: { max: 20, windowMs: 60_000 }, pro: { max: 40, windowMs: 60_000 } },
      anonymousDaily: { max: 3, windowMs: 24 * 60 * 60 * 1000 },
    });
    const baseTime = 1_000_000;
    for (let i = 1; i <= 3; i++) {
      const ok = limiter.check({
        ip: '203.0.113.10',
        sessionId: `anon-session-${i}`,
        tier: 'free',
        scope: 'analyze',
        isAuthenticated: false,
        now: baseTime + i,
      });
      assert.equal(ok.allowed, true);
    }

    const blocked = limiter.check({
      ip: '203.0.113.10',
      sessionId: 'anon-session-4',
      tier: 'free',
      scope: 'analyze',
      isAuthenticated: false,
      now: baseTime + 4,
    });
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.code, 'FREE_ANONYMOUS_DAILY_LIMIT');
    assert.equal(blocked.upgradeRequired, true);
    assert.equal(blocked.recommendedIntent, 'pro_annual');

    // Authenticated user on same IP is not capped by anonymous daily rule
    const signedIn = limiter.check({
      ip: '203.0.113.10',
      sessionId: 'auth-session-1',
      tier: 'free',
      scope: 'analyze',
      isAuthenticated: true,
      now: baseTime + 5,
    });
    assert.equal(signedIn.allowed, true);
  });
});

describe('deep audit model configuration', () => {
  it('defaults to gemini-4-carbon when GEMINI_DEEP_AUDIT_MODEL is unset', () => {
    const prev = process.env.GEMINI_DEEP_AUDIT_MODEL;
    delete process.env.GEMINI_DEEP_AUDIT_MODEL;
    try {
      assert.equal(getDeepAuditModel(), 'gemini-4-carbon');
    } finally {
      if (prev !== undefined) process.env.GEMINI_DEEP_AUDIT_MODEL = prev;
    }
  });
});

describe('compact Firestore ledger token budget', () => {
  it('truncates oversized fields and excludes raw audio or transcripts', () => {
    const entry: StoredEntry = {
      id: 'entry-compact-test',
      createdAt: '2026-12-24T12:00:00.000Z',
      inputKind: 'text',
      sourcePreview: 'preview',
      sourceText: 'X'.repeat(5000),
      voiceModeRequested: 'detective',
      priorLedgerIncluded: false,
      priorLedgerCount: 0,
      reflectionNote: 'R'.repeat(400),
      analysis: {
        entry_title: 'T'.repeat(200),
        voice_mode_applied: 'detective',
        crisis_flag: false,
        emotional_charge: 1.4,
        primary_archetype: 'THE SHADOW',
        defense_mechanism: 'D'.repeat(120),
        loops_caught_delta: 0,
        vocal_or_text_subtext: ['should not be stored'],
        recurring_motifs: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'],
        surface_summary: 'S'.repeat(800),
        hidden_subtext: 'H'.repeat(800),
        contradiction_receipt: null,
        pattern_link: '',
        uncomfortable_question: '',
        next_thread_prompt: '',
        tomorrow_watch_for: '',
        shareable_card: null,
        tier_applied: 'pro',
        locked_fields: [],
        teaser_meta: null,
      },
    };

    const compact = toCompactLedgerTokenBudget(entry);
    assert.ok(compact.entry_title.length <= 72);
    assert.ok(compact.defense_mechanism.length <= 40);
    assert.ok(compact.recurring_motifs.length <= 4);
    assert.ok(compact.surface_summary.length <= 220);
    assert.ok((compact.reflection_excerpt?.length ?? 0) <= 120);
    assert.equal(compact.emotional_charge, 1);
    assert.equal('sourceText' in compact, false);
    assert.equal('hidden_subtext' in compact, false);
    // Rough upper bound well within ~150 tokens
    assert.ok(JSON.stringify(compact).length < 750);
  });
});

describe('PWA assets on disk', () => {
  it('ships manifest.json, sw.js, icons, and og-card.png', () => {
    const root = process.cwd();
    const manifestPath = path.join(root, 'public/manifest.json');
    assert.ok(fs.existsSync(manifestPath));
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      display?: string;
      background_color?: string;
      theme_color?: string;
      icons?: Array<{ src?: string }>;
    };
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.background_color, '#07080A');
    assert.equal(manifest.theme_color, '#07080A');
    assert.ok((manifest.icons?.length ?? 0) >= 3);

    for (const rel of [
      'public/sw.js',
      'public/icons/icon-192.png',
      'public/icons/icon-512.png',
      'public/icons/icon-maskable-512.png',
      'public/icons/apple-touch-icon.png',
      'public/og-card.png',
    ]) {
      const full = path.join(root, rel);
      assert.ok(fs.existsSync(full), `Missing PWA asset: ${rel}`);
      assert.ok(fs.statSync(full).size > 200, `PWA asset unexpectedly empty: ${rel}`);
    }
  });
});
