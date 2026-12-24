import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTieredRateLimiter } from '../middleware/rateLimit.ts';
import {
  CHECKOUT_PLANS,
  resolveDefaultCheckoutIntent,
} from '../../src/lib/checkoutIntent.ts';
import {
  applySampleFreePreviewGating,
  createSampleCaseEntries,
  createSampleCaseSynthesis,
} from '../../src/data/sampleCase.ts';
import { segmentContradictionHighlights } from '../../src/utils/textHighlight.ts';
import {
  DUCK_VOLUME_RATIO,
  computeEffectiveGain,
} from '../../src/utils/caseScoreAudio.ts';
import { stripEphemeralAudio } from '../../src/utils/storage.ts';
import { renderArchetypeCardBlob } from '../../src/utils/archetypeCard.ts';
import { hasAnyProhibitedContent } from '../analyzer.ts';

describe('tiered per-IP and per-session rate limiter', () => {
  it('enforces independent IP and session buckets with Free upgrade metadata', () => {
    const limiter = createTieredRateLimiter({
      analyze: {
        free: { max: 2, windowMs: 60_000 },
        pro: { max: 4, windowMs: 60_000 },
      },
    });

    assert.equal(
      limiter.check({ ip: '10.0.0.1', sessionId: 'sid-111111', tier: 'free', scope: 'analyze', now: 0 }).allowed,
      true
    );
    assert.equal(
      limiter.check({ ip: '10.0.0.2', sessionId: 'sid-111111', tier: 'free', scope: 'analyze', now: 100 }).allowed,
      true
    );

    const sidBlocked = limiter.check({
      ip: '10.0.0.3',
      sessionId: 'sid-111111',
      tier: 'free',
      scope: 'analyze',
      now: 200,
    });
    assert.equal(sidBlocked.allowed, false);
    assert.equal(sidBlocked.code, 'FREE_RATE_LIMITED');
    assert.equal(sidBlocked.upgradeRequired, true);
    assert.equal(sidBlocked.recommendedIntent, 'pro_annual');

    // Window expiry releases bucket cleanly
    assert.equal(
      limiter.check({ ip: '10.0.0.3', sessionId: 'sid-111111', tier: 'free', scope: 'analyze', now: 61_000 }).allowed,
      true
    );
  });

  it('gives Pro a higher ceiling than Free on the same IP', () => {
    const limiter = createTieredRateLimiter({
      analyze: {
        free: { max: 1, windowMs: 60_000 },
        pro: { max: 3, windowMs: 60_000 },
      },
    });
    assert.equal(limiter.check({ ip: '9.9.9.9', sessionId: 'sid-a', tier: 'free', scope: 'analyze', now: 0 }).allowed, true);
    assert.equal(limiter.check({ ip: '9.9.9.9', sessionId: 'sid-a', tier: 'free', scope: 'analyze', now: 10 }).allowed, false);
    assert.equal(limiter.check({ ip: '9.9.9.9', sessionId: 'sid-pro', tier: 'pro', scope: 'analyze', now: 10 }).allowed, true);
    assert.equal(limiter.check({ ip: '9.9.9.9', sessionId: 'sid-pro', tier: 'pro', scope: 'analyze', now: 20 }).allowed, true);
  });
});

describe('checkoutIntent resolution & plans', () => {
  it('maps trigger sources to expected default checkout intents', () => {
    assert.equal(resolveDefaultCheckoutIntent('arc_synthesis'), 'deep_audit_29');
    assert.equal(resolveDefaultCheckoutIntent('payload_limit'), 'pro_monthly');
    assert.equal(resolveDefaultCheckoutIntent('contradiction_receipt'), 'pro_annual');
    assert.equal(resolveDefaultCheckoutIntent('hidden_subtext_vault'), 'pro_annual');
    assert.equal(resolveDefaultCheckoutIntent('case_score_player'), 'pro_annual');
    assert.equal(CHECKOUT_PLANS.deep_audit_29.priceLabel, '$29');
    assert.equal(CHECKOUT_PLANS.pro_monthly.priceLabel, '$14.99/mo');
    assert.equal(CHECKOUT_PLANS.pro_annual.priceLabel, '$119/yr');
  });
});

describe('engagement helpers & sample case', () => {
  it('segments verbatim contradiction quotes cleanly', () => {
    const segments = segmentContradictionHighlights(
      'I said I was fine, and then checked Slack until midnight.',
      {
        quote_a: 'I said I was fine',
        quote_b: 'checked Slack until midnight',
        tension: 'Words conflict with actions.',
      }
    );
    assert.equal(segments.some((s) => s.kind === 'quote_a'), true);
    assert.equal(segments.some((s) => s.kind === 'quote_b'), true);
    assert.equal(
      segments.map((s) => s.text).join(''),
      'I said I was fine, and then checked Slack until midnight.'
    );
  });

  it('normalizes smart quotes, em-dashes, and whitespace while respecting crisisFlag', () => {
    const source = 'I said “I’m fine” —   then\nchecked Slack   until midnight.';
    const receipt = {
      quote_a: 'I said "I\'m fine"',
      quote_b: 'checked Slack until midnight',
      tension: 'Surface calm conflicts with late checking.',
    };
    const segments = segmentContradictionHighlights(source, receipt);
    const quoteA = segments.find((s) => s.kind === 'quote_a');
    const quoteB = segments.find((s) => s.kind === 'quote_b');
    assert.equal(quoteA?.text, 'I said “I’m fine”');
    assert.equal(quoteB?.text, 'checked Slack   until midnight');
    assert.equal(segments.map((s) => s.text).join(''), source);

    const crisisSegments = segmentContradictionHighlights(source, receipt, { crisisFlag: true });
    assert.deepEqual(crisisSegments, [{ text: source, kind: 'plain' }]);
  });

  it('computes ducked and muted CaseScorePlayer gains accurately', () => {
    assert.equal(computeEffectiveGain(0.5, false, false), 0.5);
    assert.equal(computeEffectiveGain(0.5, true, false), Number((0.5 * DUCK_VOLUME_RATIO).toFixed(3)));
    assert.equal(computeEffectiveGain(0.5, true, true), 0);
  });

  it('strips ephemeral raw audio keys from stored entries', () => {
    const [sample] = createSampleCaseEntries();
    assert.ok(sample);
    const cleaned = stripEphemeralAudio({
      ...sample,
      audioBase64: 'secret',
      audioBlob: {},
      audioDataUrl: 'data:audio/webm;base64,abc',
      rawAudio: 'raw',
    } as typeof sample);
    assert.equal('audioBase64' in cleaned, false);
    assert.equal('audioBlob' in cleaned, false);
    assert.equal('audioDataUrl' in cleaned, false);
    assert.equal('rawAudio' in cleaned, false);
  });

  it('builds a clean 5-entry sample case with Free preview gating and synthesis', () => {
    const entries = createSampleCaseEntries();
    assert.equal(entries.length, 5);
    assert.ok(entries.some((e) => Boolean(e.alternateAnalysis)));
    assert.ok(entries.some((e) => Boolean(e.parentEntryId)));
    for (const entry of entries) {
      assert.equal(hasAnyProhibitedContent(entry.analysis), false);
    }
    const first = entries[0];
    assert.ok(first);
    const gated = applySampleFreePreviewGating(first);
    assert.equal(gated.analysis.tier_applied, 'free');
    assert.equal(gated.analysis.contradiction_receipt, null);
    assert.ok(gated.analysis.locked_fields.length > 0);
    assert.equal(gated.alternateAnalysis, undefined);
    const synth = createSampleCaseSynthesis();
    assert.equal(synth.entries_analyzed, 5);
  });

  it('refuses viral archetype card generation during crisis mode', async () => {
    await assert.rejects(
      () =>
        renderArchetypeCardBlob({
          entryNumber: 1,
          card: {
            headline: 'THE SHADOW',
            stat_line: 'CHARGE 0.8',
            pull_quote: 'Blocked during crisis mode.',
          },
          domain: 'subtext.app',
          format: 'feed',
          crisisFlag: true,
        }),
      /disabled during crisis mode/
    );
  });
});
