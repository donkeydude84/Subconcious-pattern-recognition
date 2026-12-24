export type VoiceMode = 'detective' | 'clinical';

export type InputKind = 'text' | 'audio';

export const ARCHETYPES = [
  'THE SHADOW',
  'THE PERSONA',
  'THE TRICKSTER',
  'THE THRESHOLD GUARDIAN',
  'THE EXILE',
  'THE SABOTEUR',
  'THE SOVEREIGN',
  'THE MIRROR',
] as const;

export type PrimaryArchetype = (typeof ARCHETYPES)[number] | '';

export interface ShareableCard {
  headline: string;
  stat_line: string;
  pull_quote: string;
}

export interface AnalysisResult {
  entry_title: string;
  voice_mode_applied: VoiceMode;
  crisis_flag: boolean;
  emotional_charge: number;
  primary_archetype: PrimaryArchetype;
  defense_mechanism: string;
  loops_caught_delta: 0 | 1;
  vocal_or_text_subtext: string[];
  recurring_motifs: string[];
  surface_summary: string;
  hidden_subtext: string;
  pattern_link: string;
  uncomfortable_question: string;
  shareable_card: ShareableCard | null;
}

export interface CompactLedgerEntry {
  id: string;
  date: string;
  entry_title: string;
  primary_archetype: PrimaryArchetype;
  defense_mechanism: string;
  recurring_motifs: string[];
  emotional_charge: number;
  surface_summary: string;
}

export interface StoredEntry {
  id: string;
  createdAt: string;
  inputKind: InputKind;
  sourcePreview: string;
  audioDurationSec?: number;
  audioFileName?: string;
  voiceModeRequested: VoiceMode;
  priorLedgerIncluded: boolean;
  priorLedgerCount: number;
  analysis: AnalysisResult;
}

export interface AnalyzeRequestPayload {
  inputKind: InputKind;
  text?: string;
  audioBase64?: string;
  audioMimeType?: string;
  voiceMode: VoiceMode;
  previousEntries?: CompactLedgerEntry[];
}
