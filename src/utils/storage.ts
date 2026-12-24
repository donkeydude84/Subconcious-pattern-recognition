import type {
  CompactLedgerEntry,
  StoredEntry,
  VoiceMode,
} from '../types/analysis.ts';

export type ThemeMode = 'dark' | 'light';

const KEYS = {
  ENTRIES: 'subtext_entries_v1',
  THEME: 'subtext_theme',
  VOICE_MODE: 'subtext_voice_mode_v1',
  INCLUDE_LEDGER: 'subtext_include_ledger_v1',
  CUSTOM_LEDGER: 'subtext_custom_ledger_v1',
} as const;

export function loadTheme(): ThemeMode {
  try {
    const raw = window.localStorage.getItem(KEYS.THEME);
    if (raw === 'light' || raw === 'dark') {
      return raw;
    }
  } catch {
    // Fallback to dark mode if storage is unavailable
  }
  return 'dark';
}

export function saveTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(KEYS.THEME, theme);
  } catch {
    // Ignore storage write errors
  }
}

export function loadVoiceMode(): VoiceMode {
  try {
    const raw = window.localStorage.getItem(KEYS.VOICE_MODE);
    if (raw === 'clinical' || raw === 'detective') {
      return raw;
    }
  } catch {
    // Ignore
  }
  return 'detective';
}

export function saveVoiceMode(mode: VoiceMode): void {
  try {
    window.localStorage.setItem(KEYS.VOICE_MODE, mode);
  } catch {
    // Ignore
  }
}

export function loadIncludeLedger(): boolean {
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
  try {
    window.localStorage.setItem(KEYS.INCLUDE_LEDGER, String(include));
  } catch {
    // Ignore
  }
}

export function loadEntries(): StoredEntry[] {
  try {
    const raw = window.localStorage.getItem(KEYS.ENTRIES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.createdAt === 'string' &&
        Boolean(item.analysis) &&
        typeof item.analysis === 'object'
    );
  } catch {
    return [];
  }
}

export function saveEntries(entries: StoredEntry[]): void {
  try {
    window.localStorage.setItem(KEYS.ENTRIES, JSON.stringify(entries));
  } catch {
    // Ignore quota or privacy errors
  }
}

export function loadCustomLedger(): CompactLedgerEntry[] {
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

export function saveCustomLedger(entries: CompactLedgerEntry[]): void {
  try {
    if (entries.length === 0) {
      window.localStorage.removeItem(KEYS.CUSTOM_LEDGER);
    } else {
      window.localStorage.setItem(KEYS.CUSTOM_LEDGER, JSON.stringify(entries));
    }
  } catch {
    // Ignore
  }
}

export function toCompactLedger(entries: StoredEntry[]): CompactLedgerEntry[] {
  return entries
    .filter((entry) => !entry.analysis.crisis_flag)
    .slice(0, 20)
    .map((entry) => ({
      id: entry.id,
      date: entry.createdAt.slice(0, 10),
      entry_title: entry.analysis.entry_title,
      primary_archetype: entry.analysis.primary_archetype,
      defense_mechanism: entry.analysis.defense_mechanism,
      recurring_motifs: entry.analysis.recurring_motifs,
      emotional_charge: entry.analysis.emotional_charge,
      surface_summary: entry.analysis.surface_summary,
    }));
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
    return {
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `imported-${idx + 1}`,
      date:
        typeof obj.date === 'string' && obj.date.trim()
          ? obj.date.trim()
          : new Date().toISOString().slice(0, 10),
      entry_title:
        typeof obj.entry_title === 'string' && obj.entry_title.trim()
          ? obj.entry_title.trim()
          : `Prior Entry ${idx + 1}`,
      primary_archetype:
        typeof obj.primary_archetype === 'string'
          ? (obj.primary_archetype.trim().toUpperCase() as CompactLedgerEntry['primary_archetype'])
          : '',
      defense_mechanism:
        typeof obj.defense_mechanism === 'string' ? obj.defense_mechanism.trim() : '',
      recurring_motifs: Array.isArray(obj.recurring_motifs)
        ? obj.recurring_motifs
            .map((m) => (typeof m === 'string' ? m.trim() : ''))
            .filter(Boolean)
        : [],
      emotional_charge:
        typeof obj.emotional_charge === 'number' && Number.isFinite(obj.emotional_charge)
          ? Math.min(1, Math.max(0, Math.round(obj.emotional_charge * 100) / 100))
          : 0,
      surface_summary:
        typeof obj.surface_summary === 'string' ? obj.surface_summary.trim() : '',
    };
  });
}
