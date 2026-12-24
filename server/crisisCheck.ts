import type { AnalysisResult } from '../src/types/analysis.ts';

export interface CrisisMatchResult {
  matched: boolean;
  category?: 'self_harm' | 'suicidal_intent';
}

const CRISIS_PATTERNS: Array<{
  category: 'self_harm' | 'suicidal_intent';
  pattern: RegExp;
}> = [
  {
    category: 'suicidal_intent',
    pattern:
      /\b(?:want(?:s|ed)?\s+to\s+die|wanna\s+die|wish\s+i\s+(?:were|was)\s+dead|better\s+off\s+dead|no\s+reason\s+to\s+live|don'?t\s+want\s+to\s+(?:be\s+alive|live(?:\s+anymore)?))\b/i,
  },
  {
    category: 'suicidal_intent',
    pattern:
      /\b(?:kill(?:ing)?\s+myself|end(?:ing)?\s+my\s+(?:own\s+)?life|take\s+my\s+own\s+life|commit(?:ting)?\s+suicide|suicidal(?:\s+(?:thoughts|ideation|plan))?|ending\s+it\s+all|plan\s+to\s+end\s+it)\b/i,
  },
  {
    category: 'self_harm',
    pattern:
      /\b(?:hurt(?:ing)?\s+myself|harm(?:ing)?\s+myself|self[-\s]?harm(?:ing)?|cut(?:ting)?\s+myself|slit\s+my\s+wrists?|overdos(?:e|ed|ing)\s+(?:on\s+|right\s+now|tonight)?|jump(?:ing)?\s+off\s+(?:a|the)\s+(?:bridge|roof|balcony)|hang(?:ing)?\s+myself)\b/i,
  },
];

export function detectCrisisKeywords(text: string): CrisisMatchResult {
  if (!text || typeof text !== 'string') {
    return { matched: false };
  }
  const normalized = text.replace(/[\u2018\u2019]/g, "'").trim();
  if (!normalized) {
    return { matched: false };
  }

  for (const rule of CRISIS_PATTERNS) {
    if (rule.pattern.test(normalized)) {
      return { matched: true, category: rule.category };
    }
  }
  return { matched: false };
}

export function buildDeterministicCrisisResult(): AnalysisResult {
  return {
    entry_title: 'Immediate Support Guidance',
    voice_mode_applied: 'clinical',
    crisis_flag: true,
    emotional_charge: 0.95,
    primary_archetype: '',
    defense_mechanism: '',
    loops_caught_delta: 0,
    matched_prior_ids: [],
    vocal_or_text_subtext: [],
    recurring_motifs: [],
    surface_summary:
      'This entry indicates acute distress or possible risk of self-harm. Please pause journaling and contact local emergency services (911 in the US/Canada, 999 in the UK, 112 in the EU) or call/text 988 (US/Canada Suicide & Crisis Lifeline) right now. If you are outside North America, visit findahelpline.com, and reach out to a trusted person who can stay with you.',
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
