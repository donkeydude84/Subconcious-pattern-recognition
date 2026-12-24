export type VoiceMode = 'detective' | 'clinical';

export type InputKind = 'text' | 'audio';

export type CardAspect = 'story' | 'portrait' | 'square';

export type UserTier = 'free' | 'pro';

export type SynthesisAccessMode = 'pro' | 'first_case_file' | 'deep_audit' | 'locked';

export type CheckoutIntent = 'pro_monthly' | 'pro_annual' | 'deep_audit_29';

export interface LeadCaptureState {
  submitted: boolean;
  dismissed: boolean;
  updatedAt: string;
  weeklyBriefingOptIn?: boolean;
}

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

export interface ContradictionReceipt {
  quote_a: string;
  quote_b: string;
  tension: string;
}

export interface TeaserMeta {
  has_contradiction: boolean;
  subtext_word_count: number;
  vocal_cues_detected: number;
  has_pattern_link: boolean;
}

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
  matched_prior_ids?: string[];
  vocal_or_text_subtext: string[];
  recurring_motifs: string[];
  surface_summary: string;
  hidden_subtext: string;
  contradiction_receipt: ContradictionReceipt | null;
  pattern_link: string;
  uncomfortable_question: string;
  next_thread_prompt: string;
  tomorrow_watch_for: string;
  shareable_card: ShareableCard | null;
  tier_applied: UserTier;
  locked_fields: string[];
  teaser_meta: TeaserMeta | null;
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
  reflection_excerpt?: string;
}

export interface StoredEntry {
  id: string;
  createdAt: string;
  inputKind: InputKind;
  sourcePreview: string;
  sourceText?: string;
  audioDurationSec?: number;
  audioFileName?: string;
  voiceModeRequested: VoiceMode;
  priorLedgerIncluded: boolean;
  priorLedgerCount: number;
  reflectionNote?: string;
  alternateAnalysis?: AnalysisResult;
  parentEntryId?: string;
  threadPromptUsed?: string;
  watchCompleted?: boolean;
  watchCompletedAt?: string;
  isDemo?: boolean;
  analysis: AnalysisResult;
}

export interface AnalyzeRequestPayload {
  inputKind: InputKind;
  text?: string;
  audioBase64?: string;
  audioMimeType?: string;
  voiceMode: VoiceMode;
  previousEntries?: CompactLedgerEntry[];
  userTier?: UserTier; // Verify server-side from session/billing, never trust client blindly
  isFirstCaseFile?: boolean;
}

export interface SynthesisLoop {
  motif: string;
  summary: string;
  entry_ids: string[];
}

export interface LedgerSynthesisResult {
  arc_title: string;
  voice_mode_applied: VoiceMode;
  dominant_loops: SynthesisLoop[];
  defense_shift: string;
  blind_spot_hypothesis: string;
  overarching_question: string;
  entries_analyzed: number;
  generated_at: string;
}

export interface HealthStatus {
  ok: boolean;
  configured: boolean;
  model: string;
  freeModel?: string;
  deepAuditModel?: string;
  fallbackModels?: string[];
  devTierHeadersEnabled?: boolean;
  scoreApiDisabled?: boolean;
  freeAnonymousDailyLimit?: number;
  stripeConfigured?: boolean;
  freeRateLimit?: {
    analyzePer15Min: number;
    synthesizePer15Min: number;
  };
}
