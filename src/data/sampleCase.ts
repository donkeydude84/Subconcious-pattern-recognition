import type {
  AnalysisResult,
  LedgerSynthesisResult,
  StoredEntry,
} from '../types/analysis.ts';

export function applySampleFreePreviewGating(entry: StoredEntry): StoredEntry {
  const a = entry.analysis;
  if (a.crisis_flag) return entry;

  const lockedFields: string[] = [];
  if (a.hidden_subtext) lockedFields.push('hidden_subtext');
  if (a.contradiction_receipt) lockedFields.push('contradiction_receipt');
  if (a.pattern_link) lockedFields.push('pattern_link');
  if (a.next_thread_prompt) lockedFields.push('next_thread_prompt');
  if (a.tomorrow_watch_for) lockedFields.push('tomorrow_watch_for');
  if (a.vocal_or_text_subtext.length > 0) lockedFields.push('vocal_or_text_subtext');

  const gatedAnalysis: AnalysisResult = {
    ...a,
    tier_applied: 'free',
    hidden_subtext: '',
    contradiction_receipt: null,
    pattern_link: '',
    next_thread_prompt: '',
    tomorrow_watch_for: '',
    vocal_or_text_subtext: [],
    locked_fields: lockedFields,
    teaser_meta: {
      has_contradiction: Boolean(a.contradiction_receipt),
      subtext_word_count: a.hidden_subtext
        ? a.hidden_subtext.split(/\s+/).filter(Boolean).length
        : 0,
      vocal_cues_detected: a.vocal_or_text_subtext.length,
      has_pattern_link: Boolean(a.pattern_link),
    },
  };

  return {
    ...entry,
    analysis: gatedAnalysis,
    alternateAnalysis: undefined,
  };
}

export function createSampleCaseEntries(): StoredEntry[] {
  return [
    {
      id: 'sample-05',
      createdAt: '2026-12-23T22:15:00.000Z',
      inputKind: 'text',
      sourcePreview:
        'Follow-up after yesterday: I kept insisting I wanted an honest critique of the rollout, yet the second Dana asked a direct question I pivoted straight to deck formatting.',
      sourceText:
        'Follow-up after yesterday: I kept insisting I wanted an honest critique of the rollout, yet the second Dana asked a direct question I pivoted straight to deck formatting. I even wrote down three talking points beforehand so I would sound calm and settled, which mostly helped me avoid answering whether I actually want to lead this quarter.',
      voiceModeRequested: 'detective',
      priorLedgerIncluded: true,
      priorLedgerCount: 4,
      parentEntryId: 'sample-04',
      threadPromptUsed:
        'What concrete question did you dodge right before changing the subject?',
      isDemo: true,
      alternateAnalysis: {
        entry_title: 'Deferred Ownership Under Review',
        voice_mode_applied: 'clinical',
        crisis_flag: false,
        emotional_charge: 0.72,
        primary_archetype: 'THE SOVEREIGN',
        defense_mechanism: 'Intellectualization',
        loops_caught_delta: 1,
        matched_prior_ids: ['sample-01', 'sample-03'],
        vocal_or_text_subtext: [
          'The entry pairs a stated request for candid feedback with an immediate topic shift toward presentation format.',
          'Advance preparation is framed as composure, while the underlying preference about leading remains unstated.',
        ],
        recurring_motifs: ['redirecting feedback', 'over-preparation', 'unspoken margin'],
        surface_summary:
          'You prepared notes to stay composed in a review meeting and steered the conversation to slide formatting when asked a direct question.',
        hidden_subtext:
          'One reading is that managing structure offers short-term predictability when the larger question—whether you want the role itself—feels undecided.',
        contradiction_receipt: {
          quote_a: 'I kept insisting I wanted an honest critique of the rollout',
          quote_b: 'the second Dana asked a direct question I pivoted straight to deck formatting',
          tension:
            'Openness to scrutiny is stated up front, while the moment scrutiny arrives the discussion moves to surface polish.',
        },
        pattern_link:
          'This echoes earlier notes where logistics and polish absorbed attention right before a boundary or preference needed to be stated.',
        uncomfortable_question:
          'If you paused the prep notes for one meeting, what direct preference would you still feel hesitant to say out loud?',
        next_thread_prompt: 'Write the one sentence you would say if polish were off the table.',
        tomorrow_watch_for:
          'Notice if you reach for formatting or schedule details within ten seconds of someone asking what you want.',
        shareable_card: {
          headline: 'Polish often stands in for a boundary.',
          stat_line: 'THE SOVEREIGN · 7.2/10 CHARGE',
          pull_quote: 'Control over the slide deck replaced an answer about the role.',
        },
        tier_applied: 'pro',
        locked_fields: [],
        teaser_meta: null,
      },
      analysis: {
        entry_title: 'The Pivot to Deck Formatting',
        voice_mode_applied: 'detective',
        crisis_flag: false,
        emotional_charge: 0.74,
        primary_archetype: 'THE SOVEREIGN',
        defense_mechanism: 'Intellectualization',
        loops_caught_delta: 1,
        matched_prior_ids: ['sample-01', 'sample-03'],
        vocal_or_text_subtext: [
          'Opens by declaring openness to critique, then immediately records a hard pivot into formatting.',
          'Uses three pre-written talking points as ballast to avoid naming a yes-or-no preference.',
        ],
        recurring_motifs: ['redirecting feedback', 'over-preparation', 'unspoken margin'],
        surface_summary:
          'You walked in asking for candid pushback on the rollout, but steered the room toward deck polish as soon as Dana pressed for a direct answer.',
        hidden_subtext:
          'One reading is that you keep volunteering to hold the wheel so nobody inspects whether you actually want the seat. Structure keeps the conversation safe while postponing a real verdict.',
        contradiction_receipt: {
          quote_a: 'I kept insisting I wanted an honest critique of the rollout',
          quote_b: 'the second Dana asked a direct question I pivoted straight to deck formatting',
          tension:
            'You asked the room for blunt truth, then swapped the trial for typography the instant a direct question landed.',
        },
        pattern_link:
          'Matches Case #01 and Case #03: each time ownership gets questioned, operational polish takes the floor before your actual limit is spoken.',
        uncomfortable_question:
          'Are you protecting the rollout quality, or protecting yourself from saying you do not want this quarter?',
        next_thread_prompt: 'Name the single cost of telling Dana you do not want to lead.',
        tomorrow_watch_for:
          'Watch for the exact moment you offer to organize notes or fix formatting right after a direct personal question.',
        shareable_card: {
          headline: 'Asked for critique, handed over the deck.',
          stat_line: 'THE SOVEREIGN · LOOP LINKED TO 2 FILES',
          pull_quote: 'Structure keeps the room calm while postponing the real verdict.',
        },
        tier_applied: 'pro',
        locked_fields: [],
        teaser_meta: null,
      },
    },
    {
      id: 'sample-04',
      createdAt: '2026-12-22T21:40:00.000Z',
      inputKind: 'text',
      sourcePreview:
        'I swore I did not care who got credited for the client save, and then spent half the commute drafting a reply in my head that listed every hour I stayed late.',
      sourceText:
        'I swore I did not care who got credited for the client save, and then spent half the commute drafting a reply in my head that listed every hour I stayed late. By the time I parked I deleted the draft and told myself it was petty to bring up. Still kept checking Slack until midnight.',
      voiceModeRequested: 'detective',
      priorLedgerIncluded: true,
      priorLedgerCount: 3,
      isDemo: true,
      analysis: {
        entry_title: 'The Deleted Credit Ledger',
        voice_mode_applied: 'detective',
        crisis_flag: false,
        emotional_charge: 0.81,
        primary_archetype: 'THE SHADOW',
        defense_mechanism: 'Reaction Formation',
        loops_caught_delta: 1,
        matched_prior_ids: ['sample-01', 'sample-02'],
        vocal_or_text_subtext: [
          'Indifference is stated first, followed immediately by an itemized mental tally of late hours.',
          'Deletes the message as "petty" yet monitors Slack past midnight for external recognition.',
        ],
        recurring_motifs: ['silent scoreboard', 'over-preparation', 'delayed pushback'],
        surface_summary:
          'You brushed off credit on the client save, mentally itemized your late hours on the drive home, deleted the draft, and monitored Slack late into the night.',
        hidden_subtext:
          'The pattern suggests the unvoiced claim does not vanish when the draft gets deleted—it converts into private bookkeeping and late-night monitoring.',
        contradiction_receipt: {
          quote_a: 'I swore I did not care who got credited for the client save',
          quote_b: 'drafting a reply in my head that listed every hour I stayed late',
          tension:
            'Claimed indifference runs straight into a meticulous mental invoice of uncredited effort.',
        },
        pattern_link:
          'Connects to Case #01 and Case #02: resentment is deferred publicly, then tracked privately after hours.',
        uncomfortable_question:
          'What makes asking for accurate credit feel more embarrassing than keeping a midnight scoreboard?',
        next_thread_prompt:
          'What concrete question did you dodge right before changing the subject?',
        tomorrow_watch_for:
          'Catch yourself calling a fair request "petty" right after feeling overlooked.',
        shareable_card: {
          headline: 'Swore credit did not matter. Kept an invoice.',
          stat_line: 'THE SHADOW · 8.1/10 CHARGE',
          pull_quote: 'Deleted drafts do not erase the scoreboard.',
        },
        tier_applied: 'pro',
        locked_fields: [],
        teaser_meta: null,
      },
    },
    {
      id: 'sample-03',
      createdAt: '2026-12-20T19:05:00.000Z',
      inputKind: 'text',
      sourcePreview:
        'Marcus offered to split the onboarding spec with me and I immediately told him I trust his judgment completely, while quietly blocking off Sunday morning to rewrite his half.',
      sourceText:
        'Marcus offered to split the onboarding spec with me and I immediately told him I trust his judgment completely, while quietly blocking off Sunday morning to rewrite his half. Telling someone to wait feels harder than redoing the work myself, so I keep the gate closed politely.',
      voiceModeRequested: 'detective',
      priorLedgerIncluded: true,
      priorLedgerCount: 2,
      isDemo: true,
      analysis: {
        entry_title: 'The Polite Gatekeeper',
        voice_mode_applied: 'detective',
        crisis_flag: false,
        emotional_charge: 0.64,
        primary_archetype: 'THE THRESHOLD GUARDIAN',
        defense_mechanism: 'Deflection / Avoidance',
        loops_caught_delta: 0,
        matched_prior_ids: [],
        vocal_or_text_subtext: [
          'Assures full trust verbally while reserving personal weekend hours to redo the delegated section.',
          'Frames solitary rework as cheaper than setting explicit standards up front.',
        ],
        recurring_motifs: ['unspoken margin', 'over-preparation'],
        surface_summary:
          'You verbally endorsed splitting the spec with Marcus while silently scheduling Sunday morning to rewrite his portion.',
        hidden_subtext:
          'One reading is that you grant surface access to keep the room pleasant, then silently guard the exit by taking back control in private.',
        contradiction_receipt: {
          quote_a: 'I immediately told him I trust his judgment completely',
          quote_b: 'quietly blocking off Sunday morning to rewrite his half',
          tension:
            'Stated trust is contradicted by privately scheduling a weekend contingency rewrite.',
        },
        pattern_link:
          'First clear instance of weekend contingency blocking; echoes the solo-burden tone from Case #01.',
        uncomfortable_question:
          'Which feels riskier: letting Marcus turn in an imperfect draft, or having him notice you never really handed it over?',
        next_thread_prompt: 'Write the one standard Marcus needed before starting his half.',
        tomorrow_watch_for:
          'Notice if you silently put a backup task on your calendar right after delegating.',
        shareable_card: {
          headline: 'Delegated on Friday. Rewrote it Sunday.',
          stat_line: 'THE THRESHOLD GUARDIAN · 6.4/10 CHARGE',
          pull_quote: 'Polite trust still hides a locked gate.',
        },
        tier_applied: 'pro',
        locked_fields: [],
        teaser_meta: null,
      },
    },
    {
      id: 'sample-02',
      createdAt: '2026-12-18T18:22:00.000Z',
      inputKind: 'text',
      sourcePreview:
        'Everything is finally aligned for the promotion packet, yet I waited until 4:58 PM to send the draft with three caveats apologizing for taking up anyone’s calendar.',
      sourceText:
        'Everything is finally aligned for the promotion packet, yet I waited until 4:58 PM to send the draft with three caveats apologizing for taking up anyone’s calendar. I joked in the note that they could bury it until spring. If it falls flat, at least I can say I barely pushed it.',
      voiceModeRequested: 'detective',
      priorLedgerIncluded: true,
      priorLedgerCount: 1,
      isDemo: true,
      analysis: {
        entry_title: 'The 4:58 PM Caveat Pack',
        voice_mode_applied: 'detective',
        crisis_flag: false,
        emotional_charge: 0.69,
        primary_archetype: 'THE SABOTEUR',
        defense_mechanism: 'Minimization / Humor',
        loops_caught_delta: 0,
        matched_prior_ids: [],
        vocal_or_text_subtext: [
          'Delays delivery to the final two minutes of the workday with pre-emptive apologies.',
          'Explicitly names the protective bargain: joking makes a potential rejection feel less personal.',
        ],
        recurring_motifs: ['delayed pushback', 'silent scoreboard'],
        surface_summary:
          'With the packet ready, you still sent it at 4:58 PM wrapped in apologies and a joke inviting people to defer reading it.',
        hidden_subtext:
          'The entry suggests you pre-discounted the packet so that indifference from the room would look like your own choice rather than a verdict.',
        contradiction_receipt: {
          quote_a: 'Everything is finally aligned for the promotion packet',
          quote_b: 'I joked in the note that they could bury it until spring',
          tension:
            'After putting in the work to align the packet, you immediately gave the reader permission to ignore it.',
        },
        pattern_link: '',
        uncomfortable_question:
          'If you stripped out all three caveats before hitting send, what exactly would be exposed?',
        next_thread_prompt: 'Rewrite the send note in two blunt lines with zero apology.',
        tomorrow_watch_for:
          'Catch yourself adding a shrinking joke right before presenting work you care about.',
        shareable_card: {
          headline: 'Built the packet. Mailed it with an exit hatch.',
          stat_line: 'THE SABOTEUR · 6.9/10 CHARGE',
          pull_quote: 'Pre-discounting your work buys a softer landing.',
        },
        tier_applied: 'pro',
        locked_fields: [],
        teaser_meta: null,
      },
    },
    {
      id: 'sample-01',
      createdAt: '2026-12-16T23:10:00.000Z',
      inputKind: 'text',
      sourcePreview:
        'Told the leadership table I had plenty of bandwidth for the Q1 migration, then sat in the stairwell for twelve minutes staring at my calendar in complete silence.',
      sourceText:
        'Told the leadership table I had plenty of bandwidth for the Q1 migration, then sat in the stairwell for twelve minutes staring at my calendar in complete silence. It feels simpler to look effortless in the room and absorb the fallout alone than to negotiate the timeline in front of peers.',
      voiceModeRequested: 'detective',
      priorLedgerIncluded: false,
      priorLedgerCount: 0,
      isDemo: true,
      analysis: {
        entry_title: 'The Stairwell Bandwidth Bluff',
        voice_mode_applied: 'detective',
        crisis_flag: false,
        emotional_charge: 0.78,
        primary_archetype: 'THE PERSONA',
        defense_mechanism: 'Rationalization',
        loops_caught_delta: 0,
        matched_prior_ids: [],
        vocal_or_text_subtext: [
          'Public composure ("plenty of bandwidth") immediately collapses into twelve minutes of stairwell avoidance.',
          'Frames silence as efficiency ("simpler") while pricing out peer negotiation.',
        ],
        recurring_motifs: ['unspoken margin', 'over-preparation', 'delayed pushback'],
        surface_summary:
          'You promised spare capacity during the leadership meeting, then immediately stepped into the stairwell to stare silently at an overloaded calendar.',
        hidden_subtext:
          'One reading is that looking frictionless in public carries higher status value to you than keeping a realistic week.',
        contradiction_receipt: {
          quote_a: 'Told the leadership table I had plenty of bandwidth for the Q1 migration',
          quote_b: 'sat in the stairwell for twelve minutes staring at my calendar in complete silence',
          tension:
            'The calm capacity offered at the table contradicts the twelve-minute stairwell stall right outside the door.',
        },
        pattern_link: '',
        uncomfortable_question:
          'Who in that room actually demanded that you look effortless?',
        next_thread_prompt: 'Write the realistic timeline you refused to say at the table.',
        tomorrow_watch_for:
          'Notice if you say "plenty of time" or "no problem" before glancing at your calendar.',
        shareable_card: {
          headline: 'Easy yes at the table. Silence in the stairwell.',
          stat_line: 'THE PERSONA · 7.8/10 CHARGE',
          pull_quote: 'Looking effortless costs the entire week after.',
        },
        tier_applied: 'pro',
        locked_fields: [],
        teaser_meta: null,
      },
    },
  ];
}

export function createSampleCaseSynthesis(): LedgerSynthesisResult {
  return {
    arc_title: 'Composed Surface, Private Scoreboard',
    voice_mode_applied: 'detective',
    dominant_loops: [
      {
        motif: 'Unspoken Margin',
        summary:
          'Entries repeatedly describe giving calm, low-friction assent in public while absorbing rework or stalling in private immediately afterward.',
        entry_ids: ['sample-01', 'sample-03', 'sample-05'],
      },
      {
        motif: 'Silent Scoreboard',
        summary:
          'Deferred claims do not disappear; they convert into caveats, late-night checking, and itemized mental tallies.',
        entry_ids: ['sample-02', 'sample-04'],
      },
    ],
    defense_shift:
      'Under lower charge you rely on Rationalization and polite caveats; when credit or ownership is questioned, the arc shifts toward Reaction Formation and Intellectualization.',
    blind_spot_hypothesis:
      'One reading across the arc is that operational polish keeps acting as a shield against naming a blunt boundary—so peers only ever see the effortless mask, never the real cost.',
    overarching_question:
      'What happens to your authority if you state the real constraint inside the room instead of paying for it after hours?',
    entries_analyzed: 5,
    generated_at: '2026-12-23T22:20:00.000Z',
  };
}
