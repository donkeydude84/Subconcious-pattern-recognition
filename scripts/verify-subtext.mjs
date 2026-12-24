import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function readSource(relPath) {
  const fullPath = path.join(root, relPath);
  assert.ok(fs.existsSync(fullPath), `Missing expected file: ${relPath}`);
  return fs.readFileSync(fullPath, 'utf8');
}

function assertWebpFile(relPath) {
  const fullPath = path.join(root, relPath);
  assert.ok(fs.existsSync(fullPath), `Missing WebP asset: ${relPath}`);
  const buf = fs.readFileSync(fullPath);
  assert.ok(buf.length > 1000, `WebP asset unexpectedly small: ${relPath} (${buf.length}B)`);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `Invalid RIFF header: ${relPath}`);
  assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `Invalid WEBP header: ${relPath}`);
}

// === PART 1: Static guardrail checks ===
const analysisSrc = readSource('server/analyzer.ts');
const analysisCodeOnly = analysisSrc
  .split('\n')
  .filter((line) => !line.trimStart().startsWith('//'))
  .join('\n');
assert.match(analysisSrc, /^import \{ GoogleGenAI \} from '@google\/genai';/m, 'Import casing must be lowercase');
assert.doesNotMatch(analysisCodeOnly, /\[redacted phrase\]/, 'Scrubber code must not leak literal [redacted phrase] tokens');
assert.match(analysisSrc, /const loopsCaughtDelta: 0 \| 1 = matchedPriorIds\.length > 0 \? 1 : 0;/, 'loops_caught_delta must depend on grounded matchedPriorIds');
assert.match(analysisSrc, /export function applyTierGating\(/, 'applyTierGating must exist');

const blacklistMatch = analysisSrc.match(/export const HARD_BLACKLIST = \[([\s\S]*?)\];/);
const diagnosesMatch = analysisSrc.match(/export const BANNED_DIAGNOSES = \[([\s\S]*?)\];/);
assert.ok(blacklistMatch && blacklistMatch[1].includes('manifest'), 'HARD_BLACKLIST must include manifest');
assert.ok(diagnosesMatch && diagnosesMatch[1].includes('gaslighting'), 'BANNED_DIAGNOSES must include gaslighting');

const storageSrc = readSource('src/utils/storage.ts');
assert.match(storageSrc, /^import type \{/m, 'storage.ts import type casing must be lowercase');
assert.match(storageSrc, /tier:\s*'free'/, 'loadPlanState fallback must fail closed to free');
assert.match(storageSrc, /parsed\?\.tier === 'pro' \? 'pro' : 'free'/, 'loadPlanState must fail closed on non-pro values');
assert.match(storageSrc, /const seenIds = new Set<string>\(\);/, 'parseFullArchiveJson must deduplicate entry IDs');
assert.match(storageSrc, /export function stripEphemeralAudio/, 'stripEphemeralAudio must exist');

const routesSrc = readSource('server/routes/analysisRouter.ts');
assert.match(routesSrc, /res\.status\(402\)/, 'TierGateError must map to HTTP 402');
assert.match(routesSrc, /res\.status\(413\)/, 'PayloadLimitError must map to HTTP 413');
assert.match(routesSrc, /SCORE_API_DISABLED/, '/api/score must be disabled with SCORE_API_DISABLED');
assert.match(routesSrc, /res\.status\(403\)/, '/api/score must return HTTP 403');
assert.match(routesSrc, /\/api\/leads/, '/api/leads endpoint must exist');
assert.match(routesSrc, /rateLimiter\.check\(/, 'Tiered rate limiting must run on API routes');

const scorePlayerSrc = readSource('src/components/CaseScorePlayer.tsx');
assert.doesNotMatch(scorePlayerSrc, /\/api\/score/, 'CaseScorePlayer must never call /api/score');

const exportSrc = readSource('src/utils/export.ts');
assert.match(exportSrc, /SUBTEXT_SHARE_URL\s*=\s*'subtext\.app'/, 'export.ts must stamp subtext.app footer URL');

const viralCardSrc = readSource('src/utils/archetypeCard.ts');
assert.match(viralCardSrc, /options\.crisisFlag/, 'archetypeCard.ts must block crisis-mode card generation');
assert.match(viralCardSrc, /RUN YOUR 60-SECOND BLIND-SPOT READ/, 'archetypeCard.ts must include acquisition watermark footer');

const upgradeSrc = readSource('src/components/UpgradeModal.tsx');
assert.match(upgradeSrc, /checkoutIntent/, 'UpgradeModal must track checkoutIntent');
const checkoutSrc = readSource('src/lib/checkoutIntent.ts');
for (const token of ['$29', '$14.99/mo', '$119/yr', 'pro_monthly', 'pro_annual', 'deep_audit_29']) {
  assert.ok(checkoutSrc.includes(token), `checkoutIntent.ts missing pricing token: ${token}`);
}

const tsconfigSrc = readSource('tsconfig.json');
assert.match(tsconfigSrc, /tsconfig\.app\.json/, 'tsconfig.json must reference tsconfig.app.json');
assert.match(tsconfigSrc, /tsconfig\.node\.json/, 'tsconfig.json must reference tsconfig.node.json');
for (const cfgPath of ['tsconfig.app.json', 'tsconfig.node.json']) {
  const cfg = readSource(cfgPath);
  assert.match(cfg, /"strict"\s*:\s*true/, `${cfgPath} must enforce strict: true`);
  assert.match(cfg, /"noUncheckedIndexedAccess"\s*:\s*true/, `${cfgPath} must enforce noUncheckedIndexedAccess: true`);
  assert.match(cfg, /"verbatimModuleSyntax"\s*:\s*true/, `${cfgPath} must enforce verbatimModuleSyntax: true`);
}

const assetsSrc = readSource('src/lib/archetypeAssets.ts');
const SLUGS = [
  'the-shadow',
  'the-persona',
  'the-trickster',
  'the-threshold-guardian',
  'the-exile',
  'the-saboteur',
  'the-sovereign',
  'the-mirror',
];
for (const slug of SLUGS) {
  assert.ok(assetsSrc.includes(slug), `archetypeAssets.ts missing slug: ${slug}`);
  assertWebpFile(`public/images/archetypes/${slug}.webp`);
  assertWebpFile(`public/images/dossier-bg/${slug}.webp`);
}

// === PART 2: Live Node 22 runtime assertions ===
const {
  applyTierGating,
  hasAnyProhibitedContent,
  normalizeResult,
  scrubProhibitedContent,
} = await import('../server/analyzer.ts');
const { loadPlanState, saveEntries } = await import('../src/utils/storage.ts');
const { createTieredRateLimiter } = await import('../server/middleware/rateLimit.ts');
const { createSampleCaseEntries, createSampleCaseSynthesis } = await import('../src/data/sampleCase.ts');

// 2a. Blacklist & diagnosis scrubbing without leaking [redacted phrase]
const dirty = normalizeResult(
  {
    entry_title: 'Manifest cosmic peace',
    voice_mode_applied: 'detective',
    crisis_flag: false,
    emotional_charge: 0.6,
    primary_archetype: 'THE SHADOW',
    defense_mechanism: 'Rationalization',
    loops_caught_delta: 0,
    matched_prior_ids: [],
    vocal_or_text_subtext: ['Sounds like gaslighting and trauma response.'],
    recurring_motifs: ['manifest'],
    surface_summary: 'Trust the process and embrace your journey.',
    hidden_subtext: 'This hints at anxiety and narcissistic defense.',
    contradiction_receipt: {
      quote_a: 'cosmic vibration',
      quote_b: 'manifest higher self',
      tension: 'Clear narcissist cue.',
    },
    pattern_link: '',
    uncomfortable_question: 'Why ignore inner peace?',
    next_thread_prompt: 'Answer without citing bipolar labels.',
    tomorrow_watch_for: 'Notice gaslighting language.',
    shareable_card: {
      headline: 'Manifesting clarity',
      stat_line: 'HEALING JOURNEY',
      pull_quote: 'Be gentle with yourself.',
    },
  },
  'detective',
  new Set()
);
const scrubbed = scrubProhibitedContent(dirty);
assert.equal(hasAnyProhibitedContent(scrubbed), false, 'scrubProhibitedContent must remove all prohibited terms');
assert.equal(JSON.stringify(scrubbed).includes('[redacted phrase]'), false, 'Scrubbed output must not contain [redacted phrase]');

// 2b. Grounded matched_prior_ids check
const hallucinated = normalizeResult(
  {
    entry_title: 'Hallucinated Link',
    voice_mode_applied: 'detective',
    crisis_flag: false,
    emotional_charge: 0.5,
    primary_archetype: 'THE MIRROR',
    loops_caught_delta: 1,
    matched_prior_ids: ['fake-id-999'],
    surface_summary: 'Summary.',
  },
  'detective',
  new Set(['real-1'])
);
assert.equal(hallucinated.loops_caught_delta, 0, 'Unmatched prior ID must force loops_caught_delta to 0');
assert.deepEqual(hallucinated.matched_prior_ids, []);

const grounded = normalizeResult(
  {
    entry_title: 'Grounded Link',
    voice_mode_applied: 'detective',
    crisis_flag: false,
    emotional_charge: 0.5,
    primary_archetype: 'THE MIRROR',
    loops_caught_delta: 1,
    matched_prior_ids: ['real-1', 'fake-id-999'],
    surface_summary: 'Summary.',
  },
  'detective',
  new Set(['real-1'])
);
assert.equal(grounded.loops_caught_delta, 1, 'Grounded prior ID must preserve loops_caught_delta === 1');
assert.deepEqual(grounded.matched_prior_ids, ['real-1']);

// 2c. applyTierGating redaction
const sampleEntries = createSampleCaseEntries();
const freeGated = applyTierGating(sampleEntries[0].analysis, 'free', false);
assert.equal(freeGated.tier_applied, 'free');
assert.equal(freeGated.hidden_subtext, '');
assert.equal(freeGated.contradiction_receipt, null);
assert.equal(freeGated.pattern_link, '');
assert.equal(freeGated.next_thread_prompt, '');
assert.equal(freeGated.tomorrow_watch_for, '');
assert.deepEqual(freeGated.vocal_or_text_subtext, []);
assert.equal(freeGated.locked_fields.length, 6);
assert.equal(freeGated.teaser_meta?.has_contradiction, true);

const firstCase = applyTierGating(sampleEntries[0].analysis, 'free', true);
assert.equal(firstCase.locked_fields.length, 0);
assert.ok(firstCase.hidden_subtext.length > 0);

const crisisGated = applyTierGating(
  { ...sampleEntries[0].analysis, crisis_flag: true, surface_summary: 'Call 988 now.' },
  'free',
  false
);
assert.equal(crisisGated.locked_fields.length, 0);
assert.equal(crisisGated.crisis_flag, true);

// 2d. Storage fail-closed + audioBase64 stripping
const store = new Map();
const prevWindow = globalThis.window;
globalThis.window = {
  localStorage: {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
};
try {
  store.set('subtext_plan_v1', '{broken-json');
  assert.equal(loadPlanState().tier, 'free', 'Corrupted plan JSON must fail closed to free');
  store.set('subtext_plan_v1', JSON.stringify({ tier: 'enterprise' }));
  assert.equal(loadPlanState().tier, 'free', 'Tampered plan tier must fail closed to free');

  const withAudio = {
    ...sampleEntries[0],
    audioBase64: 'SHOULD_NEVER_PERSIST',
    audioBlob: 'NOPE',
    rawAudio: 'NOPE',
  };
  assert.equal(saveEntries([withAudio]), true);
  const rawSaved = store.get('subtext_entries_v1') || '';
  assert.equal(rawSaved.includes('SHOULD_NEVER_PERSIST'), false, 'audioBase64 must never persist in localStorage');
  assert.equal(rawSaved.includes('audioBlob'), false, 'audioBlob must never persist in localStorage');
} finally {
  if (prevWindow === undefined) delete globalThis.window;
  else globalThis.window = prevWindow;
}

// 2e. Tiered rate limiter enforcement
const limiter = createTieredRateLimiter({
  analyze: { free: { max: 2, windowMs: 60_000 }, pro: { max: 5, windowMs: 60_000 } },
});
assert.equal(limiter.check({ ip: '1.1.1.1', sessionId: 'session-aaa', tier: 'free', scope: 'analyze', now: 1000 }).allowed, true);
assert.equal(limiter.check({ ip: '1.1.1.1', sessionId: 'session-aaa', tier: 'free', scope: 'analyze', now: 1001 }).allowed, true);
const blocked = limiter.check({ ip: '1.1.1.1', sessionId: 'session-bbb', tier: 'free', scope: 'analyze', now: 1002 });
assert.equal(blocked.allowed, false, 'IP bucket must block even if session cookie changes');
assert.equal(blocked.code, 'FREE_RATE_LIMITED');
assert.equal(blocked.upgradeRequired, true);
assert.equal(limiter.check({ ip: '1.1.1.1', sessionId: 'session-pro', tier: 'pro', scope: 'analyze', now: 1002 }).allowed, true);

// 2f. Sample case integrity (5 entries, verbatim quotes, grounded loops, 0 prohibited terms)
assert.equal(sampleEntries.length, 5);
const sampleIds = new Set(sampleEntries.map((e) => e.id));
for (const entry of sampleEntries) {
  assert.equal(hasAnyProhibitedContent(entry.analysis), false, `Sample entry ${entry.id} contains prohibited term`);
  if (entry.alternateAnalysis) {
    assert.equal(hasAnyProhibitedContent(entry.alternateAnalysis), false, `Sample alt analysis ${entry.id} contains prohibited term`);
  }
  const receipt = entry.analysis.contradiction_receipt;
  assert.ok(receipt, `Sample entry ${entry.id} must include contradiction_receipt`);
  assert.ok(entry.sourceText?.includes(receipt.quote_a), `quote_a not verbatim in ${entry.id}`);
  assert.ok(entry.sourceText?.includes(receipt.quote_b), `quote_b not verbatim in ${entry.id}`);
  for (const pid of entry.analysis.matched_prior_ids ?? []) {
    assert.ok(sampleIds.has(pid), `Sample entry ${entry.id} references unknown prior ID ${pid}`);
  }
}
const sampleSynth = createSampleCaseSynthesis();
assert.ok(sampleSynth.overarching_question.length > 10);
for (const loop of sampleSynth.dominant_loops) {
  for (const eid of loop.entry_ids) {
    assert.ok(sampleIds.has(eid), `Sample synthesis references unknown entry ID ${eid}`);
  }
}

// 2g. PWA, crisis pre-check, deep-audit, billing, and anonymous daily limit checks
readSource('server/crisisCheck.ts');
assert.match(routesSrc, /detectCrisisKeywords/, 'analysisRouter must run deterministic crisis pre-check');
assert.match(routesSrc, /\/api\/deep-audit/, 'analysisRouter must expose /api/deep-audit');
assert.match(analysisSrc, /gemini-4-carbon/, 'analyzer.ts must default deep audit model to gemini-4-carbon');
assert.match(analysisSrc, /audioBuffer\.fill\(0\)/, 'analyzer.ts must zero audioBuffer in memory after inference');

const billingSrc = readSource('server/routes/billingRouter.ts');
assert.match(billingSrc, /\/api\/billing\/checkout\/archive/, 'billingRouter must expose archive checkout');
assert.match(billingSrc, /\/api\/billing\/checkout\/deep-audit/, 'billingRouter must expose deep-audit checkout');
assert.match(billingSrc, /DEEP_AUDIT_UNLOCK_ENTRY = 10/, 'billingRouter must enforce Entry #10 unlock threshold');

const rateLimitSrc = readSource('server/middleware/rateLimit.ts');
assert.match(rateLimitSrc, /FREE_ANONYMOUS_DAILY_LIMIT/, 'rateLimit.ts must define FREE_ANONYMOUS_DAILY_LIMIT');
assert.match(rateLimitSrc, /FREE_ANONYMOUS_DAILY_MAX/, 'rateLimit.ts must honor FREE_ANONYMOUS_DAILY_MAX');

for (const rel of [
  'public/manifest.json',
  'public/sw.js',
  'public/icons/icon-192.png',
  'public/icons/icon-512.png',
  'public/icons/icon-maskable-512.png',
  'public/icons/apple-touch-icon.png',
  'public/og-card.png',
]) {
  const fullPath = path.join(root, rel);
  assert.ok(fs.existsSync(fullPath), `Missing PWA asset: ${rel}`);
  assert.ok(fs.statSync(fullPath).size > 200, `PWA asset unexpectedly small: ${rel}`);
}

const indexHtmlSrc = readSource('index.html');
assert.match(indexHtmlSrc, /rel="manifest"\s+href="\/manifest\.json"/, 'index.html must link manifest.json');
assert.match(indexHtmlSrc, /property="og:image"\s+content="\/og-card\.png"/, 'index.html must include og:image');

console.log('VERIFY_SUBTEXT: PASS (all static, asset, PWA, security, runtime, monetization & sample-case assertions succeeded)');
