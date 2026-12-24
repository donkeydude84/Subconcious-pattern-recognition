import type {
  CompactLedgerEntry,
  LeadCaptureState,
  LedgerSynthesisResult,
  PrimaryArchetype,
  StoredEntry,
  UserTier,
  VoiceMode,
} from '../types/analysis.ts';

export interface PlanState {
  tier: UserTier;
  firstCaseUnlocked: boolean;
  firstCaseCompleted: boolean;
  deepAuditCredit: boolean;
}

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

const KEYS = {
  ENTRIES: 'subtext_entries_v1',
  VOICE_MODE: 'subtext_voice_mode_v1',
  INCLUDE_LEDGER: 'subtext_include_ledger_v1',
  CUSTOM_LEDGER: 'subtext_custom_ledger_v1',
  DRAFT_TEXT: 'subtext_draft_text_v1',
  SYNTHESIS: 'subtext_synthesis_v1',
  PLAN: 'subtext_plan_v1',
  LEAD: 'subtext_lead_v1',
  SESSION: 'subtext_session_v1',
} as const;

let memorySessionId: string | null = null;

function hasLocalStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function hasSessionStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined';
}

function clampCharge(value: unknown): number {
  const parsed =
    typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed)
    ? Math.min(1, Math.max(0, Math.round(parsed * 100) / 100))
    : 0;
}

function normalizeArchetype(value: unknown): PrimaryArchetype {
  if (typeof value !== 'string') return '';
  const upper = value.trim().toUpperCase();
  return VALID_ARCHETYPES.has(upper) ? (upper as PrimaryArchetype) : '';
}

function normalizeStringArray(value: unknown, maxItems = 12): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((x) => (typeof x === 'string' ? x.trim() : ''))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function loadPlanState(): PlanState {
  // Fail closed to 'free'; server entitlement remains authoritative in production
  const fallback: PlanState = {
    tier: 'free',
    firstCaseUnlocked: true,
    firstCaseCompleted: false,
    deepAuditCredit: false,
  };
  if (!hasLocalStorage()) return fallback;
  try {
    const raw = window.localStorage.getItem(KEYS.PLAN);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlanState>;
    return {
      tier: parsed?.tier === 'pro' ? 'pro' : 'free',
      firstCaseUnlocked:
        typeof parsed?.firstCaseUnlocked === 'boolean' ? parsed.firstCaseUnlocked : true,
      firstCaseCompleted: Boolean(parsed?.firstCaseCompleted),
      deepAuditCredit: Boolean(parsed?.deepAuditCredit),
    };
  } catch {
    return fallback;
  }
}

export function savePlanState(state: PlanState): boolean {
  if (!hasLocalStorage()) return false;
  try {
    window.localStorage.setItem(KEYS.PLAN, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadVoiceMode(): VoiceMode {
  if (!hasLocalStorage()) return 'detective';
  try {
    const raw = window.localStorage.getItem(KEYS.VOICE_MODE);
    if (raw === 'clinical' || raw === 'detective') {
      return raw;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'detective';
}

export function saveVoiceMode(mode: VoiceMode): void {
  if (!hasLocalStorage()) return;
  try {
    window.localStorage.setItem(KEYS.VOICE_MODE, mode);
  } catch {
    // Ignore storage write errors
  }
}

export function loadIncludeLedger(): boolean {
  if (!hasLocalStorage()) return true;
  try {
    const raw = window.localStorage.getItem(KEYS.INCLUDE_LEDGER);
    if (raw === 'false') return false;
    if (raw === 'true') return true;
  } catch {
    // Ignore
  }
  return true;
}

export function saveIncludeLedger(include: boolean): void {
  if (!hasLocalStorage()) return;
  try {
    window.localStorage.setItem(KEYS.INCLUDE_LEDGER, String(include));
  } catch {
    // Ignore
  }
}

export function loadDraftText(): string {
  if (!hasLocalStorage()) return '';
  try {
    return window.localStorage.getItem(KEYS.DRAFT_TEXT) ?? '';
  } catch {
    return '';
  }
}

export function saveDraftText(text: string): void {
  if (!hasLocalStorage()) return;
  try {
    if (!text) {
      window.localStorage.removeItem(KEYS.DRAFT_TEXT);
    } else {
      window.localStorage.setItem(KEYS.DRAFT_TEXT, text);
    }
  } catch {
    // Ignore
  }
}

export function loadSynthesis(): LedgerSynthesisResult | null {
  if (!hasLocalStorage()) return null;
  try {
    const raw = window.localStorage.getItem(KEYS.SYNTHESIS);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LedgerSynthesisResult>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.arc_title !== 'string' ||
      !Array.isArray(parsed.dominant_loops)
    ) {
      return null;
    }
    const dominant_loops = parsed.dominant_loops
      .filter((item): item is LedgerSynthesisResult['dominant_loops'][number] => {
        return Boolean(item && typeof item === 'object');
      })
      .map((item) => ({
        motif: typeof item.motif === 'string' ? item.motif.trim() : '',
        summary: typeof item.summary === 'string' ? item.summary.trim() : '',
        entry_ids: normalizeStringArray(item.entry_ids, 20),
      }))
      .filter((item) => item.motif || item.summary);

    return {
      arc_title: parsed.arc_title.trim() || 'Longitudinal Pattern Reading',
      voice_mode_applied:
        parsed.voice_mode_applied === 'clinical' ? 'clinical' : 'detective',
      dominant_loops,
      defense_shift:
        typeof parsed.defense_shift === 'string' ? parsed.defense_shift.trim() : '',
      blind_spot_hypothesis:
        typeof parsed.blind_spot_hypothesis === 'string'
          ? parsed.blind_spot_hypothesis.trim()
          : '',
      overarching_question:
        typeof parsed.overarching_question === 'string'
          ? parsed.overarching_question.trim()
          : '',
      entries_analyzed:
        typeof parsed.entries_analyzed === 'number' && Number.isFinite(parsed.entries_analyzed)
          ? Math.max(0, Math.floor(parsed.entries_analyzed))
          : 0,
      generated_at:
        typeof parsed.generated_at === 'string' && parsed.generated_at.trim()
          ? parsed.generated_at
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveSynthesis(synthesis: LedgerSynthesisResult | null): boolean {
  if (!hasLocalStorage()) return false;
  try {
    if (!synthesis) {
      window.localStorage.removeItem(KEYS.SYNTHESIS);
    } else {
      window.localStorage.setItem(KEYS.SYNTHESIS, JSON.stringify(synthesis));
    }
    return true;
  } catch {
    return false;
  }
}

export function stripEphemeralAudio<T extends StoredEntry>(entry: T): T {
  const clone = { ...(entry as unknown as Record<string, unknown>) };
  delete clone.audioBase64;
  delete clone.audioBlob;
  delete clone.audioDataUrl;
  delete clone.rawAudio;
  return clone as unknown as T;
}

function normalizeStoredEntry(entry: StoredEntry): StoredEntry {
  const cleaned = stripEphemeralAudio(entry);
  const backfillAnalysis = (a: StoredEntry['analysis']): StoredEntry['analysis'] => {
    const rawReceipt = a.contradiction_receipt as unknown;
    const contradiction_receipt =
      rawReceipt &&
      typeof rawReceipt === 'object' &&
      typeof (rawReceipt as Record<string, unknown>).quote_a === 'string' &&
      typeof (rawReceipt as Record<string, unknown>).quote_b === 'string' &&
      typeof (rawReceipt as Record<string, unknown>).tension === 'string'
        ? {
            quote_a: String((rawReceipt as Record<string, unknown>).quote_a).trim(),
            quote_b: String((rawReceipt as Record<string, unknown>).quote_b).trim(),
            tension: String((rawReceipt as Record<string, unknown>).tension).trim(),
          }
        : null;

    const validReceipt =
      contradiction_receipt &&
      contradiction_receipt.quote_a &&
      contradiction_receipt.quote_b &&
      contradiction_receipt.tension
        ? contradiction_receipt
        : null;

    const rawTeaser = a.teaser_meta as unknown;
    const teaser_meta =
      rawTeaser && typeof rawTeaser === 'object'
        ? {
            has_contradiction: Boolean(
              (rawTeaser as Record<string, unknown>).has_contradiction
            ),
            subtext_word_count:
              typeof (rawTeaser as Record<string, unknown>).subtext_word_count === 'number'
                ? Math.max(0, Number((rawTeaser as Record<string, unknown>).subtext_word_count))
                : 0,
            vocal_cues_detected:
              typeof (rawTeaser as Record<string, unknown>).vocal_cues_detected === 'number'
                ? Math.max(0, Number((rawTeaser as Record<string, unknown>).vocal_cues_detected))
                : 0,
            has_pattern_link: Boolean((rawTeaser as Record<string, unknown>).has_pattern_link),
          }
        : null;

    const rawCard = a.shareable_card as unknown;
    const shareable_card =
      rawCard && typeof rawCard === 'object'
        ? {
            headline:
              typeof (rawCard as Record<string, unknown>).headline === 'string'
                ? String((rawCard as Record<string, unknown>).headline).trim()
                : '',
            stat_line:
              typeof (rawCard as Record<string, unknown>).stat_line === 'string'
                ? String((rawCard as Record<string, unknown>).stat_line).trim()
                : '',
            pull_quote:
              typeof (rawCard as Record<string, unknown>).pull_quote === 'string'
                ? String((rawCard as Record<string, unknown>).pull_quote).trim()
                : '',
          }
        : null;

    const matched_prior_ids = normalizeStringArray(a.matched_prior_ids, 5);

    return {
      ...a,
      entry_title:
        typeof a.entry_title === 'string' && a.entry_title.trim()
          ? a.entry_title.trim()
          : 'Untitled Observation',
      voice_mode_applied: a.voice_mode_applied === 'clinical' ? 'clinical' : 'detective',
      crisis_flag: Boolean(a.crisis_flag),
      primary_archetype: normalizeArchetype(a.primary_archetype),
      defense_mechanism:
        typeof a.defense_mechanism === 'string' ? a.defense_mechanism.trim() : '',
      surface_summary: typeof a.surface_summary === 'string' ? a.surface_summary.trim() : '',
      hidden_subtext: typeof a.hidden_subtext === 'string' ? a.hidden_subtext.trim() : '',
      pattern_link: typeof a.pattern_link === 'string' ? a.pattern_link.trim() : '',
      uncomfortable_question:
        typeof a.uncomfortable_question === 'string' ? a.uncomfortable_question.trim() : '',
      matched_prior_ids,
      loops_caught_delta: a.loops_caught_delta === 1 && matched_prior_ids.length > 0 ? 1 : 0,
      vocal_or_text_subtext: normalizeStringArray(a.vocal_or_text_subtext, 8),
      recurring_motifs: normalizeStringArray(a.recurring_motifs, 8),
      contradiction_receipt: validReceipt,
      next_thread_prompt:
        typeof a.next_thread_prompt === 'string' ? a.next_thread_prompt.trim() : '',
      tomorrow_watch_for:
        typeof a.tomorrow_watch_for === 'string' ? a.tomorrow_watch_for.trim() : '',
      shareable_card,
      tier_applied: a.tier_applied === 'free' ? 'free' : 'pro',
      locked_fields: normalizeStringArray(a.locked_fields, 12),
      teaser_meta,
      emotional_charge: clampCharge(a.emotional_charge),
    };
  };

  return {
    ...cleaned,
    parentEntryId:
      typeof cleaned.parentEntryId === 'string' && cleaned.parentEntryId.trim()
        ? cleaned.parentEntryId.trim()
        : undefined,
    threadPromptUsed:
      typeof cleaned.threadPromptUsed === 'string' && cleaned.threadPromptUsed.trim()
        ? cleaned.threadPromptUsed.trim().slice(0, 240)
        : undefined,
    watchCompleted: Boolean(cleaned.watchCompleted),
    watchCompletedAt:
      typeof cleaned.watchCompletedAt === 'string' && cleaned.watchCompletedAt.trim()
        ? cleaned.watchCompletedAt
        : undefined,
    analysis: backfillAnalysis(cleaned.analysis),
    alternateAnalysis: cleaned.alternateAnalysis
      ? backfillAnalysis(cleaned.alternateAnalysis)
      : undefined,
  };
}

function isValidStoredEntry(item: unknown): item is StoredEntry {
  if (!item || typeof item !== 'object') return false;
  const obj = item as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return false;
  if (typeof obj.createdAt !== 'string' || !obj.createdAt.trim()) return false;
  if (obj.inputKind !== 'text' && obj.inputKind !== 'audio') return false;
  if (!obj.analysis || typeof obj.analysis !== 'object') return false;
  const analysis = obj.analysis as Record<string, unknown>;
  return typeof analysis.entry_title === 'string';
}

export function loadEntries(): StoredEntry[] {
  if (!hasLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(KEYS.ENTRIES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidStoredEntry).map(normalizeStoredEntry);
  } catch {
    return [];
  }
}

export function saveEntries(entries: StoredEntry[]): boolean {
  if (!hasLocalStorage()) return false;
  try {
    const sanitized = entries.map((entry) => stripEphemeralAudio(entry));
    window.localStorage.setItem(KEYS.ENTRIES, JSON.stringify(sanitized));
    return true;
  } catch {
    // Caller should warn user on false (e.g., QuotaExceededError -> prompt archive export)
    return false;
  }
}

export function loadCustomLedger(): CompactLedgerEntry[] {
  if (!hasLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(KEYS.CUSTOM_LEDGER);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return validateCompactLedger(parsed);
  } catch {
    return [];
  }
}

export function saveCustomLedger(entries: CompactLedgerEntry[]): boolean {
  if (!hasLocalStorage()) return false;
  try {
    if (entries.length === 0) {
      window.localStorage.removeItem(KEYS.CUSTOM_LEDGER);
    } else {
      window.localStorage.setItem(KEYS.CUSTOM_LEDGER, JSON.stringify(entries));
    }
    return true;
  } catch {
    return false;
  }
}

export function toCompactLedger(
  entries: StoredEntry[],
  maxEntries = 20
): CompactLedgerEntry[] {
  return [...entries]
    .filter((entry) => !entry.analysis.crisis_flag)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, Math.max(0, maxEntries))
    .map((entry) => {
      const reflection = entry.reflectionNote?.trim();
      const record: CompactLedgerEntry = {
        id: entry.id,
        date: entry.createdAt.slice(0, 10),
        entry_title: entry.analysis.entry_title,
        primary_archetype: entry.analysis.primary_archetype,
        defense_mechanism: entry.analysis.defense_mechanism,
        recurring_motifs: entry.analysis.recurring_motifs,
        emotional_charge: entry.analysis.emotional_charge,
        surface_summary: entry.analysis.surface_summary,
      };
      if (reflection) {
        record.reflection_excerpt = reflection.slice(0, 160);
      }
      return record;
    });
}

export function validateCompactLedger(input: unknown): CompactLedgerEntry[] {
  if (!Array.isArray(input)) {
    throw new Error('Ledger JSON must be an array of entry objects.');
  }
  return input.slice(0, 30).map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Item at index ${idx} is not a valid object.`);
    }
    const obj = item as Record<string, unknown>;
    const record: CompactLedgerEntry = {
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 80)
          : `imported-${idx + 1}`,
      date:
        typeof obj.date === 'string' && obj.date.trim()
          ? obj.date.trim().slice(0, 20)
          : new Date().toISOString().slice(0, 10),
      entry_title:
        typeof obj.entry_title === 'string' && obj.entry_title.trim()
          ? obj.entry_title.trim().slice(0, 120)
          : `Prior Entry ${idx + 1}`,
      primary_archetype: normalizeArchetype(obj.primary_archetype),
      defense_mechanism:
        typeof obj.defense_mechanism === 'string'
          ? obj.defense_mechanism.trim().slice(0, 80)
          : '',
      recurring_motifs: normalizeStringArray(obj.recurring_motifs, 8).map((m) =>
        m.slice(0, 60)
      ),
      emotional_charge: clampCharge(obj.emotional_charge),
      surface_summary:
        typeof obj.surface_summary === 'string'
          ? obj.surface_summary.trim().slice(0, 400)
          : '',
    };
    if (typeof obj.reflection_excerpt === 'string' && obj.reflection_excerpt.trim()) {
      record.reflection_excerpt = obj.reflection_excerpt.trim().slice(0, 160);
    }
    return record;
  });
}

export function exportFullArchiveJson(entries: StoredEntry[]): string {
  return JSON.stringify(
    {
      schema: 'subtext-archive-v1',
      exportedAt: new Date().toISOString(),
      entries: entries.map((entry) => stripEphemeralAudio(entry)),
    },
    null,
    2
  );
}

export function parseFullArchiveJson(raw: unknown): StoredEntry[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).entries)
      ? ((raw as Record<string, unknown>).entries as unknown[])
      : null;

  if (!list) {
    throw new Error('Archive file must be a Subtext backup JSON or array of entries.');
  }

  const seenIds = new Set<string>();
  const valid: StoredEntry[] = [];
  for (const item of list) {
    if (valid.length >= 500) break;
    if (!isValidStoredEntry(item)) continue;
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    valid.push(normalizeStoredEntry(item));
  }

  if (list.length > 0 && valid.length === 0) {
    throw new Error('No valid Subtext entries were found in the selected file.');
  }

  return valid;
}

export function loadLeadState(): LeadCaptureState {
  const fallback: LeadCaptureState = {
    submitted: false,
    dismissed: false,
    updatedAt: '',
    weeklyBriefingOptIn: false,
  };
  if (!hasLocalStorage()) return fallback;
  try {
    const raw = window.localStorage.getItem(KEYS.LEAD);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LeadCaptureState>;
    return {
      submitted: Boolean(parsed?.submitted),
      dismissed: Boolean(parsed?.dismissed),
      updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : '',
      weeklyBriefingOptIn: Boolean(parsed?.weeklyBriefingOptIn),
    };
  } catch {
    return fallback;
  }
}

export function saveLeadState(state: LeadCaptureState): boolean {
  if (!hasLocalStorage()) return false;
  try {
    // Store only status flags — never persist raw email addresses in localStorage
    const safeState: LeadCaptureState = {
      submitted: Boolean(state.submitted),
      dismissed: Boolean(state.dismissed),
      updatedAt: state.updatedAt || new Date().toISOString(),
      weeklyBriefingOptIn: Boolean(state.weeklyBriefingOptIn),
    };
    window.localStorage.setItem(KEYS.LEAD, JSON.stringify(safeState));
    return true;
  } catch {
    return false;
  }
}

function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sid-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function getOrCreateSessionId(): string {
  if (hasSessionStorage()) {
    try {
      const existing = window.sessionStorage.getItem(KEYS.SESSION);
      if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) {
        memorySessionId = existing;
        return existing;
      }
      const created = generateSessionId();
      window.sessionStorage.setItem(KEYS.SESSION, created);
      memorySessionId = created;
      return created;
    } catch {
      // Fall through to in-memory session ID
    }
  }
  if (!memorySessionId) {
    memorySessionId = generateSessionId();
  }
  return memorySessionId;
}

export function clearAllLocalData(): void {
  if (hasLocalStorage()) {
    for (const key of Object.values(KEYS)) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore individual storage removal errors
      }
    }
    try {
      window.localStorage.removeItem('subtext_checkout_intents_v1');
    } catch {
      // Ignore
    }
  }
  if (hasSessionStorage()) {
    try {
      window.sessionStorage.removeItem(KEYS.SESSION);
    } catch {
      // Ignore
    }
  }
  memorySessionId = null;
}
