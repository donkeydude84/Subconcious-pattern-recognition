import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileJson,
  Repeat,
  Search,
  Trash2,
} from 'lucide-react';
import ArchetypeEmblem from './ArchetypeEmblem.tsx';
import type { CompactLedgerEntry, StoredEntry, VoiceMode } from '../types/analysis.ts';
import {
  downloadTextFile,
  formatChargeOutOfTen,
  formatEntryDate,
  ledgerToMarkdown,
} from '../utils/export.ts';
import { validateCompactLedger } from '../utils/storage.ts';

interface LedgerViewProps {
  entries: StoredEntry[];
  customLedger: CompactLedgerEntry[];
  compactLedger: CompactLedgerEntry[];
  selectedEntryId: string | null;
  onSelectEntry: (id: string) => void;
  onDeleteEntry: (id: string) => void;
  onUpdateCustomLedger: (entries: CompactLedgerEntry[]) => void;
}

export default function LedgerView({
  entries,
  customLedger,
  compactLedger,
  selectedEntryId,
  onSelectEntry,
  onDeleteEntry,
  onUpdateCustomLedger,
}: LedgerViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | VoiceMode>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showLedgerJson, setShowLedgerJson] = useState(false);
  const [importDraft, setImportDraft] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [copiedLedger, setCopiedLedger] = useState(false);

  const stats = useMemo(() => {
    const loopsCaught = entries.reduce((sum, e) => sum + e.analysis.loops_caught_delta, 0);
    const counts = new Map<string, number>();
    for (const entry of entries) {
      const arch = entry.analysis.primary_archetype;
      if (arch) {
        counts.set(arch, (counts.get(arch) ?? 0) + 1);
      }
    }
    let topLens = 'NONE YET';
    let maxCount = 0;
    for (const [arch, count] of counts.entries()) {
      if (count > maxCount) {
        maxCount = count;
        topLens = arch;
      }
    }
    return {
      total: entries.length,
      loopsCaught,
      topLens,
    };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (modeFilter !== 'all' && entry.analysis.voice_mode_applied !== modeFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        entry.analysis.entry_title,
        entry.analysis.primary_archetype,
        entry.analysis.defense_mechanism,
        entry.analysis.surface_summary,
        ...entry.analysis.recurring_motifs,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [entries, modeFilter, searchQuery]);

  async function handleCopyCompactJson() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(compactLedger, null, 2));
      setCopiedLedger(true);
      window.setTimeout(() => setCopiedLedger(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  function handleImportCustomLedger() {
    setImportError(null);
    setImportSuccess(null);
    const trimmed = importDraft.trim();
    if (!trimmed) {
      onUpdateCustomLedger([]);
      setImportSuccess('Cleared external prior ledger entries.');
      return;
    }
    try {
      const parsed = JSON.parse(trimmed);
      const validated = validateCompactLedger(parsed);
      onUpdateCustomLedger(validated);
      setImportSuccess(
        `Loaded ${validated.length} external prior ${validated.length === 1 ? 'entry' : 'entries'}.`
      );
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid JSON format.');
    }
  }

  return (
    <div className="space-y-5 pb-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-[#E6E8EC]">Pattern Ledger</h1>
        <p className="text-xs text-[#7D8590]">
          Local archive only. Up to the last 20 compact records are cross-checked on every entry.
        </p>
      </div>

      {/* Compact Summary Strip Card */}
      <div className="rounded-xl bg-[#111318] border border-[#1F242D] p-4 grid grid-cols-3 gap-4">
        <div className="space-y-1">
          <p className="font-mono text-[10px] tracking-wider text-[#7D8590]">ENTRIES</p>
          <p className="font-mono text-xl font-semibold tabular-nums text-[#E6E8EC]">
            {stats.total}
          </p>
        </div>
        <div className="space-y-1">
          <p className="font-mono text-[10px] tracking-wider text-[#7D8590]">LOOPS CAUGHT</p>
          <p className="font-mono text-xl font-semibold tabular-nums text-[#D9383A]">
            {stats.loopsCaught}
          </p>
        </div>
        <div className="space-y-1 min-w-0">
          <p className="font-mono text-[10px] tracking-wider text-[#7D8590]">TOP LENS</p>
          <p className="font-mono text-xs font-medium text-[#E6E8EC] pt-1.5 truncate">
            {stats.topLens}
          </p>
        </div>
      </div>

      {/* Search & Mode Filter */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="w-4 h-4 text-[#7D8590] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search titles, motifs, or archetypes"
            aria-label="Search saved entries"
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[#1F242D] bg-[#111318] text-sm text-[#E6E8EC] placeholder:text-[#5B6270] focus:outline-none focus:border-[#D9383A]"
          />
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div
            role="tablist"
            aria-label="Filter by voice mode"
            className="inline-flex p-1 rounded-lg bg-[#111318] border border-[#1F242D]"
          >
            {(['all', 'detective', 'clinical'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={modeFilter === mode}
                onClick={() => setModeFilter(mode)}
                className={`min-h-[44px] px-3.5 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  modeFilter === mode
                    ? 'bg-[#191D26] text-[#E6E8EC] border border-[#2A313E]'
                    : 'text-[#7D8590] hover:text-[#E6E8EC] border border-transparent'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {entries.length > 0 && (
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  `subtext-ledger-${new Date().toISOString().slice(0, 10)}.md`,
                  ledgerToMarkdown(entries),
                  'text/markdown;charset=utf-8'
                )
              }
              className="min-h-[44px] px-3 text-xs font-medium text-[#7D8590] hover:text-[#E6E8EC] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export all (.md)</span>
            </button>
          )}
        </div>
      </div>

      {/* Saved Entries List */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-xl bg-[#111318] border border-[#1F242D] py-10 px-4 text-center space-y-1.5">
          <p className="text-sm font-medium text-[#E6E8EC]">
            {entries.length === 0 ? 'No saved entries yet' : 'No matching entries'}
          </p>
          <p className="text-xs text-[#7D8590]">
            {entries.length === 0
              ? 'Analyzed voice notes and entries are archived automatically on this device.'
              : 'Try a different search term or voice mode filter.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filteredEntries.map((item) => {
            const isSelected = item.id === selectedEntryId;
            const isConfirming = confirmDeleteId === item.id;
            const entryIndex = entries.length - entries.findIndex((e) => e.id === item.id);
            return (
              <li
                key={item.id}
                className={`rounded-xl border transition-colors ${
                  isSelected
                    ? 'bg-[#151821] border-[#D9383A]/50'
                    : 'bg-[#111318] border-[#1F242D] hover:border-[#2C3340]'
                }`}
              >
                <div className="flex items-start justify-between gap-3 px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(null);
                      onSelectEntry(item.id);
                    }}
                    className="flex-1 min-w-0 min-h-[44px] text-left flex items-start gap-3 focus-visible:outline-2 focus-visible:outline-[#D9383A] rounded"
                  >
                    {!item.analysis.crisis_flag && item.analysis.primary_archetype && (
                      <ArchetypeEmblem
                        archetype={item.analysis.primary_archetype}
                        size="sm"
                        className="mt-0.5"
                      />
                    )}
                    <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[15px] font-medium text-[#E6E8EC] truncate">
                        {item.analysis.entry_title}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-[#D9383A] shrink-0">
                        {formatChargeOutOfTen(item.analysis.emotional_charge)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-[#7D8590]">
                      <span className="tabular-nums text-[#E6E8EC]">
                        #{String(entryIndex).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatEntryDate(item.createdAt)}</span>
                      {item.analysis.primary_archetype && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#D9383A]">{item.analysis.primary_archetype}</span>
                        </>
                      )}
                      {item.analysis.crisis_flag && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#F0C674]">SUPPORT</span>
                        </>
                      )}
                      {item.analysis.loops_caught_delta === 1 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#D9383A]">
                            <Repeat className="w-3 h-3" aria-hidden="true" />
                            LOOP
                          </span>
                        </>
                      )}
                    </div>
                    </div>
                  </button>

                  {isConfirming ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteEntry(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[44px] px-3 rounded-lg bg-[#D9383A] text-[#E6E8EC] text-xs font-medium whitespace-nowrap"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[44px] px-2.5 text-xs text-[#7D8590] whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      aria-label={`Delete ${item.analysis.entry_title}`}
                      className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center text-[#7D8590] hover:text-[#D9383A] transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Compact PREVIOUS_ENTRIES Inspector */}
      <section className="rounded-xl bg-[#111318] border border-[#1F242D] px-4 py-1">
        <button
          type="button"
          onClick={() => setShowLedgerJson((prev) => !prev)}
          aria-expanded={showLedgerJson}
          className="w-full min-h-[44px] flex items-center justify-between gap-2 font-mono text-xs text-[#7D8590] hover:text-[#E6E8EC] transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <FileJson className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              PREVIOUS_ENTRIES ({compactLedger.length}/20)
              {customLedger.length > 0 ? ` · ${customLedger.length} IMPORTED` : ''}
            </span>
          </span>
          {showLedgerJson ? (
            <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
        </button>

        {showLedgerJson && (
          <div className="pb-4 pt-2 space-y-4 border-t border-[#1F242D]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs text-[#7D8590]">
                Sent automatically with every request to detect recurring motifs.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyCompactJson}
                  className="min-h-[44px] px-3 rounded-lg border border-[#1F242D] text-xs font-medium inline-flex items-center gap-1.5 text-[#E6E8EC] hover:bg-[#191D26] whitespace-nowrap"
                >
                  {copiedLedger ? (
                    <Check className="w-3.5 h-3.5 text-[#D9383A]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedLedger ? 'Copied' : 'Copy JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `subtext-compact-ledger-${new Date().toISOString().slice(0, 10)}.json`,
                      JSON.stringify(compactLedger, null, 2),
                      'application/json;charset=utf-8'
                    )
                  }
                  className="min-h-[44px] px-3 rounded-lg border border-[#1F242D] text-xs font-medium inline-flex items-center gap-1.5 text-[#E6E8EC] hover:bg-[#191D26] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>

            <pre className="p-3 rounded-lg bg-[#07080A] border border-[#1F242D] text-[11px] font-mono leading-relaxed text-[#E6E8EC] max-h-52 overflow-auto">
              <code>{JSON.stringify(compactLedger, null, 2)}</code>
            </pre>

            <div className="space-y-2 pt-3 border-t border-[#1F242D]">
              <label
                htmlFor="custom-ledger-input"
                className="block text-xs font-medium text-[#E6E8EC]"
              >
                Import external PREVIOUS_ENTRIES JSON (optional)
              </label>
              <textarea
                id="custom-ledger-input"
                value={importDraft}
                onChange={(e) => setImportDraft(e.target.value)}
                rows={3}
                placeholder='[{"entry_title":"Prior note","recurring_motifs":["staring at phone"],"surface_summary":"..."}]'
                className="w-full p-3 rounded-lg border border-[#1F242D] bg-[#07080A] text-xs font-mono text-[#E6E8EC] placeholder:text-[#5B6270] focus:outline-none focus:border-[#D9383A]"
              />
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleImportCustomLedger}
                  className="min-h-[44px] px-4 rounded-lg bg-[#E6E8EC] text-[#07080A] text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                >
                  Apply prior JSON
                </button>
                {customLedger.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setImportDraft('');
                      setImportError(null);
                      setImportSuccess('Cleared external prior ledger entries.');
                      onUpdateCustomLedger([]);
                    }}
                    className="min-h-[44px] px-3 text-xs text-[#7D8590] hover:text-[#E6E8EC] whitespace-nowrap"
                  >
                    Clear imported ({customLedger.length})
                  </button>
                )}
              </div>
              {importError && (
                <p role="alert" className="text-xs text-[#F2A0A2]">
                  {importError}
                </p>
              )}
              {importSuccess && <p className="text-xs text-[#D9383A]">{importSuccess}</p>}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
