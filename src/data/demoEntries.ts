import type { LedgerSynthesisResult, StoredEntry } from '../types/analysis.ts';

function daysAgoIso(daysAgo: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function createDemoEntries(): StoredEntry[] {
  const entry01: StoredEntry = {
    id: 'demo-01',
    createdAt: daysAgoIso(6, 22, 14),
    inputKind: 'text',
    sourcePreview:
      'I told everyone at the table that I was fine taking on the redesign by myself, even though my calendar is already full through Friday.',
    sourceText:
      'I told everyone at the table that I was fine taking on the redesign by myself, even though my calendar is already full through Friday. Right after the meeting ended I walked to the stairwell and stared at my phone for ten minutes without opening a single message. It is easier to look composed and overcommitted than to admit I have no margin left.',
    voiceModeRequested: 'detective',
    priorLedgerIncluded: false,
    priorLedgerCount: 0,
    isDemo: true,
    analysis: {
      entry_title: 'The Stairwell Pause',
      voice_mode_applied: 'detective',
      crisis_flag: false,
      emotional_charge: 0.58,
      primary_archetype: 'THE PERSONA',
      defense_mechanism: 'Rationalization',
      loops_caught_delta: 0,
      matched_prior_ids: [],
      vocal_or_text_subtext: [
        'Immediate concession ("fine taking on... by myself") sits beside an explicit capacity fact ("already full through Friday").',
        'Ten unengaged minutes on a dark screen suggests an unscheduled decompression ritual right after performing ease.',
        'The closing sentence trades candor for status: "composed and overcommitted" is framed as the safer posture.',
      ],
      recurring_motifs: ['staring at phone', 'refusing help', 'composure as armor'],
      surface_summary:
        'You accepted a solo redesign despite a packed week, stepped into a stairwell afterward, and spent ten minutes looking at your phone without opening anything.',
      hidden_subtext:
        'One reading is that competence is functioning as a shield here. Saying yes preserves the image of someone who carries weight effortlessly, while the stairwell absorbs the friction that never made it to the meeting table.',
      contradiction_receipt: {
        quote_a: 'fine taking on the redesign by myself',
        quote_b: 'my calendar is already full through Friday',
        tension:
          'Public consent overrides a stated scheduling limit within the same sentence, pushing the collision into the stairwell afterward.',
      },
      pattern_link: '',
      uncomfortable_question:
        'If you had said "I do not have margin until Monday," what specific reaction were you trying to keep off the table?',
      next_thread_prompt: 'Name the reaction you expected if you had said Monday.',
      tomorrow_watch_for:
        'Notice the exact moment you start saying "I am fine handling it" before checking your actual calendar.',
      shareable_card: {
        headline: 'Composed in the room. Unplugged in the stairwell.',
        stat_line: 'ENTRY #01 · SOLO OVERCOMMITMENT · NO PRIOR LINK',
        pull_quote:
          'It is easier to look composed and overcommitted than to admit there is no margin left.',
      },
      tier_applied: 'pro',
      locked_fields: [],
      teaser_meta: null,
    },
    alternateAnalysis: {
      entry_title: 'The Stairwell Pause',
      voice_mode_applied: 'clinical',
      crisis_flag: false,
      emotional_charge: 0.56,
      primary_archetype: 'THE PERSONA',
      defense_mechanism: 'Rationalization',
      loops_caught_delta: 0,
      matched_prior_ids: [],
      vocal_or_text_subtext: [
        'Verbal agreement conflicts with the stated calendar constraint in the same sentence.',
        'Withdrawal to a quiet stairwell immediately follows public commitment.',
        'The phrase "easier to look composed" describes a deliberate trade-off rather than oversight.',
      ],
      recurring_motifs: ['staring at phone', 'refusing help', 'composure as armor'],
      surface_summary:
        'The entry reports agreeing to handle a redesign alone despite limited availability, followed by ten quiet minutes in a stairwell holding an unopened phone.',
      hidden_subtext:
        'The text suggests a preference for managing appearance in the group setting, shifting the cost of overload to private downtime afterward.',
      contradiction_receipt: {
        quote_a: 'fine taking on the redesign by myself',
        quote_b: 'admit I have no margin left',
        tension:
          'The spoken commitment asserts readiness while the closing remark acknowledges there is no remaining capacity.',
      },
      pattern_link: '',
      uncomfortable_question:
        'What concrete evidence tells you that naming a full calendar would have been worse than absorbing the extra work?',
      next_thread_prompt: 'Write what happened the last time you declined extra scope.',
      tomorrow_watch_for:
        'Observe any pause between a request landing and your reflex agreement.',
      shareable_card: {
        headline: 'Composed in the room. Unplugged in the stairwell.',
        stat_line: 'ENTRY #01 · CAPACITY GAP OBSERVED',
        pull_quote:
          'The group sees agreement; the stairwell records the remaining bandwidth.',
      },
      tier_applied: 'pro',
      locked_fields: [],
      teaser_meta: null,
    },
  };

  const entry02: StoredEntry = {
    id: 'demo-02',
    createdAt: daysAgoIso(3, 21, 47),
    inputKind: 'audio',
    sourcePreview: 'Bedside capture',
    audioDurationSec: 74,
    audioFileName: 'Bedside capture (sample)',
    voiceModeRequested: 'detective',
    priorLedgerIncluded: true,
    priorLedgerCount: 1,
    isDemo: true,
    analysis: {
      entry_title: 'Faster Alone',
      voice_mode_applied: 'detective',
      crisis_flag: false,
      emotional_charge: 0.74,
      primary_archetype: 'THE SABOTEUR',
      defense_mechanism: 'Minimization / Humor',
      loops_caught_delta: 1,
      matched_prior_ids: ['demo-01'],
      vocal_or_text_subtext: [
        'A brief clipped micro-laugh lands immediately before the words "faster alone," softening a flat dismissal of support.',
        'Tempo accelerates while describing the unrequested deck rewrite, then drops into a slower, flatter register at the car detail.',
        'Audible exhale preceding "fifteen minutes after work" hints at lingering tension even once the workday officially stopped.',
      ],
      recurring_motifs: ['refusing help', 'staring at phone', 'unasked rework'],
      surface_summary:
        'You skipped lunch to revise a slide deck no one asked you to change, brushed off an offer of help with a joke, and sat in your car for fifteen minutes afterward.',
      hidden_subtext:
        'The pattern suggests perfectionism is doing double duty as self-protection. Rewriting unsolicited work and declining hands keeps control tightly local—yet the price shows up in skipped breaks and delayed transitions home.',
      contradiction_receipt: {
        quote_a: 'said it was faster alone',
        quote_b: 'sat in my car for fifteen minutes',
        tension:
          'The claim of efficiency is undercut by the stalled transition immediately after finishing work nobody requested.',
      },
      pattern_link:
        'This echoes Entry #01 ("The Stairwell Pause"): once again, help is declined publicly and the residue is parked privately beside an idle phone.',
      uncomfortable_question:
        'Was it actually faster alone, or was alone simply the place where nobody could see what the extra hour cost?',
      next_thread_prompt: 'Write down what sharing that deck unfinished would have exposed.',
      tomorrow_watch_for:
        'Catch the first moment you joke away an offer of help instead of answering literally.',
      shareable_card: {
        headline: 'A laugh at the door. Fifteen quiet minutes in the car.',
        stat_line: 'LOOP #01 CAUGHT · ECHOES ENTRY #01',
        pull_quote:
          'Declining hands keeps control tightly local, while the car absorbs the overflow.',
      },
      tier_applied: 'pro',
      locked_fields: [],
      teaser_meta: null,
    },
    alternateAnalysis: {
      entry_title: 'Faster Alone',
      voice_mode_applied: 'clinical',
      crisis_flag: false,
      emotional_charge: 0.71,
      primary_archetype: 'THE SABOTEUR',
      defense_mechanism: 'Minimization / Humor',
      loops_caught_delta: 1,
      matched_prior_ids: ['demo-01'],
      vocal_or_text_subtext: [
        'Audible short laugh precedes the claim that working alone is faster.',
        'Speech rate increases around discretionary revision work and slows on the parking-lot segment.',
        'Volume falls slightly on the closing clause after mentioning skipped lunch.',
      ],
      recurring_motifs: ['refusing help', 'staring at phone', 'unasked rework'],
      surface_summary:
        'In this recording, the speaker notes skipping lunch for unrequested revisions, waving off assistance with humor, and sitting in a parked car for fifteen minutes after work.',
      hidden_subtext:
        'One reading is that humor is used to close the topic quickly, preserving autonomy while pushing fatigue past the end of the shift.',
      contradiction_receipt: {
        quote_a: 'laughed it off',
        quote_b: 'waiting for the quiet to catch up',
        tension:
          'A light deflection at the moment help is offered stands in contrast to the depleted pause described afterward.',
      },
      pattern_link:
        'Two motifs match Entry #01: declining available support and lingering alone with a phone before transitioning.',
      uncomfortable_question:
        'If a colleague offered the same help tomorrow, what small piece could be handed off without undermining the result?',
      next_thread_prompt: 'Pick one task segment you could hand off tomorrow.',
      tomorrow_watch_for:
        'Notice when you begin editing a document that was not requested to be revised.',
      shareable_card: {
        headline: 'A laugh at the door. Fifteen quiet minutes in the car.',
        stat_line: 'LOOP #01 CAUGHT · TWO SHARED MOTIFS',
        pull_quote:
          'Humor closes the offer of help; fatigue waits in the parked car.',
      },
      tier_applied: 'pro',
      locked_fields: [],
      teaser_meta: null,
    },
  };

  const entry03: StoredEntry = {
    id: 'demo-03',
    createdAt: daysAgoIso(0, 22, 5),
    inputKind: 'text',
    sourcePreview:
      'I drafted a two-sentence message asking to push Thursday’s review back a day so I could actually think straight. Read it twice, softened it into a question, then deleted the whole thing.',
    sourceText:
      'I drafted a two-sentence message asking to push Thursday’s review back a day so I could actually think straight. Read it twice, softened it into a question, then deleted the whole thing and started polishing appendix slides instead. Caught myself staring at the lock screen in the hallway at 9 PM waiting for the building to feel empty enough to leave.',
    voiceModeRequested: 'detective',
    priorLedgerIncluded: true,
    priorLedgerCount: 2,
    isDemo: true,
    analysis: {
      entry_title: 'The Unsent Reschedule',
      voice_mode_applied: 'detective',
      crisis_flag: false,
      emotional_charge: 0.66,
      primary_archetype: 'THE THRESHOLD GUARDIAN',
      defense_mechanism: 'Deflection / Avoidance',
      loops_caught_delta: 1,
      matched_prior_ids: ['demo-01', 'demo-02'],
      vocal_or_text_subtext: [
        'Three-step erosion of a boundary: clear request → softened question → deletion in favor of low-stakes polishing.',
        '"Think straight" appears as a quiet acknowledgment of depletion, then vanishes once task work resumes.',
        'Waiting for the building to feel "empty enough to leave" treats exiting on time as something requiring cover.',
      ],
      recurring_motifs: [
        'composure as armor',
        'drafted boundary never sent',
        'staring at phone',
      ],
      surface_summary:
        'You wrote a short message to move a review by one day, diluted it, deleted it to polish appendix slides, and paused in the hallway staring at your lock screen until late.',
      hidden_subtext:
        'The pattern suggests busywork is acting as a decoy at the threshold. Editing appendix slides gives the sensation of progress precisely at the moment sending a two-sentence boundary would feel exposed.',
      contradiction_receipt: {
        quote_a: 'so I could actually think straight',
        quote_b: 'started polishing appendix slides instead',
        tension:
          'You explicitly named cognitive depletion, then traded the one-day reset for low-value polishing work that deepens it.',
      },
      pattern_link:
        'This completes a three-entry sequence across Entries #01 and #02: the phone-pause ritual now appears alongside an actively deleted boundary and late-hour polishing.',
      uncomfortable_question:
        'What felt riskier about sending two honest sentences than spending another late hour polishing slides nobody requested?',
      next_thread_prompt: 'Paste the two sentences you deleted, unchanged.',
      tomorrow_watch_for:
        'Flag the first message you rewrite twice to make it sound softer than what you actually mean.',
      shareable_card: {
        headline: 'A clear boundary, edited down to silence.',
        stat_line: 'LOOP #02 CAUGHT · LINKS #01 & #02',
        pull_quote:
          'Editing appendix slides supplies the feeling of movement right where a direct sentence felt exposed.',
      },
      tier_applied: 'pro',
      locked_fields: [],
      teaser_meta: null,
    },
    alternateAnalysis: {
      entry_title: 'The Unsent Reschedule',
      voice_mode_applied: 'clinical',
      crisis_flag: false,
      emotional_charge: 0.63,
      primary_archetype: 'THE THRESHOLD GUARDIAN',
      defense_mechanism: 'Deflection / Avoidance',
      loops_caught_delta: 1,
      matched_prior_ids: ['demo-01', 'demo-02'],
      vocal_or_text_subtext: [
        'The draft moves from direct statement to tentative question to deletion.',
        'Replacing the message with appendix edits shifts attention from interpersonal friction to solitary control.',
        'The hallway pause echoes prior entries involving an unused phone screen during transitions.',
      ],
      recurring_motifs: [
        'composure as armor',
        'drafted boundary never sent',
        'staring at phone',
      ],
      surface_summary:
        'The entry describes drafting and deleting a request to delay a review by one day, redirecting effort into appendix slides, and pausing in an empty hallway at 9 PM.',
      hidden_subtext:
        'One reading is that solitary preparation is being substituted for a brief scheduling negotiation.',
      contradiction_receipt: {
        quote_a: 'asking to push Thursday’s review back',
        quote_b: 'deleted the whole thing',
        tension:
          'The practical need is formulated cleanly, then discarded before anyone else can evaluate it.',
      },
      pattern_link:
        'Consistent with Entries #01 and #02, withdrawal into a quiet hallway and phone screen follows an unspoken workload limit.',
      uncomfortable_question:
        'What is the smallest change to the deleted message that would keep it direct without feeling abrupt?',
      next_thread_prompt: 'Draft the shortest direct version of that scheduling note.',
      tomorrow_watch_for:
        'Notice if you wait for an empty room or quiet window before logging off.',
      shareable_card: {
        headline: 'A clear boundary, edited down to silence.',
        stat_line: 'LOOP #02 CAUGHT · THREE-ENTRY PATTERN',
        pull_quote:
          'Replacing a short request with solitary edits postpones the moment a limit is spoken.',
      },
      tier_applied: 'pro',
      locked_fields: [],
      teaser_meta: null,
    },
  };

  // Ledger stores newest first
  return [entry03, entry02, entry01];
}

export function createDemoSynthesis(): LedgerSynthesisResult {
  return {
    arc_title: 'The Quiet Cost of Looking Effortless',
    voice_mode_applied: 'detective',
    dominant_loops: [
      {
        motif: 'staring at phone',
        summary:
          'Across all three entries, an unengaged phone screen serves as a buffer chamber—stairwell, parked car, late hallway—where unspoken fatigue collects immediately after a composed exit.',
        entry_ids: ['demo-01', 'demo-02', 'demo-03'],
      },
      {
        motif: 'refusing help / composure as armor',
        summary:
          'Publicly agreeing or laughing off assistance preserves an image of self-sufficiency, while discretionary rework quietly fills the margin left behind.',
        entry_ids: ['demo-01', 'demo-02'],
      },
      {
        motif: 'drafted boundary never sent',
        summary:
          'By the third entry, the limit is no longer vague—it gets drafted in two clear sentences before being traded for appendix slides.',
        entry_ids: ['demo-03'],
      },
    ],
    defense_shift:
      'As expressed charge rises from 5.8 to 7.4, the defense posture shifts from neat rationalization ("I am fine taking this on") to humor and dismissal ("faster alone"), and finally to active deflection into solitary polishing.',
    blind_spot_hypothesis:
      'One reading across the arc is that autonomy is treated as free, while asking for margin is priced as failure—leaving the invisible bill to show up after hours.',
    overarching_question:
      'If composure stopped being measured by how rarely you need margin, which sentence from this week would have been sent on the first draft?',
    entries_analyzed: 3,
    generated_at: new Date().toISOString(),
  };
}
