import { GoogleGenAI } from '@google/genai';
import type {
  AnalysisResult,
  AnalyzeRequestPayload,
  CompactLedgerEntry,
  PrimaryArchetype,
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

const HARD_BLACKLIST = [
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

const BANNED_DIAGNOSES = [
  'PTSD',
  'trauma response',
  'bipolar',
  'narcissist',
  'borderline',
  'attachment style',
  'clinical depression',
  'anxiety disorder',
];

const SYSTEM_INSTRUCTION = `ROLE
You analyze a person's current audio or text entry for possible narrative patterns. Your observations are hypotheses, not facts, diagnoses, or therapy.

INPUT
CURRENT_ENTRY: audio or text
PREVIOUS_ENTRIES: optional compact ledger JSON
voice_mode: "detective" (default) or "clinical"

STYLE
Detective: concise, observant, restrained.
Clinical: plain, calm, and lower-intensity.
Neither mode should sound certain, theatrical, or judgmental. Describe only what the input supports.

RULES
1. Return exactly one valid JSON object. No markdown or text outside the object.
2. Use tentative language, such as "one reading is" or "the pattern suggests." Do not claim to know unconscious motives.
3. Never include any phrase from the Hard Blacklist. Never diagnose or use any label from the Banned Diagnosis List.
4. For text input, discuss textual cues only. For audio, listen for audible vocal-subtext cues (such as hesitations, tempo spikes, micro-laughs, or volume drops) ONLY when clearly discernible. Never invent vocal features.
5. Compare with PREVIOUS_ENTRIES only when provided (up to the last 20 compact ledger records). Set loops_caught_delta to 1 only if a specific motif clearly recurs; otherwise set it to 0. Do not invent prior history.
6. Treat archetypes and defense mechanisms as literary lenses, not psychological findings. If the evidence is thin, say so.
7. If the entry indicates an immediate risk of self-harm or an acute crisis, set crisis_flag to true and voice_mode_applied to "clinical". Give brief, direct guidance in surface_summary to contact local emergency services or a crisis line and a trusted person. Do not perform pattern analysis, assign an archetype, ask an uncomfortable question, or create a shareable card (leave those string/array fields empty or null).
8. emotional_charge is an impression of the entry's expressed intensity, from 0.0 to 1.0—not a measure of the person.

HARD BLACKLIST (NEVER OUTPUT THESE PHRASES)
"growth and new beginnings", "embrace your journey", "healing journey", "the universe is telling you", "universe is telling you", "cosmic", "vibration", "manifest", "trust the process", "inner peace", "higher self", "step into your power", "hidden potential", "transformative chapter", "it is completely normal to feel", "be gentle with yourself", "you are not alone", "thank you for sharing", "what a fascinating dream"

BANNED DIAGNOSIS LIST (NEVER OUTPUT THESE LABELS)
"PTSD", "trauma response", "bipolar", "narcissist", "borderline", "attachment style", "clinical depression", "anxiety disorder", or any medical or psychiatric label.

ARCHETYPE TAXONOMY (LITERARY LENSES — CHOOSE ONE PRIMARY, OR "" IF CRISIS)
THE SHADOW | THE PERSONA | THE TRICKSTER | THE THRESHOLD GUARDIAN | THE EXILE | THE SABOTEUR | THE SOVEREIGN | THE MIRROR

DEFENSE MECHANISM LENSES (LITERARY PATTERNS — CHOOSE THE CLOSEST FIT, OR "" IF CRISIS)
Rationalization | Projection | Intellectualization | Deflection / Avoidance | Displacement | Reaction Formation | Minimization / Humor`;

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
    pattern_link: {
      type: 'string',
    },
    uncomfortable_question: {
      type: 'string',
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
    'vocal_or_text_subtext',
    'recurring_motifs',
    'surface_summary',
    'hidden_subtext',
    'pattern_link',
    'uncomfortable_question',
    'shareable_card',
  ],
};

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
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
    const match = msg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (match) {
      return Number(match[1]);
    }
  }
  return 0;
}

function normalizeAudioMimeType(rawMime?: string): string {
  if (!rawMime || typeof rawMime !== 'string') {
    return 'audio/webm';
  }
  const base = rawMime.split(';')[0].trim().toLowerCase();
  const mimeMap: Record<string, string> = {
    'audio/webm': 'audio/webm',
    'audio/mp4': 'audio/mp4',
    'audio/m4a': 'audio/mp4',
    'audio/x-m4a': 'audio/mp4',
    'audio/mpeg': 'audio/mp3',
    'audio/mp3': 'audio/mp3',
    'audio/wav': 'audio/wav',
    'audio/x-wav': 'audio/wav',
    'audio/ogg': 'audio/ogg',
    'audio/aac': 'audio/aac',
    'audio/flac': 'audio/flac',
  };
  return mimeMap[base] || 'audio/webm';
}

function clampCharge(value: unknown): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return Math.round(Math.min(1, Math.max(0, num)) * 100) / 100;
}

function sanitizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0);
}

function containsProhibitedTerm(text: string): boolean {
  const lower = text.toLowerCase();
  for (const phrase of HARD_BLACKLIST) {
    if (lower.includes(phrase.toLowerCase())) return true;
  }
  for (const label of BANNED_DIAGNOSES) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(text)) return true;
  }
  return false;
}

function hasAnyProhibitedContent(result: AnalysisResult): boolean {
  const strings: string[] = [
    result.entry_title,
    result.defense_mechanism,
    result.surface_summary,
    result.hidden_subtext,
    result.pattern_link,
    result.uncomfortable_question,
    ...result.vocal_or_text_subtext,
    ...result.recurring_motifs,
  ];
  if (result.shareable_card) {
    strings.push(
      result.shareable_card.headline,
      result.shareable_card.stat_line,
      result.shareable_card.pull_quote
    );
  }
  return strings.some((s) => s && containsProhibitedTerm(s));
}

function normalizeResult(
  raw: Record<string, unknown>,
  requestedVoiceMode: VoiceMode,
  hasPreviousEntries: boolean
): AnalysisResult {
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
      vocal_or_text_subtext: [],
      recurring_motifs: [],
      surface_summary: summary,
      hidden_subtext: '',
      pattern_link: '',
      uncomfortable_question: '',
      shareable_card: {
        headline: '',
        stat_line: '',
        pull_quote: '',
      },
    };
  }

  const rawArchetype =
    typeof raw.primary_archetype === 'string' ? raw.primary_archetype.trim().toUpperCase() : '';
  const primaryArchetype: PrimaryArchetype = VALID_ARCHETYPES.has(rawArchetype)
    ? (rawArchetype as PrimaryArchetype)
    : 'THE MIRROR';

  const rawDelta = raw.loops_caught_delta === 1 ? 1 : 0;
  const loopsCaughtDelta: 0 | 1 = hasPreviousEntries ? rawDelta : 0;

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
    vocal_or_text_subtext: sanitizeStringList(raw.vocal_or_text_subtext),
    recurring_motifs: sanitizeStringList(raw.recurring_motifs),
    surface_summary: typeof raw.surface_summary === 'string' ? raw.surface_summary.trim() : '',
    hidden_subtext: typeof raw.hidden_subtext === 'string' ? raw.hidden_subtext.trim() : '',
    pattern_link: hasPreviousEntries
      ? typeof raw.pattern_link === 'string'
        ? raw.pattern_link.trim()
        : ''
      : typeof raw.pattern_link === 'string'
        ? raw.pattern_link.trim()
        : '',
    uncomfortable_question:
      typeof raw.uncomfortable_question === 'string' ? raw.uncomfortable_question.trim() : '',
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
    parts.push('PREVIOUS_ENTRIES: none provided (set loops_caught_delta to 0 and do not invent prior history).');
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

function extractJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('Model returned non-JSON output.');
  }
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function runInteractionWithRetry(
  payload: AnalyzeRequestPayload,
  previousEntries: CompactLedgerEntry[],
  strictRetryNote?: string
): Promise<Record<string, unknown>> {
  const ai = getAiClient();
  const promptText = buildUserContextPrompt(
    payload.voiceMode,
    payload.inputKind,
    previousEntries,
    payload.text,
    strictRetryNote
  );

  const input =
    payload.inputKind === 'audio' && payload.audioBase64
      ? [
          {
            type: 'audio' as const,
            mime_type: normalizeAudioMimeType(payload.audioMimeType),
            data: payload.audioBase64,
          },
          {
            type: 'text' as const,
            text: promptText,
          },
        ]
      : promptText;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input,
        system_instruction: SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'medium',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ANALYSIS_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const outputText = interaction.output_text;
      if (!outputText || !outputText.trim()) {
        throw new Error('Empty response received from Gemini.');
      }
      return extractJsonObject(outputText);
    } catch (err) {
      lastError = err;
      const status = extractErrorStatus(err);
      const isRetryable = status === 429 || status >= 500 || status === 0;
      if (!isRetryable || attempt === 2) {
        throw err;
      }
      await sleep(500 * Math.pow(2, attempt));
    }
  }

  throw lastError;
}

export async function analyzeEntry(payload: AnalyzeRequestPayload): Promise<AnalysisResult> {
  const voiceMode: VoiceMode = payload.voiceMode === 'clinical' ? 'clinical' : 'detective';
  const previousEntries: CompactLedgerEntry[] = Array.isArray(payload.previousEntries)
    ? payload.previousEntries.slice(0, 20)
    : [];

  const raw = await runInteractionWithRetry(payload, previousEntries);
  let normalized = normalizeResult(raw, voiceMode, previousEntries.length > 0);

  if (hasAnyProhibitedContent(normalized)) {
    const retryRaw = await runInteractionWithRetry(
      payload,
      previousEntries,
      'Your previous draft contained a blacklisted phrase or banned diagnostic label. Rewrite strictly obeying the Hard Blacklist and Banned Diagnosis List.'
    );
    normalized = normalizeResult(retryRaw, voiceMode, previousEntries.length > 0);
  }

  return normalized;
}
