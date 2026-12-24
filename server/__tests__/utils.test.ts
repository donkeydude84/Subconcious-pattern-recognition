import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { entryToMarkdown, ledgerToMarkdown } from '../../src/utils/export.ts';
import {
  exportFullArchiveJson,
  loadPlanState,
  parseFullArchiveJson,
  toCompactLedger,
  validateCompactLedger,
} from '../../src/utils/storage.ts';
import { createDemoEntries } from '../../src/data/demoEntries.ts';
import type { StoredEntry } from '../../src/types/analysis.ts';

describe('markdown export', () => {
  it('renders readable prose, contradiction receipt, thread prompt, watch cue, and reflection', () => {
    const [entry] = createDemoEntries();
    assert.ok(entry);
    const withReflection: StoredEntry = {
      ...entry,
      reflectionNote: 'I hesitated (for ten seconds) - then sent nothing.',
    };
    const md = entryToMarkdown(withReflection);

    assert.equal(md.includes('\\.'), false);
    assert.equal(md.includes('\\-'), false);
    assert.equal(md.includes('\\('), false);
    assert.equal(md.includes('## Original Entry'), true);
    assert.equal(md.includes('## Contradiction Receipt'), true);
    assert.equal(md.includes('Exhibit A:'), true);
    assert.equal(md.includes('Exhibit B:'), true);
    assert.equal(md.includes('## Next Thread Prompt'), true);
    assert.equal(md.includes('## 24-Hour Watch'), true);
    assert.equal(md.includes('## Personal Reflection'), true);
    assert.equal(md.includes('I hesitated (for ten seconds) - then sent nothing.'), true);
  });

  it('omits literary analysis sections for crisis entries', () => {
    const crisisEntry: StoredEntry = {
      id: 'crisis-1',
      createdAt: '2026-12-24T00:00:00.000Z',
      inputKind: 'text',
      sourcePreview: 'distress',
      voiceModeRequested: 'clinical',
      priorLedgerIncluded: false,
      priorLedgerCount: 0,
      analysis: {
        entry_title: 'Immediate Support Guidance',
        voice_mode_applied: 'clinical',
        crisis_flag: true,
        emotional_charge: 0.9,
        primary_archetype: '',
        defense_mechanism: '',
        loops_caught_delta: 0,
        vocal_or_text_subtext: [],
        recurring_motifs: [],
        surface_summary: 'Please reach out to 988 right now.',
        hidden_subtext: '',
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
    const md = entryToMarkdown(crisisEntry);
    assert.equal(md.includes('## Immediate Support Guidance'), true);
    assert.equal(md.includes('## Hidden Subtext'), false);
    assert.equal(md.includes('## Contradiction Receipt'), false);
    assert.equal(md.includes('## Uncomfortable Question'), false);
  });

  it('exports full ledger markdown header and separators', () => {
    const demos = createDemoEntries();
    const md = ledgerToMarkdown(demos);
    assert.equal(md.includes('# Subtext Ledger Export'), true);
    assert.equal(md.includes('Entries: 3'), true);
    assert.equal(md.includes('The Stairwell Pause'), true);
  });
});

describe('storage serialization and validation', () => {
  it('fails closed in loadPlanState when localStorage is unavailable', () => {
    assert.deepEqual(loadPlanState(), {
      tier: 'free',
      firstCaseUnlocked: true,
      firstCaseCompleted: false,
      deepAuditCredit: false,
    });
  });

  it('includes reflection_excerpt in compact ledger records', () => {
    const [entry] = createDemoEntries();
    assert.ok(entry);
    const compact = toCompactLedger([{ ...entry, reflectionNote: 'My reflection note.' }]);
    assert.equal(compact.length, 1);
    const first = compact[0];
    assert.ok(first);
    assert.equal(first.reflection_excerpt, 'My reflection note.');
  });

  it('sorts unsorted entries newest-first and honors maxEntries in toCompactLedger', () => {
    const [newest, middle, oldest] = createDemoEntries();
    assert.ok(newest && middle && oldest);
    const unsorted = [oldest, newest, middle];

    const topOne = toCompactLedger(unsorted, 1);
    assert.equal(topOne.length, 1);
    const first = topOne[0];
    assert.ok(first);
    assert.equal(first.id, newest.id);

    const topThree = toCompactLedger(unsorted, 3);
    assert.deepEqual(
      topThree.map((e) => e.id),
      [newest.id, middle.id, oldest.id]
    );
  });

  it('round-trips full archive backup JSON and rejects invalid payloads', () => {
    const demos = createDemoEntries();
    const raw = exportFullArchiveJson(demos);
    const parsed = JSON.parse(raw);
    const restored = parseFullArchiveJson(parsed);
    assert.equal(restored.length, demos.length);
    assert.ok(restored[0] && demos[0]);
    assert.equal(restored[0].id, demos[0].id);

    assert.throws(() => parseFullArchiveJson({ bad: true }));
    assert.throws(() => parseFullArchiveJson([{ missing: 'fields' }]));
  });

  it('deduplicates IDs and normalizes invalid fields in parseFullArchiveJson', () => {
    const [base] = createDemoEntries();
    assert.ok(base);
    const dirty = {
      ...base,
      id: 'dup-1',
      analysis: {
        ...base.analysis,
        primary_archetype: 'NOT AN ARCHETYPE',
        emotional_charge: '1.8',
        loops_caught_delta: 1,
        matched_prior_ids: [],
        contradiction_receipt: { quote_a: 'only one quote', quote_b: '   ', tension: 'gap' },
      },
    };
    const duplicate = {
      ...base,
      id: 'dup-1',
      analysis: {
        ...base.analysis,
        entry_title: 'Should be skipped',
      },
    };

    const restored = parseFullArchiveJson([dirty, duplicate]);
    assert.equal(restored.length, 1);
    const first = restored[0];
    assert.ok(first);
    assert.equal(first.analysis.entry_title, base.analysis.entry_title);
    assert.equal(first.analysis.primary_archetype, '');
    assert.equal(first.analysis.emotional_charge, 1);
    assert.equal(first.analysis.loops_caught_delta, 0);
    assert.equal(first.analysis.contradiction_receipt, null);
  });

  it('validates compact ledger arrays and rejects non-arrays', () => {
    const valid = validateCompactLedger([
      {
        entry_title: 'Prior entry',
        recurring_motifs: ['late email', ''],
        emotional_charge: '0.45',
      },
    ]);
    assert.equal(valid.length, 1);
    const first = valid[0];
    assert.ok(first);
    assert.equal(first.emotional_charge, 0.45);
    assert.deepEqual(first.recurring_motifs, ['late email']);
    assert.throws(() => validateCompactLedger('not-an-array'));
  });

  it('normalizes invalid archetypes and caps/trims motifs and strings in validateCompactLedger', () => {
    const longTitle = `  ${'T'.repeat(140)}  `;
    const longMotifs = Array.from({ length: 12 }, (_, i) => `  motif-${i}-${'m'.repeat(70)}  `);
    const valid = validateCompactLedger([
      {
        id: '  x'.repeat(30),
        entry_title: longTitle,
        primary_archetype: 'UNKNOWN LENS',
        defense_mechanism: 'd'.repeat(100),
        recurring_motifs: longMotifs,
        surface_summary: 's'.repeat(450),
        reflection_excerpt: `  ${'r'.repeat(200)}  `,
        emotional_charge: -0.4,
      },
    ]);

    assert.equal(valid.length, 1);
    const first = valid[0];
    assert.ok(first);
    assert.equal(first.primary_archetype, '');
    assert.equal(first.entry_title.length, 120);
    assert.equal(first.defense_mechanism.length, 80);
    assert.equal(first.surface_summary.length, 400);
    assert.equal(first.reflection_excerpt?.length, 160);
    assert.equal(first.recurring_motifs.length, 8);
    assert.ok(first.recurring_motifs[0]);
    assert.equal(first.recurring_motifs[0].length, 60);
    assert.equal(first.emotional_charge, 0);
  });
});
