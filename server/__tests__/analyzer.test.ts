import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PayloadLimitError,
  TierGateError,
  analyzeEntry,
  applyTierGating,
  containsProhibitedTerm,
  extractJsonObject,
  getModelChain,
  hasAnyProhibitedContent,
  isAbortError,
  isPerModelTimeout,
  normalizeAudioMimeType,
  normalizeResult,
  sanitizePreviousEntries,
  scrubProhibitedContent,
  synthesizeLedger,
} from '../analyzer.ts';
import { createDemoEntries, createDemoSynthesis } from '../../src/data/demoEntries.ts';

describe('normalizeResult', () => {
  it('enforces crisis override strictly including receipt, thread prompt, and watch fields', () => {
    const res = normalizeResult(
      {
        entry_title: 'Test Crisis',
        voice_mode_applied: 'detective',
        crisis_flag: true,
        emotional_charge: 0.95,
        primary_archetype: 'THE SHADOW',
        defense_mechanism: 'Rationalization',
        loops_caught_delta: 1,
        matched_prior_ids: ['p1'],
        vocal_or_text_subtext: ['cue'],
        recurring_motifs: ['motif'],
        surface_summary: 'Please call 988 or local emergency services immediately.',
        hidden_subtext: 'should be cleared',
        contradiction_receipt: {
          quote_a: 'a',
          quote_b: 'b',
          tension: 't',
        },
        pattern_link: 'should be cleared',
        uncomfortable_question: 'should be cleared',
        next_thread_prompt: 'should be cleared',
        tomorrow_watch_for: 'should be cleared',
        shareable_card: {
          headline: 'h',
          stat_line: 's',
          pull_quote: 'p',
        },
      },
      'detective',
      new Set(['p1'])
    );

    assert.equal(res.crisis_flag, true);
    assert.equal(res.voice_mode_applied, 'clinical');
    assert.equal(res.primary_archetype, '');
    assert.equal(res.defense_mechanism, '');
    assert.equal(res.loops_caught_delta, 0);
    assert.deepEqual(res.matched_prior_ids, []);
    assert.deepEqual(res.vocal_or_text_subtext, []);
    assert.deepEqual(res.recurring_motifs, []);
    assert.equal(res.hidden_subtext, '');
    assert.equal(res.contradiction_receipt, null);
    assert.equal(res.pattern_link, '');
    assert.equal(res.uncomfortable_question, '');
    assert.equal(res.next_thread_prompt, '');
    assert.equal(res.tomorrow_watch_for, '');
    assert.equal(res.shareable_card, null);
  });

  it('derives loops_caught_delta strictly from valid matched_prior_ids', () => {
    const res = normalizeResult(
      {
        entry_title: 'Hallucinated Link',
        voice_mode_applied: 'detective',
        crisis_flag: false,
        emotional_charge: '0.62',
        primary_archetype: 'THE PERSONA',
        defense_mechanism: 'Rationalization',
        loops_caught_delta: 1,
        matched_prior_ids: ['fake-id-only'],
        surface_summary: 'Summary.',
        hidden_subtext: 'Subtext.',
        contradiction_receipt: {
          quote_a: 'said yes',
          quote_b: 'no margin left',
          tension: 'Agreement conflicts with capacity.',
        },
        next_thread_prompt: 'Write what stopping felt like.',
        tomorrow_watch_for: 'Notice the first reflex yes.',
        pattern_link: 'Linked text.',
        uncomfortable_question: 'Question?',
        shareable_card: { headline: 'H', stat_line: 'S', pull_quote: 'Q' },
      },
      'detective',
      new Set(['real-01'])
    );

    assert.equal(res.emotional_charge, 0.62);
    assert.deepEqual(res.matched_prior_ids, []);
    assert.equal(res.loops_caught_delta, 0);
    assert.deepEqual(res.contradiction_receipt, {
      quote_a: 'said yes',
      quote_b: 'no margin left',
      tension: 'Agreement conflicts with capacity.',
    });
    assert.equal(res.next_thread_prompt, 'Write what stopping felt like.');
    assert.equal(res.tomorrow_watch_for, 'Notice the first reflex yes.');
  });

  it('clears loop delta, pattern_link, and matched_prior_ids when no prior entries exist', () => {
    const res = normalizeResult(
      {
        entry_title: 'Standalone Note',
        crisis_flag: false,
        emotional_charge: 0.5,
        primary_archetype: 'THE PERSONA',
        loops_caught_delta: 1,
        matched_prior_ids: ['fake-id'],
        pattern_link: 'Hallucinated prior.',
        contradiction_receipt: { quote_a: 'only one', quote_b: '', tension: 'incomplete' },
      },
      'detective',
      new Set()
    );

    assert.equal(res.loops_caught_delta, 0);
    assert.equal(res.pattern_link, '');
    assert.deepEqual(res.matched_prior_ids, []);
    assert.equal(res.contradiction_receipt, null);
  });

  it('filters matched_prior_ids to valid IDs only and clamps numeric/string charge', () => {
    const res = normalizeResult(
      {
        entry_title: 'Linked Note',
        voice_mode_applied: 'clinical',
        crisis_flag: false,
        emotional_charge: '1.45',
        primary_archetype: 'invalid-archetype',
        defense_mechanism: 'Minimization / Humor',
        loops_caught_delta: 1,
        matched_prior_ids: ['demo-01', 'hallucinated-99', 'demo-01', 'demo-02'],
        vocal_or_text_subtext: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'],
        recurring_motifs: ['m1', 'm2'],
        surface_summary: 'Summary.',
        hidden_subtext: 'Subtext.',
        pattern_link: 'Matches demo-01 and demo-02.',
        uncomfortable_question: 'Why?',
        shareable_card: { headline: 'H', stat_line: 'S', pull_quote: 'Q' },
      },
      'detective',
      new Set(['demo-01', 'demo-02'])
    );

    assert.equal(res.emotional_charge, 1);
    assert.equal(res.primary_archetype, 'THE MIRROR');
    assert.equal(res.voice_mode_applied, 'clinical');
    assert.equal(res.loops_caught_delta, 1);
    assert.deepEqual(res.matched_prior_ids, ['demo-01', 'demo-02']);
    assert.equal(res.vocal_or_text_subtext.length, 8);
  });
});

describe('applyTierGating', () => {
  const base = normalizeResult(
    {
      entry_title: 'Gated Dossier',
      crisis_flag: false,
      emotional_charge: 0.7,
      primary_archetype: 'THE SABOTEUR',
      defense_mechanism: 'Rationalization',
      loops_caught_delta: 1,
      matched_prior_ids: ['p1'],
      vocal_or_text_subtext: ['cue one', 'cue two'],
      recurring_motifs: ['staring at phone'],
      surface_summary: 'Surface stays visible.',
      hidden_subtext: 'Six words live in hidden subtext.',
      contradiction_receipt: {
        quote_a: 'I am fine',
        quote_b: 'no margin left',
        tension: 'Conflict.',
      },
      pattern_link: 'Matches p1.',
      uncomfortable_question: 'Why stay quiet?',
      next_thread_prompt: 'Answer directly.',
      tomorrow_watch_for: 'Notice pauses.',
      shareable_card: { headline: 'H', stat_line: 'S', pull_quote: 'Q' },
    },
    'detective',
    new Set(['p1'])
  );

  it('strips locked strings server-side on free tier and exposes teaser_meta', () => {
    const gated = applyTierGating(base, 'free', false);
    assert.equal(gated.tier_applied, 'free');
    assert.equal(gated.surface_summary, 'Surface stays visible.');
    assert.equal(gated.hidden_subtext, '');
    assert.equal(gated.contradiction_receipt, null);
    assert.equal(gated.pattern_link, '');
    assert.equal(gated.next_thread_prompt, '');
    assert.equal(gated.tomorrow_watch_for, '');
    assert.deepEqual(gated.vocal_or_text_subtext, []);
    assert.equal(gated.locked_fields.includes('hidden_subtext'), true);
    assert.equal(gated.locked_fields.includes('contradiction_receipt'), true);
    assert.deepEqual(gated.teaser_meta, {
      has_contradiction: true,
      subtext_word_count: 6,
      vocal_cues_detected: 2,
      has_pattern_link: true,
    });
  });

  it('keeps full analysis on pro, firstCaseFile, and crisis entries', () => {
    const firstCase = applyTierGating(base, 'free', true);
    assert.equal(firstCase.locked_fields.length, 0);
    assert.equal(firstCase.hidden_subtext, 'Six words live in hidden subtext.');

    const pro = applyTierGating(base, 'pro', false);
    assert.equal(pro.tier_applied, 'pro');
    assert.equal(pro.locked_fields.length, 0);
    assert.equal(pro.teaser_meta, null);

    const crisis = normalizeResult(
      { crisis_flag: true, surface_summary: 'Call 988 now.' },
      'detective',
      new Set()
    );
    const gatedCrisis = applyTierGating(crisis, 'free', false);
    assert.equal(gatedCrisis.surface_summary, 'Call 988 now.');
    assert.equal(gatedCrisis.locked_fields.length, 0);
  });
});

describe('payload and tier gate guards', () => {
  it('throws PayloadLimitError (413) for oversized text and free audio (including data URI prefix)', async () => {
    await assert.rejects(
      () =>
        analyzeEntry({
          inputKind: 'text',
          text: 'a'.repeat(12_001),
          voiceMode: 'detective',
          userTier: 'pro',
        }),
      (err: unknown) => err instanceof PayloadLimitError && err.statusCode === 413
    );

    const bigFreeAudio = 'data:audio/webm;base64,' + 'A'.repeat(2_100_000);
    await assert.rejects(
      () =>
        analyzeEntry({
          inputKind: 'audio',
          audioBase64: bigFreeAudio,
          audioMimeType: 'audio/webm',
          voiceMode: 'detective',
          userTier: 'free',
        }),
      (err: unknown) => err instanceof PayloadLimitError && err.statusCode === 413
    );
  });

  it('throws TierGateError (402) for locked synthesizeLedger requests', async () => {
    await assert.rejects(
      () =>
        synthesizeLedger(
          [
            {
              id: '1',
              date: '2026-12-20',
              entry_title: 'One',
              primary_archetype: 'THE MIRROR',
              defense_mechanism: 'Rationalization',
              recurring_motifs: [],
              emotional_charge: 0.4,
              surface_summary: 'A',
            },
            {
              id: '2',
              date: '2026-12-21',
              entry_title: 'Two',
              primary_archetype: 'THE PERSONA',
              defense_mechanism: 'Rationalization',
              recurring_motifs: [],
              emotional_charge: 0.5,
              surface_summary: 'B',
            },
          ],
          'detective',
          { userTier: 'free', accessMode: 'locked' }
        ),
      (err: unknown) => err instanceof TierGateError && err.statusCode === 402
    );
  });
});

describe('prohibited term checks and clean scrubbing', () => {
  it('detects blacklisted wellness cliches and banned diagnostic labels', () => {
    assert.equal(containsProhibitedTerm('This is your healing journey.'), true);
    assert.equal(containsProhibitedTerm('The universe is telling you to rest.'), true);
    assert.equal(containsProhibitedTerm('Possible PTSD or trauma response.'), true);
    assert.equal(containsProhibitedTerm('Sounds like a narcissist pattern.'), true);
    assert.equal(containsProhibitedTerm('Could be ADHD or OCD.'), true);
    assert.equal(containsProhibitedTerm('One reading suggests hesitation around margin.'), false);
  });

  it('strips prohibited phrases cleanly without leaking [redacted phrase]', () => {
    const raw = normalizeResult(
      {
        entry_title: 'Healing journey note',
        crisis_flag: false,
        emotional_charge: 0.5,
        primary_archetype: 'THE SHADOW',
        defense_mechanism: 'Rationalization',
        loops_caught_delta: 0,
        surface_summary: 'This looks like anxiety and a trauma response.',
        hidden_subtext: 'Embrace your journey with inner peace.',
        contradiction_receipt: {
          quote_a: 'cosmic vibe',
          quote_b: 'manifest',
          tension: 'healing journey',
        },
        pattern_link: '',
        uncomfortable_question: 'Is this gaslighting or just silence?',
        next_thread_prompt: 'Describe your healing journey briefly.',
        tomorrow_watch_for: 'Check for inner peace cues.',
        vocal_or_text_subtext: ['Mentions PTSD briefly.'],
        recurring_motifs: ['cosmic drift'],
        shareable_card: {
          headline: 'Step into your power',
          stat_line: 'MANIFEST 1',
          pull_quote: 'Thank you for sharing.',
        },
      },
      'detective',
      new Set()
    );

    assert.equal(hasAnyProhibitedContent(raw), true);
    const scrubbed = scrubProhibitedContent(raw);
    assert.equal(hasAnyProhibitedContent(scrubbed), false);
    assert.equal(JSON.stringify(scrubbed).includes('[redacted phrase]'), false);
    assert.equal(scrubbed.contradiction_receipt, null);
  });

  it('keeps all curated demo entries and synthesis free of prohibited terms', () => {
    const demos = createDemoEntries();
    for (const demo of demos) {
      assert.equal(
        hasAnyProhibitedContent(demo.analysis),
        false,
        `Demo ${demo.id} primary analysis violated blacklist`
      );
      if (demo.alternateAnalysis) {
        assert.equal(
          hasAnyProhibitedContent(demo.alternateAnalysis),
          false,
          `Demo ${demo.id} alternate analysis violated blacklist`
        );
      }
    }
    const synth = createDemoSynthesis();
    assert.equal(containsProhibitedTerm(synth.arc_title), false);
    assert.equal(containsProhibitedTerm(synth.defense_shift), false);
    assert.equal(containsProhibitedTerm(synth.blind_spot_hypothesis), false);
    assert.equal(containsProhibitedTerm(synth.overarching_question), false);
  });
});

describe('analyzer helper utilities', () => {
  it('distinguishes per-model SDK TimeoutError from true AbortError', () => {
    const timeoutErr = Object.assign(
      new Error('Request timed out: TimeoutError: The operation was aborted due to timeout'),
      { name: 'TimeoutError' }
    );
    assert.equal(isPerModelTimeout(timeoutErr), true);
    assert.equal(isAbortError(timeoutErr), false);

    const abortErr = new DOMException('Request aborted.', 'AbortError');
    assert.equal(isPerModelTimeout(abortErr), false);
    assert.equal(isAbortError(abortErr), true);
  });

  it('extracts JSON objects from pure and fenced outputs', () => {
    assert.deepEqual(extractJsonObject('{"ok":true}'), { ok: true });
    assert.deepEqual(extractJsonObject('```json\n{"entry_title":"A"}\n```'), {
      entry_title: 'A',
    });
    assert.throws(() => extractJsonObject('not json at all'));
  });

  it('normalizes audio MIME types cleanly', () => {
    assert.equal(normalizeAudioMimeType('audio/webm;codecs=opus'), 'audio/webm');
    assert.equal(normalizeAudioMimeType('video/webm'), 'audio/webm');
    assert.equal(normalizeAudioMimeType('audio/mp4a-latm'), 'audio/mp4');
    assert.equal(normalizeAudioMimeType('video/mp4'), 'audio/mp4');
    assert.equal(normalizeAudioMimeType('audio/m4a'), 'audio/mp4');
    assert.equal(normalizeAudioMimeType('audio/mpeg'), 'audio/mp3');
    assert.equal(normalizeAudioMimeType('audio/x-wav'), 'audio/wav');
    assert.equal(normalizeAudioMimeType('audio/wave'), 'audio/wav');
    assert.equal(normalizeAudioMimeType('audio/opus'), 'audio/ogg');
    assert.equal(normalizeAudioMimeType('audio/x-aac'), 'audio/aac');
    assert.equal(normalizeAudioMimeType('audio/x-flac'), 'audio/flac');
    assert.equal(normalizeAudioMimeType(undefined), 'audio/webm');
  });

  it('caps and truncates previous entries safely', () => {
    const many = Array.from({ length: 28 }, (_, i) => ({
      id: `id-${i}`,
      date: '2026-12-20',
      entry_title: 'T'.repeat(200),
      primary_archetype: 'THE MIRROR',
      defense_mechanism: 'Rationalization',
      recurring_motifs: Array.from({ length: 12 }, (_, j) => `motif-${j}`),
      emotional_charge: 0.4,
      surface_summary: 'S'.repeat(600),
      reflection_excerpt: 'R'.repeat(300),
    }));

    const sanitized = sanitizePreviousEntries(many);
    assert.equal(sanitized.length, 20);
    const first = sanitized[0];
    assert.ok(first);
    assert.equal(first.entry_title.length, 120);
    assert.equal(first.recurring_motifs.length, 8);
    assert.equal(first.surface_summary.length, 400);
    assert.equal(first.reflection_excerpt?.length, 160);
  });
});

describe('getModelChain', () => {
  it('returns pro and free fallback chains accurately', () => {
    const prevModel = process.env.GEMINI_MODEL;
    const prevFree = process.env.GEMINI_FREE_MODEL;
    const prevFallbacks = process.env.GEMINI_FALLBACK_MODELS;
    try {
      delete process.env.GEMINI_MODEL;
      delete process.env.GEMINI_FREE_MODEL;
      delete process.env.GEMINI_FALLBACK_MODELS;
      assert.deepEqual(getModelChain('pro'), [
        'gemini-helium',
        'gemini-3-flash-preview',
        'gemini-3.5-flash-lite',
      ]);
      assert.deepEqual(getModelChain('free'), [
        'gemini-3.5-flash-lite',
        'gemini-3-flash-preview',
      ]);

      process.env.GEMINI_MODEL = 'gemini-3-flash-preview';
      delete process.env.GEMINI_FALLBACK_MODELS;
      assert.deepEqual(getModelChain('pro'), [
        'gemini-3-flash-preview',
        'gemini-3.5-flash-lite',
      ]);

      process.env.GEMINI_MODEL = 'gemini-helium';
      process.env.GEMINI_FALLBACK_MODELS = 'model-a, model-b, gemini-helium, model-a';
      assert.deepEqual(getModelChain('pro'), ['gemini-helium', 'model-a', 'model-b']);

      process.env.GEMINI_FALLBACK_MODELS = 'none';
      assert.deepEqual(getModelChain('pro'), ['gemini-helium']);
    } finally {
      if (prevModel === undefined) delete process.env.GEMINI_MODEL;
      else process.env.GEMINI_MODEL = prevModel;
      if (prevFree === undefined) delete process.env.GEMINI_FREE_MODEL;
      else process.env.GEMINI_FREE_MODEL = prevFree;
      if (prevFallbacks === undefined) delete process.env.GEMINI_FALLBACK_MODELS;
      else process.env.GEMINI_FALLBACK_MODELS = prevFallbacks;
    }
  });
});
