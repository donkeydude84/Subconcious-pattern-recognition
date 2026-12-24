import { GoogleGenAI } from '@google/genai';
import {
  buildDeterministicCrisisResult,
  detectCrisisKeywords,
} from './crisisCheck.ts';
import type {
  AnalysisResult,
  AnalyzeRequestPayload,
  CompactLedgerEntry,
  ContradictionReceipt,
  LedgerSynthesisResult,
  PrimaryArchetype,
  SynthesisAccessMode,
  SynthesisLoop,
  UserTier,
  VoiceMode,
} from '../src/types/analysis.ts';

const VALID_ARCHETYPES = new Set<string>([
  'THE SHADOW',
  'THE PERSONA',
  'THE TRICKSTER',
  'THE THRESHOLD GUARDIAN',
  'THE EXILE',
  'THE SABOTEUR',
  'THE SOVEREIGN',
  'THE MIRROR',
  '',
]);

export const HARD_BLACKLIST = [
  'growth and new beginnings',
  'embrace your journey',
  'healing journey',
  'the universe is telling you',
  'universe is telling you',
  'cosmic',
  'vibration',
  'manifest',
  'trust the process',
  'inner peace',
  'higher self',
  'step into your power',
  'hidden potential',
  'transformative chapter',
  'it is completely normal to feel',
  'be gentle with yourself',
  'you are not alone',
  'thank you for sharing',
  'what a fascinating dream',
];

export const BANNED_DIAGNOSES = [
  'c-ptsd',
  'PTSD',
  'trauma response',
  'bipolar',
  'narcissist',
  'narcissistic',
  'borderline',
  'attachment style',
  'clinical depression',
  'major depression',
  'depression',
  'anxiety disorder',
  'panic disorder',
  'anxiety',
  'adhd',
  'ocd',
  'personality disorder',
  'dissociative disorder',
  'psychosis',
  'manic',
  'codependent',
  'codependency',
  'gaslighting',
];

// Payload & tier safety limits
const MAX_TEXT_CHARS = 12_000;
const MAX_AUDIO_BYTES_FREE = 1_500_000; // ~60s compressed audio
const MAX_AUDIO_BYTES_PRO = 10_000_000; // ~5m compressed audio
const MAX_PRIOR_ENTRIES_FREE = 0;
const MAX_PRIOR_ENTRIES_FIRST_CASE = 3;
const MAX_PRIOR_ENTRIES_PRO = 20;
const MAX_SYNTHESIS_ENTRIES_DEEP_AUDIT = 30;

export class TierGateError extends Error {
  statusCode = 402;
  constructor(message: string) {
    super(message);
    this.name = 'TierGateError';
  }
}

export class PayloadLimitError extends Error {
  statusCode = 413;
  constructor(message: string) {
    super(message);
    this.name = 'PayloadLimitError';
  }
}

const SYSTEM_INSTRUCTION = `ROLE
You analyze a person's current audio or text entry for possible narrative patterns. Your observations are hypotheses, not facts, diagnoses, or therapy.

INPUT
CURRENT_ENTRY: audio or text
PREVIOUS_ENTRIES: optional compact ledger JSON
voice_mode: "detective" (default) or "clinical"

STYLE
Detective: sharp, observant, unsentimental, restrained—like a field notebook, not a therapist or HR memo.
Clinical: plain, calm, and lower-intensity.
Neither mode should sound certain, theatrical, or judgmental. Anchor observations in exact wording or audible cues from the entry.

RULES
1. Return exactly one valid JSON object. No markdown or text outside the object.
2. Use tentative language, such as "one reading is" or "the pattern suggests." Do not claim to know unconscious motives.
3. Never include any phrase from the Hard Blacklist. Never diagnose or use any label from the Banned Diagnosis List.
4. For text input, discuss textual cues only. For audio, listen for audible vocal-subtext cues (such as hesitations, tempo spikes, micro-laughs, or volume drops) ONLY when clearly discernible. Never invent vocal features.
5. Compare with PREVIOUS_ENTRIES only when provided (up to the last 20 compact ledger records). Set loops_caught_delta to 1 only if a specific motif clearly recurs; otherwise set it to 0. When loops_caught_delta is 1, list ONLY exact id values from PREVIOUS_ENTRIES that share the recurring motif in matched_prior_ids; otherwise set matched_prior_ids to []. Do not invent prior history or IDs.
6. Treat archetypes and defense mechanisms as literary lenses, not psychological findings. If the evidence is thin, say so.
7. CONTRADICTION RECEIPT: When the entry contains two statements, framings, or tones that pull against each other, quote two short verbatim phrases (under 18 words each) in quote_a and quote_b, and explain the friction in one crisp sentence in tension. If no genuine contradiction exists, leave quote_a, quote_b, and tension as empty strings. Never fabricate quotes.
8. NEXT THREAD & 24-HOUR WATCH: Write next_thread_prompt as a concise, direct 1-tap follow-up prompt (under 20 words) that lets the user answer uncomfortable_question in a second turn. Write tomorrow_watch_for as one concrete behavioral cue to notice in the next 24 hours.
9. CRISIS OVERRIDE: If the entry indicates an immediate risk of self-harm or an acute crisis, set crisis_flag to true and voice_mode_applied to "clinical". Give brief, direct guidance in surface_summary to contact local emergency services or a crisis line and a trusted person. Do not perform pattern analysis, assign an archetype, quote contradictions, ask an uncomfortable question, or create a shareable card (leave those string/array/object fields empty).
10. emotional_charge is an impression of the entry's expressed intensity, from 0.0 to 1.0—not a measure of the person.

HARD BLACKLIST (NEVER OUTPUT THESE PHRASES)
${HARD_BLACKLIST.map((p) => `"${p}"`).join(', ')}

BANNED DIAGNOSIS LIST (NEVER OUTPUT THESE LABELS)
${BANNED_DIAGNOSES.map((d) => `"${d}"`).join(', ')}, or any medical or psychiatric label.

ARCHETYPE TAXONOMY (LITERARY LENSES — CHOOSE ONE PRIMARY, OR "" IF CRISIS)
THE SHADOW | THE PERSONA | THE TRICKSTER | THE THRESHOLD GUARDIAN | THE EXILE | THE SABOTEUR | THE SOVEREIGN | THE MIRROR

DEFENSE MECHANISM LENSES (LITERARY PATTERNS — CHOOSE THE CLOSEST FIT, OR "" IF CRISIS)
Rationalization | Projection | Intellectualization | Deflection / Avoidance | Displacement | Reaction Formation | Minimization / Humor`;

const SYNTHESIS_SYSTEM_INSTRUCTION = `ROLE
You synthesize a sequence of compact narrative-journal ledger records into a restrained longitudinal arc hypothesis. Your observations are literary readings, not facts, diagnoses, or therapy.

STYLE
Detective: concise, observant, restrained.
Clinical: plain, calm, and lower-intensity.
Never sound certain, theatrical, or judgmental. Only reference patterns clearly supported by the provided entries.

RULES
1. Return exactly one valid JSON object. No markdown or text outside the object.
2. Use tentative language ("one reading across the arc is", "the entries suggest").
3. Never include any phrase from the Hard Blacklist or any label from the Banned Diagnosis List.
4. For every dominant loop, include ONLY exact id strings from the provided entries array in entry_ids. Never invent entry IDs or events.
5. Keep output crisp: 2 to 4 dominant loops, concise defense_shift and blind_spot_hypothesis, and one sharp overarching_question.

HARD BLACKLIST (NEVER OUTPUT THESE PHRASES)
${HARD_BLACKLIST.map((p) => `"${p}"`).join(', ')}

BANNED DIAGNOSIS LIST (NEVER OUTPUT THESE LABELS)
${BANNED_DIAGNOSES.map((d) => `"${d}"`).join(', ')}, or any medical or psychiatric label.`;

const ANALYSIS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    entry_title: {
      type: 'string',
      description: 'Concise, observant title for the entry.',
    },
    voice_mode_applied: {
      type: 'string',
      enum: ['detective', 'clinical'],
    },
    crisis_flag: {
      type: 'boolean',
    },
    emotional_charge: {
      type: 'number',
      description: 'Expressed intensity impression from 0.0 to 1.0.',
    },
    primary_archetype: {
      type: 'string',
      enum: [
        'THE SHADOW',
        'THE PERSONA',
        'THE TRICKSTER',
        'THE THRESHOLD GUARDIAN',
        'THE EXILE',
        'THE SABOTEUR',
        'THE SOVEREIGN',
        'THE MIRROR',
        '',
      ],
    },
    defense_mechanism: {
      type: 'string',
      description: 'Literary lens defense pattern, or empty string if crisis.',
    },
    loops_caught_delta: {
      type: 'integer',
      enum: [0, 1],
    },
    matched_prior_ids: {
      type: 'array',
      items: { type: 'string' },
      description: 'Exact IDs from PREVIOUS_ENTRIES matching the recurring loop, or [].',
    },
    vocal_or_text_subtext: {
      type: 'array',
      items: { type: 'string' },
    },
    recurring_motifs: {
      type: 'array',
      items: { type: 'string' },
    },
    surface_summary: {
      type: 'string',
    },
    hidden_subtext: {
      type: 'string',
    },
    contradiction_receipt: {
      type: 'object',
      properties: {
        quote_a: { type: 'string' },
        quote_b: { type: 'string' },
        tension: { type: 'string' },
      },
      required: ['quote_a', 'quote_b', 'tension'],
    },
    pattern_link: {
      type: 'string',
    },
    uncomfortable_question: {
      type: 'string',
    },
    next_thread_prompt: {
      type: 'string',
      description: 'Concise 1-tap follow-up prompt inviting a second turn.',
    },
    tomorrow_watch_for: {
      type: 'string',
      description: 'Single concrete behavioral cue to notice in the next 24 hours.',
    },
    shareable_card: {
      type: 'object',
      properties: {
        headline: { type: 'string' },
        stat_line: { type: 'string' },
        pull_quote: { type: 'string' },
      },
      required: ['headline', 'stat_line', 'pull_quote'],
    },
  },
  required: [
    'entry_title',
    'voice_mode_applied',
    'crisis_flag',
    'emotional_charge',
    'primary_archetype',
    'defense_mechanism',
    'loops_caught_delta',
    'matched_prior_ids',
    'vocal_or_text_subtext',
    'recurring_motifs',
    'surface_summary',
    'hidden_subtext',
    'contradiction_receipt',
    'pattern_link',
    'uncomfortable_question',
    'next_thread_prompt',
    'tomorrow_watch_for',
    'shareable_card',
  ],
};

const SYNTHESIS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    arc_title: { type: 'string' },
    voice_mode_applied: { type: 'string', enum: ['detective', 'clinical'] },
    dominant_loops: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          motif: { type: 'string' },
          summary: { type: 'string' },
          entry_ids: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['motif', 'summary', 'entry_ids'],
      },
    },
    defense_shift: { type: 'string' },
    blind_spot_hypothesis: { type: 'string' },
    overarching_question: { type: 'string' },
  },
  required: [
    'arc_title',
    'voice_mode_applied',
    'dominant_loops',
    'defense_shift',
    'blind_spot_hypothesis',
    'overarching_question',
  ],
};

const PER_MODEL_TIMEOUT_MS = 25_000;
const DEFAULT_FALLBACK_MODELS = ['gemini-3-flash-preview', 'gemini-3.5-flash-lite'];
const DEFAULT_FREE_MODEL = 'gemini-3.5-flash-lite';

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

export function getConfiguredModel(tier: UserTier = 'pro'): string {
  if (tier === 'free') {
    return process.env.GEMINI_FREE_MODEL?.trim() || DEFAULT_FREE_MODEL;
  }
  return process.env.GEMINI_MODEL?.trim() || 'gemini-helium';
}

export function getModelChain(tier: UserTier = 'pro'): string[] {
  const primary = getConfiguredModel(tier);
  if (tier === 'free') {
    return Array.from(new Set([primary, 'gemini-3-flash-preview']));
  }

  const rawFallbacks = process.env.GEMINI_FALLBACK_MODELS;
  let fallbacks: string[];
  if (rawFallbacks === undefined) {
    fallbacks = DEFAULT_FALLBACK_MODELS;
  } else {
    const trimmed = rawFallbacks.trim();
    if (!trimmed || trimmed.toLowerCase() === 'none') {
      fallbacks = [];
    } else {
      fallbacks = trimmed
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean);
    }
  }
  return Array.from(new Set([primary, ...fallbacks]));
}

export function getDeepAuditModel(): string {
  return process.env.GEMINI_DEEP_AUDIT_MODEL?.trim() || 'gemini-4-carbon';
}

export function getDeepAuditModelChain(): string[] {
  const primary = getDeepAuditModel();
  const rawFallbacks = process.env.GEMINI_FALLBACK_MODELS;
  if (rawFallbacks !== undefined) {
    const trimmed = rawFallbacks.trim();
    if (!trimmed || trimmed.toLowerCase() === 'none') {
      return [primary];
    }
  }
  return Array.from(new Set([primary, getConfiguredModel('pro'), ...DEFAULT_FALLBACK_MODELS]));
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add it to .env.local (or Settings > Secrets) to run live analysis.'
    );
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

export function extractErrorStatus(err: unknown): number {
  if (typeof err === 'object' && err !== null) {
    const rec = err as Record<string, unknown>;
    const rawCode = rec.statusCode ?? rec.status;
    if (typeof rawCode === 'number' && Number.isFinite(rawCode) && rawCode >= 100) {
      return rawCode;
    }
    const msg = typeof rec.message === 'string' ? rec.message : '';
    const match = msg.match(/\b(400|401|402|403|404|413|429|500|502|503|504)\b/);
    if (match) {
      return Number(match[1]);
    }
  }
  return 0;
}

export function normalizeAudioMimeType(rawMime?: string): string {
  if (!rawMime || typeof rawMime !== 'string') {
    return 'audio/webm';
  }
  const base = (rawMime.split(';')[0] ?? '').trim().toLowerCase();
  const mimeMap: Record<string, string> = {
    'audio/webm': 'audio/webm',
    'video/webm': 'audio/webm',
    'audio/mp4': 'audio/mp4',
    'video/mp4': 'audio/mp4',
    'audio/mp4a-latm': 'audio/mp4',
    'audio/m4a': 'audio/mp4',
    'audio/x-m4a': 'audio/mp4',
    'audio/mpeg': 'audio/mp3',
    'audio/mp3': 'audio/mp3',
    'audio/wav': 'audio/wav',
    'audio/x-wav': 'audio/wav',
    'audio/wave': 'audio/wav',
    'audio/ogg': 'audio/ogg',
    'audio/opus': 'audio/ogg',
    'audio/aac': 'audio/aac',
    'audio/x-aac': 'audio/aac',
    'audio/flac': 'audio/flac',
    'audio/x-flac': 'audio/flac',
  };
  return mimeMap[base] || 'audio/webm';
}

function stripBase64DataPrefix(raw: string): string {
  const commaIdx = raw.indexOf(',');
  if (raw.startsWith('data:') && commaIdx !== -1) {
    return raw.slice(commaIdx + 1).trim();
  }
  return raw.trim();
}

function estimateBase64Bytes(cleanBase64: string): number {
  const padding = cleanBase64.endsWith('==') ? 2 : cleanBase64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((cleanBase64.length * 3) / 4) - padding);
}

function clampCharge(value: unknown): number {
  const parsed =
    typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  const num = typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : 0;
  return Math.round(Math.min(1, Math.max(0, num)) * 100) / 100;
}

function sanitizeStringList(value: unknown, maxItems = 8, maxLen = 400): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === 'string' ? item.trim().slice(0, maxLen) : ''))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildDiagnosisRegex(label: string): RegExp {
  return new RegExp(`\\b${escapeRegExp(label)}\\b`, 'gi');
}

export function findProhibitedTerms(text: string): string[] {
  const hits: string[] = [];
  const lower = text.toLowerCase();
  for (const phrase of HARD_BLACKLIST) {
    if (lower.includes(phrase.toLowerCase())) {
      hits.push(phrase);
    }
  }
  for (const label of BANNED_DIAGNOSES) {
    const regex = new RegExp(`\\b${escapeRegExp(label)}\\b`, 'i');
    if (regex.test(text)) {
      hits.push(label);
    }
  }
  return Array.from(new Set(hits));
}

export function containsProhibitedTerm(text: string): boolean {
  return findProhibitedTerms(text).length > 0;
}

function collectAnalysisStrings(result: AnalysisResult): string[] {
  const strings: string[] = [
    result.entry_title,
    result.defense_mechanism,
    result.surface_summary,
    result.hidden_subtext,
    result.pattern_link,
    result.uncomfortable_question,
    result.next_thread_prompt,
    result.tomorrow_watch_for,
    ...result.vocal_or_text_subtext,
    ...result.recurring_motifs,
  ];
  if (result.contradiction_receipt) {
    strings.push(
      result.contradiction_receipt.quote_a,
      result.contradiction_receipt.quote_b,
      result.contradiction_receipt.tension
    );
  }
  if (result.shareable_card) {
    strings.push(
      result.shareable_card.headline,
      result.shareable_card.stat_line,
      result.shareable_card.pull_quote
    );
  }
  return strings;
}

export function hasAnyProhibitedContent(result: AnalysisResult): boolean {
  return collectAnalysisStrings(result).some((s) => s && containsProhibitedTerm(s));
}

function findAllProhibitedInResult(result: AnalysisResult): string[] {
  const found = new Set<string>();
  for (const s of collectAnalysisStrings(result)) {
    if (!s) continue;
    for (const term of findProhibitedTerms(s)) {
      found.add(term);
    }
  }
  return Array.from(found);
}

// Strip blacklisted clichés cleanly instead of leaking "[redacted phrase]"
function scrubText(input: string, fallback = ''): string {
  let out = input;
  for (const phrase of HARD_BLACKLIST) {
    const regex = new RegExp(`\\b${escapeRegExp(phrase)}[a-z]*[,;:.!?-]*`, 'gi');
    out = out.replace(regex, '');
  }
  for (const label of BANNED_DIAGNOSES) {
    const regex = buildDiagnosisRegex(label);
    out = out.replace(regex, 'recurring pattern');
  }
  const cleaned = out
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,;:])\1+/g, '$1')
    .replace(/^[,;:\s-]+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return cleaned || fallback;
}

export function scrubProhibitedContent(result: AnalysisResult): AnalysisResult {
  if (result.crisis_flag) {
    return {
      ...result,
      surface_summary: scrubText(
        result.surface_summary,
        'This entry suggests acute distress or risk of harm. Please contact local emergency services or a crisis line right now, and reach out to a trusted person.'
      ),
    };
  }

  const scrubbedReceipt: ContradictionReceipt | null = result.contradiction_receipt
    ? {
        quote_a: scrubText(result.contradiction_receipt.quote_a),
        quote_b: scrubText(result.contradiction_receipt.quote_b),
        tension: scrubText(result.contradiction_receipt.tension),
      }
    : null;

  const validReceipt =
    scrubbedReceipt &&
    scrubbedReceipt.quote_a &&
    scrubbedReceipt.quote_b &&
    scrubbedReceipt.tension
      ? scrubbedReceipt
      : null;

  return {
    ...result,
    entry_title: scrubText(result.entry_title, 'Untitled Observation'),
    defense_mechanism: scrubText(result.defense_mechanism),
    surface_summary: scrubText(
      result.surface_summary,
      'One reading of this entry points to an unresolved tension between what was stated and what was left unsaid.'
    ),
    hidden_subtext: scrubText(result.hidden_subtext),
    contradiction_receipt: validReceipt,
    pattern_link: scrubText(result.pattern_link),
    uncomfortable_question: scrubText(result.uncomfortable_question),
    next_thread_prompt: scrubText(result.next_thread_prompt),
    tomorrow_watch_for: scrubText(result.tomorrow_watch_for),
    vocal_or_text_subtext: result.vocal_or_text_subtext
      .map((item) => scrubText(item))
      .filter(Boolean),
    recurring_motifs: result.recurring_motifs
      .map((item) => scrubText(item))
      .filter(Boolean),
    shareable_card: result.shareable_card
      ? {
          headline: scrubText(result.shareable_card.headline),
          stat_line: scrubText(result.shareable_card.stat_line),
          pull_quote: scrubText(result.shareable_card.pull_quote),
        }
      : null,
  };
}

export function sanitizePreviousEntries(
  input: unknown,
  maxEntries = MAX_PRIOR_ENTRIES_PRO
): CompactLedgerEntry[] {
  if (!Array.isArray(input) || maxEntries <= 0) return [];
  const clean: CompactLedgerEntry[] = [];
  for (const item of input.slice(0, maxEntries)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim().slice(0, 80)
        : `prior-${clean.length + 1}`;
    const rawArch =
      typeof obj.primary_archetype === 'string'
        ? obj.primary_archetype.trim().toUpperCase()
        : '';
    const record: CompactLedgerEntry = {
      id,
      date:
        typeof obj.date === 'string' && obj.date.trim()
          ? obj.date.trim().slice(0, 20)
          : '',
      entry_title:
        typeof obj.entry_title === 'string'
          ? obj.entry_title.trim().slice(0, 120)
          : '',
      primary_archetype: VALID_ARCHETYPES.has(rawArch)
        ? (rawArch as PrimaryArchetype)
        : '',
      defense_mechanism:
        typeof obj.defense_mechanism === 'string'
          ? obj.defense_mechanism.trim().slice(0, 80)
          : '',
      recurring_motifs: sanitizeStringList(obj.recurring_motifs, 8, 60),
      emotional_charge: clampCharge(obj.emotional_charge),
      surface_summary:
        typeof obj.surface_summary === 'string'
          ? obj.surface_summary.trim().slice(0, 400)
          : '',
    };
    if (typeof obj.reflection_excerpt === 'string' && obj.reflection_excerpt.trim()) {
      record.reflection_excerpt = obj.reflection_excerpt.trim().slice(0, 160);
    }
    clean.push(record);
  }
  return clean;
}

function normalizeContradictionReceipt(raw: unknown): ContradictionReceipt | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const quote_a = typeof obj.quote_a === 'string' ? obj.quote_a.trim().slice(0, 200) : '';
  const quote_b = typeof obj.quote_b === 'string' ? obj.quote_b.trim().slice(0, 200) : '';
  const tension = typeof obj.tension === 'string' ? obj.tension.trim().slice(0, 320) : '';
  if (!quote_a || !quote_b || !tension) {
    return null;
  }
  return { quote_a, quote_b, tension };
}

export function normalizeResult(
  raw: Record<string, unknown>,
  requestedVoiceMode: VoiceMode,
  validPriorIds: Set<string>
): AnalysisResult {
  const hasPreviousEntries = validPriorIds.size > 0;
  const crisisFlag = Boolean(raw.crisis_flag);
  const voiceModeApplied: VoiceMode = crisisFlag
    ? 'clinical'
    : raw.voice_mode_applied === 'clinical' || raw.voice_mode_applied === 'detective'
      ? raw.voice_mode_applied
      : requestedVoiceMode;

  const entryTitle =
    typeof raw.entry_title === 'string' && raw.entry_title.trim()
      ? raw.entry_title.trim()
      : crisisFlag
        ? 'Immediate Support Guidance'
        : 'Untitled Observation';

  const emotionalCharge = clampCharge(raw.emotional_charge);

  if (crisisFlag) {
    const summary =
      typeof raw.surface_summary === 'string' && raw.surface_summary.trim()
        ? raw.surface_summary.trim()
        : 'This entry suggests acute distress or risk of harm. Please contact your local emergency services or a crisis line (such as 988 in the US and Canada) right now, and reach out to a trusted person who can stay with you.';

    return {
      entry_title: entryTitle,
      voice_mode_applied: 'clinical',
      crisis_flag: true,
      emotional_charge: emotionalCharge,
      primary_archetype: '',
      defense_mechanism: '',
      loops_caught_delta: 0,
      matched_prior_ids: [],
      vocal_or_text_subtext: [],
      recurring_motifs: [],
      surface_summary: summary,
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
    };
  }

  const rawArchetype =
    typeof raw.primary_archetype === 'string' ? raw.primary_archetype.trim().toUpperCase() : '';
  const primaryArchetype: PrimaryArchetype = VALID_ARCHETYPES.has(rawArchetype)
    ? (rawArchetype as PrimaryArchetype)
    : 'THE MIRROR';

  // Validate matchedPriorIds FIRST, then derive loopsCaughtDelta from it
  const rawDelta = raw.loops_caught_delta === 1 ? 1 : 0;
  const rawMatched = Array.isArray(raw.matched_prior_ids) ? raw.matched_prior_ids : [];
  const matchedPriorIds =
    hasPreviousEntries && rawDelta === 1
      ? Array.from(
          new Set(
            rawMatched
              .map((id) => (typeof id === 'string' ? id.trim() : ''))
              .filter((id) => id.length > 0 && validPriorIds.has(id))
          )
        ).slice(0, 5)
      : [];
  const loopsCaughtDelta: 0 | 1 = matchedPriorIds.length > 0 ? 1 : 0;

  const rawCard =
    raw.shareable_card && typeof raw.shareable_card === 'object'
      ? (raw.shareable_card as Record<string, unknown>)
      : null;

  return {
    entry_title: entryTitle,
    voice_mode_applied: voiceModeApplied,
    crisis_flag: false,
    emotional_charge: emotionalCharge,
    primary_archetype: primaryArchetype,
    defense_mechanism:
      typeof raw.defense_mechanism === 'string' ? raw.defense_mechanism.trim() : '',
    loops_caught_delta: loopsCaughtDelta,
    matched_prior_ids: matchedPriorIds,
    vocal_or_text_subtext: sanitizeStringList(raw.vocal_or_text_subtext, 8, 400),
    recurring_motifs: sanitizeStringList(raw.recurring_motifs, 8, 80),
    surface_summary: typeof raw.surface_summary === 'string' ? raw.surface_summary.trim() : '',
    hidden_subtext: typeof raw.hidden_subtext === 'string' ? raw.hidden_subtext.trim() : '',
    contradiction_receipt: normalizeContradictionReceipt(raw.contradiction_receipt),
    pattern_link: hasPreviousEntries
      ? typeof raw.pattern_link === 'string'
        ? raw.pattern_link.trim()
        : ''
      : '',
    uncomfortable_question:
      typeof raw.uncomfortable_question === 'string' ? raw.uncomfortable_question.trim() : '',
    next_thread_prompt:
      typeof raw.next_thread_prompt === 'string'
        ? raw.next_thread_prompt.trim().slice(0, 220)
        : '',
    tomorrow_watch_for:
      typeof raw.tomorrow_watch_for === 'string'
        ? raw.tomorrow_watch_for.trim().slice(0, 240)
        : '',
    shareable_card: rawCard
      ? {
          headline: typeof rawCard.headline === 'string' ? rawCard.headline.trim() : '',
          stat_line: typeof rawCard.stat_line === 'string' ? rawCard.stat_line.trim() : '',
          pull_quote: typeof rawCard.pull_quote === 'string' ? rawCard.pull_quote.trim() : '',
        }
      : {
          headline: '',
          stat_line: '',
          pull_quote: '',
        },
    tier_applied: 'pro',
    locked_fields: [],
    teaser_meta: null,
  };
}

// Server-side monetization gating: never leak locked strings over the wire
export function applyTierGating(
  result: AnalysisResult,
  tier: UserTier,
  isFirstCaseFile = false
): AnalysisResult {
  // Never paywall crisis guidance, Pro users, or the Day-1 First Case File hook
  if (result.crisis_flag || tier === 'pro' || isFirstCaseFile) {
    return {
      ...result,
      tier_applied: tier,
      locked_fields: [],
      teaser_meta: null,
    };
  }

  const lockedFields: string[] = [];
  if (result.hidden_subtext) lockedFields.push('hidden_subtext');
  if (result.contradiction_receipt) lockedFields.push('contradiction_receipt');
  if (result.pattern_link) lockedFields.push('pattern_link');
  if (result.next_thread_prompt) lockedFields.push('next_thread_prompt');
  if (result.tomorrow_watch_for) lockedFields.push('tomorrow_watch_for');
  if (result.vocal_or_text_subtext.length > 0) lockedFields.push('vocal_or_text_subtext');

  return {
    ...result,
    tier_applied: 'free',
    hidden_subtext: '',
    contradiction_receipt: null,
    pattern_link: '',
    next_thread_prompt: '',
    tomorrow_watch_for: '',
    vocal_or_text_subtext: [],
    locked_fields: lockedFields,
    teaser_meta: {
      has_contradiction: Boolean(result.contradiction_receipt),
      subtext_word_count: result.hidden_subtext
        ? result.hidden_subtext.split(/\s+/).filter(Boolean).length
        : 0,
      vocal_cues_detected: result.vocal_or_text_subtext.length,
      has_pattern_link: Boolean(result.pattern_link),
    },
  };
}

function buildUserContextPrompt(
  voiceMode: VoiceMode,
  inputKind: 'text' | 'audio',
  previousEntries: CompactLedgerEntry[],
  textEntry?: string,
  strictRetryNote?: string
): string {
  const parts: string[] = [];
  parts.push(`voice_mode: "${voiceMode}"`);
  parts.push(`CURRENT_ENTRY_MODALITY: ${inputKind}`);

  if (previousEntries.length > 0) {
    parts.push(`PREVIOUS_ENTRIES:\n${JSON.stringify(previousEntries)}`);
  } else {
    parts.push(
      'PREVIOUS_ENTRIES: none provided (set loops_caught_delta to 0, matched_prior_ids to [], pattern_link to "", and do not invent prior history).'
    );
  }

  if (inputKind === 'text' && textEntry) {
    parts.push(`CURRENT_ENTRY:\n${textEntry}`);
  } else {
    parts.push(
      'CURRENT_ENTRY: Attached audio recording. Listen carefully and describe audible cues only when clearly discernible; never invent vocal features.'
    );
  }

  if (strictRetryNote) {
    parts.push(`COMPLIANCE_REMINDER: ${strictRetryNote}`);
  }

  return parts.join('\n\n');
}

export function extractJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall through to bracket extraction
  }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    const parsed = JSON.parse(trimmed.slice(start, end + 1));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  }
  throw new Error('Model returned non-JSON output.');
}

async function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Request aborted.', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Request aborted.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function isPerModelTimeout(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { name?: string; message?: string };
  const msg = typeof rec.message === 'string' ? rec.message.toLowerCase() : '';
  return (
    rec.name === 'TimeoutError' ||
    msg.includes('timed out') ||
    msg.includes('due to timeout') ||
    msg.includes('timeout')
  );
}

export function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  if (isPerModelTimeout(err)) return false;
  const rec = err as { name?: string; message?: string };
  return (
    rec.name === 'AbortError' ||
    (typeof rec.message === 'string' && rec.message.toLowerCase().includes('aborted'))
  );
}

async function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    throw new DOMException('Request aborted.', 'AbortError');
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException('Request aborted.', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

async function runInteractionWithRetry(
  params: {
    input:
      | string
      | Array<
          | { type: 'audio'; mime_type: string; data: string }
          | { type: 'text'; text: string }
        >;
    systemInstruction: string;
    schema: Record<string, unknown>;
    tier: UserTier;
    enableThinking: boolean;
    modelChain?: string[];
  },
  signal?: AbortSignal
): Promise<Record<string, unknown>> {
  const ai = getAiClient();
  const models = params.modelChain && params.modelChain.length > 0 ? params.modelChain : getModelChain(params.tier);

  let lastError: unknown;
  for (let modelIdx = 0; modelIdx < models.length; modelIdx++) {
    const model = models[modelIdx];
    if (!model) continue;
    const hasMoreModels = modelIdx < models.length - 1;
    const maxAttempts = hasMoreModels ? 1 : 2;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (signal?.aborted) {
        throw new DOMException('Request aborted.', 'AbortError');
      }
      const perModelController = new AbortController();
      let perModelTimedOut = false;
      const onOuterAbort = () => {
        perModelController.abort(
          signal?.reason instanceof Error
            ? signal.reason
            : new DOMException('Request aborted.', 'AbortError')
        );
      };
      signal?.addEventListener('abort', onOuterAbort, { once: true });
      const perModelTimer = setTimeout(() => {
        perModelTimedOut = true;
        perModelController.abort(
          new DOMException(
            `Model ${model} timed out after ${PER_MODEL_TIMEOUT_MS}ms.`,
            'TimeoutError'
          )
        );
      }, PER_MODEL_TIMEOUT_MS);

      try {
        const callPromise = ai.interactions.create(
          {
            model,
            input: params.input,
            system_instruction: params.systemInstruction,
            ...(params.enableThinking
              ? { generation_config: { thinking_level: 'medium' } }
              : {}),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: params.schema,
            },
            store: false,
          },
          {
            timeout_ms: PER_MODEL_TIMEOUT_MS,
            maxRetries: 0,
            retries: { strategy: 'none' },
            // @google/genai ignores timeout_ms when fetch_options.signal is passed,
            // so perModelController enforces PER_MODEL_TIMEOUT_MS directly.
            fetch_options: { signal: perModelController.signal },
          }
        );

        const interaction = await raceWithAbort(callPromise, perModelController.signal);
        const outputText = interaction.output_text;
        if (!outputText || !outputText.trim()) {
          throw new Error('Empty response received from Gemini.');
        }
        return extractJsonObject(outputText);
      } catch (err) {
        const timeoutErr = perModelTimedOut || isPerModelTimeout(err);
        const effectiveErr =
          perModelTimedOut && !isPerModelTimeout(err)
            ? new DOMException(
                `Model ${model} timed out after ${PER_MODEL_TIMEOUT_MS}ms.`,
                'TimeoutError'
              )
            : err;
        lastError = effectiveErr;
        // Only abort immediately on outer cancellation or non-timeout AbortErrors
        if (signal?.aborted || (!timeoutErr && isAbortError(effectiveErr))) {
          throw effectiveErr;
        }
        const status = extractErrorStatus(effectiveErr);
        if (status === 401 || status === 403) {
          throw effectiveErr;
        }
        const isFallbackable =
          status === 429 ||
          status === 503 ||
          status === 404 ||
          status === 500 ||
          status === 502 ||
          status === 504 ||
          timeoutErr;

        if (isFallbackable && hasMoreModels) {
          console.warn(
            `Model ${model} unavailable (${status || (timeoutErr ? 'timeout' : 'error')}), trying next fallback...`
          );
          break;
        }

        const isFinalTransient =
          !hasMoreModels &&
          attempt === 0 &&
          (status === 500 || status === 502 || status === 504);
        if (isFinalTransient) {
          await sleep(600, signal);
          continue;
        }

        throw effectiveErr;
      } finally {
        clearTimeout(perModelTimer);
        signal?.removeEventListener('abort', onOuterAbort);
      }
    }
  }

  throw lastError;
}

export async function analyzeEntry(
  payload: AnalyzeRequestPayload,
  signal?: AbortSignal
): Promise<AnalysisResult> {
  const tier: UserTier = payload.userTier === 'pro' ? 'pro' : 'free';
  const isFirstCaseFile = Boolean(payload.isFirstCaseFile);
  const voiceMode: VoiceMode = payload.voiceMode === 'clinical' ? 'clinical' : 'detective';

  // Enforce strict text and audio byte caps before calling Gemini
  const cleanText = typeof payload.text === 'string' ? payload.text.trim() : '';
  if (payload.inputKind === 'text') {
    if (!cleanText) {
      throw new Error('Text entry cannot be empty.');
    }
    if (cleanText.length > MAX_TEXT_CHARS) {
      throw new PayloadLimitError(
        `Entry exceeds the ${MAX_TEXT_CHARS.toLocaleString()} character limit.`
      );
    }
    // Deterministic crisis pre-check runs BEFORE calling Gemini
    if (detectCrisisKeywords(cleanText).matched) {
      return buildDeterministicCrisisResult();
    }
  }

  let cleanAudioBase64: string | undefined;
  let audioBuffer: Buffer | null = null;
  if (payload.inputKind === 'audio') {
    if (!payload.audioBase64 || typeof payload.audioBase64 !== 'string') {
      throw new Error('Audio payload is missing.');
    }
    cleanAudioBase64 = stripBase64DataPrefix(payload.audioBase64);
    const maxBytes = tier === 'pro' ? MAX_AUDIO_BYTES_PRO : MAX_AUDIO_BYTES_FREE;
    const estBytes = estimateBase64Bytes(cleanAudioBase64);
    if (estBytes === 0) {
      throw new Error('Audio payload is empty.');
    }
    // Decode in memory to verify actual byte length, then zero & discard immediately in finally
    audioBuffer = Buffer.from(cleanAudioBase64, 'base64');
    if (audioBuffer.byteLength === 0) {
      audioBuffer.fill(0);
      audioBuffer = null;
      throw new Error('Audio payload is empty.');
    }
    if (audioBuffer.byteLength > maxBytes) {
      audioBuffer.fill(0);
      audioBuffer = null;
      throw new PayloadLimitError(
        tier === 'free'
          ? 'Free audio entries are capped at ~60 seconds (1.5 MB). Upgrade to Pro for 5-minute recordings.'
          : 'Audio recording exceeds the 10 MB (~5 minute) limit.'
      );
    }
  }

  // Cap ledger context by tier to protect input-token margins
  const maxPrior =
    tier === 'pro'
      ? MAX_PRIOR_ENTRIES_PRO
      : isFirstCaseFile
        ? MAX_PRIOR_ENTRIES_FIRST_CASE
        : MAX_PRIOR_ENTRIES_FREE;
  const previousEntries = sanitizePreviousEntries(payload.previousEntries, maxPrior);
  const validPriorIds = new Set(previousEntries.map((e) => e.id));

  // Give Pro & Day-1 First Case File the full model + medium thinking
  const effectiveModelTier: UserTier = tier === 'pro' || isFirstCaseFile ? 'pro' : 'free';
  const enableThinking = tier === 'pro' || isFirstCaseFile;

  const buildInput = (strictRetryNote?: string) => {
    const promptText = buildUserContextPrompt(
      voiceMode,
      payload.inputKind,
      previousEntries,
      cleanText,
      strictRetryNote
    );
    return payload.inputKind === 'audio' && cleanAudioBase64
      ? [
          {
            type: 'audio' as const,
            mime_type: normalizeAudioMimeType(payload.audioMimeType),
            data: cleanAudioBase64,
          },
          {
            type: 'text' as const,
            text: promptText,
          },
        ]
      : promptText;
  };

  try {
    const raw = await runInteractionWithRetry(
      {
        input: buildInput(),
        systemInstruction: SYSTEM_INSTRUCTION,
        schema: ANALYSIS_RESPONSE_SCHEMA,
        tier: effectiveModelTier,
        enableThinking,
      },
      signal
    );

    let normalized = normalizeResult(raw, voiceMode, validPriorIds);

    if (hasAnyProhibitedContent(normalized)) {
      const offending = findAllProhibitedInResult(normalized);
      const retryRaw = await runInteractionWithRetry(
        {
          input: buildInput(
            `Your previous draft contained prohibited terms (${offending.join(', ')}). Rewrite strictly obeying the Hard Blacklist and Banned Diagnosis List.`
          ),
          systemInstruction: SYSTEM_INSTRUCTION,
          schema: ANALYSIS_RESPONSE_SCHEMA,
          tier: effectiveModelTier,
          enableThinking,
        },
        signal
      );
      normalized = normalizeResult(retryRaw, voiceMode, validPriorIds);

      if (hasAnyProhibitedContent(normalized)) {
        normalized = scrubProhibitedContent(normalized);
      }
    }

    return applyTierGating(normalized, tier, isFirstCaseFile);
  } finally {
    // Discard in-memory audio buffers immediately after inference
    if (audioBuffer) {
      audioBuffer.fill(0);
      audioBuffer = null;
    }
    cleanAudioBase64 = undefined;
  }
}

function normalizeSynthesis(
  raw: Record<string, unknown>,
  voiceMode: VoiceMode,
  validIds: Set<string>,
  entryCount: number
): LedgerSynthesisResult {
  const rawLoops = Array.isArray(raw.dominant_loops) ? raw.dominant_loops : [];
  const dominantLoops: SynthesisLoop[] = [];
  for (const item of rawLoops.slice(0, 5)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const motif = typeof rec.motif === 'string' ? scrubText(rec.motif) : '';
    const summary = typeof rec.summary === 'string' ? scrubText(rec.summary) : '';
    if (!motif && !summary) continue;
    const entryIds = Array.isArray(rec.entry_ids)
      ? Array.from(
          new Set(
            rec.entry_ids
              .map((id) => (typeof id === 'string' ? id.trim() : ''))
              .filter((id) => id && validIds.has(id))
          )
        ).slice(0, 10)
      : [];
    dominantLoops.push({ motif, summary, entry_ids: entryIds });
  }

  const applied: VoiceMode =
    raw.voice_mode_applied === 'clinical' || raw.voice_mode_applied === 'detective'
      ? raw.voice_mode_applied
      : voiceMode;

  return {
    arc_title:
      typeof raw.arc_title === 'string' && raw.arc_title.trim()
        ? scrubText(raw.arc_title, 'Longitudinal Pattern Reading')
        : 'Longitudinal Pattern Reading',
    voice_mode_applied: applied,
    dominant_loops: dominantLoops,
    defense_shift:
      typeof raw.defense_shift === 'string' ? scrubText(raw.defense_shift) : '',
    blind_spot_hypothesis:
      typeof raw.blind_spot_hypothesis === 'string'
        ? scrubText(raw.blind_spot_hypothesis)
        : '',
    overarching_question:
      typeof raw.overarching_question === 'string'
        ? scrubText(raw.overarching_question)
        : '',
    entries_analyzed: entryCount,
    generated_at: new Date().toISOString(),
  };
}

export interface SynthesizeOptions {
  userTier?: UserTier;
  accessMode?: SynthesisAccessMode;
  signal?: AbortSignal;
  modelChain?: string[];
}

export async function synthesizeLedger(
  rawEntries: CompactLedgerEntry[],
  requestedVoiceMode: VoiceMode,
  signalOrOptions?: AbortSignal | SynthesizeOptions
): Promise<LedgerSynthesisResult> {
  const isAbortSignal =
    signalOrOptions && typeof (signalOrOptions as AbortSignal).aborted === 'boolean';
  const options: SynthesizeOptions = isAbortSignal
    ? { signal: signalOrOptions as AbortSignal, userTier: 'pro', accessMode: 'pro' }
    : (signalOrOptions as SynthesizeOptions) ?? {};

  const tier: UserTier = options.userTier === 'pro' ? 'pro' : 'free';
  const accessMode: SynthesisAccessMode = options.accessMode ?? (tier === 'pro' ? 'pro' : 'locked');
  const signal = options.signal;

  if (tier !== 'pro' && accessMode !== 'first_case_file' && accessMode !== 'deep_audit') {
    throw new TierGateError(
      'Longitudinal Arc Synthesis is a Pro feature (or unlocked via First Case File / $29 Deep Audit).'
    );
  }

  const maxEntries =
    accessMode === 'deep_audit'
      ? MAX_SYNTHESIS_ENTRIES_DEEP_AUDIT
      : accessMode === 'first_case_file'
        ? MAX_PRIOR_ENTRIES_FIRST_CASE
        : MAX_PRIOR_ENTRIES_PRO;

  const voiceMode: VoiceMode = requestedVoiceMode === 'clinical' ? 'clinical' : 'detective';
  const entries = sanitizePreviousEntries(rawEntries, maxEntries);
  if (entries.length < 2) {
    throw new Error('At least 2 entries are required to synthesize a longitudinal arc.');
  }
  const validIds = new Set(entries.map((e) => e.id));

  const buildPrompt = (retryNote?: string) => {
    const parts = [
      `voice_mode: "${voiceMode}"`,
      `ENTRIES (${entries.length}):\n${JSON.stringify(entries)}`,
    ];
    if (retryNote) {
      parts.push(`COMPLIANCE_REMINDER: ${retryNote}`);
    }
    return parts.join('\n\n');
  };

  const raw = await runInteractionWithRetry(
    {
      input: buildPrompt(),
      systemInstruction: SYNTHESIS_SYSTEM_INSTRUCTION,
      schema: SYNTHESIS_RESPONSE_SCHEMA,
      tier: 'pro',
      enableThinking: true,
      modelChain: options.modelChain,
    },
    signal
  );

  const checkStrings = [
    raw.arc_title,
    raw.defense_shift,
    raw.blind_spot_hypothesis,
    raw.overarching_question,
  ]
    .filter((x): x is string => typeof x === 'string')
    .concat(
      Array.isArray(raw.dominant_loops)
        ? raw.dominant_loops.flatMap((l) =>
            l && typeof l === 'object'
              ? [
                  String((l as Record<string, unknown>).motif ?? ''),
                  String((l as Record<string, unknown>).summary ?? ''),
                ]
              : []
          )
        : []
    );

  const offending = Array.from(
    new Set(checkStrings.flatMap((s) => findProhibitedTerms(s)))
  );

  if (offending.length > 0) {
    const retryRaw = await runInteractionWithRetry(
      {
        input: buildPrompt(
          `Your previous draft contained prohibited terms (${offending.join(', ')}). Rewrite strictly obeying the Hard Blacklist and Banned Diagnosis List.`
        ),
        systemInstruction: SYNTHESIS_SYSTEM_INSTRUCTION,
        schema: SYNTHESIS_RESPONSE_SCHEMA,
        tier: 'pro',
        enableThinking: true,
        modelChain: options.modelChain,
      },
      signal
    );
    return normalizeSynthesis(retryRaw, voiceMode, validIds, entries.length);
  }

  return normalizeSynthesis(raw, voiceMode, validIds, entries.length);
}

export async function runDeepAudit(
  rawEntries: CompactLedgerEntry[],
  requestedVoiceMode: VoiceMode,
  options: Omit<SynthesizeOptions, 'modelChain'> = {}
): Promise<LedgerSynthesisResult> {
  return synthesizeLedger(rawEntries, requestedVoiceMode, {
    ...options,
    accessMode:
      options.accessMode === 'deep_audit' || options.userTier === 'pro'
        ? options.accessMode ?? 'deep_audit'
        : 'locked',
    modelChain: getDeepAuditModelChain(),
  });
}
