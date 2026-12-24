import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Mic } from 'lucide-react';
import AnalysisView from './components/AnalysisView.tsx';
import EntryComposer from './components/EntryComposer.tsx';
import LedgerView from './components/LedgerView.tsx';
import type {
  AnalysisResult,
  CompactLedgerEntry,
  InputKind,
  StoredEntry,
  VoiceMode,
} from './types/analysis.ts';
import {
  loadCustomLedger,
  loadEntries,
  loadVoiceMode,
  saveCustomLedger,
  saveEntries,
  saveVoiceMode,
  toCompactLedger,
} from './utils/storage.ts';

type PrimaryNav = 'capture' | 'ledger';
type MobileCaptureSubView = 'capture' | 'dossier';

function createEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `entry-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatClock(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export default function App() {
  const [activeNav, setActiveNav] = useState<PrimaryNav>('capture');
  const [mobileSubView, setMobileSubView] = useState<MobileCaptureSubView>('capture');
  const [voiceMode, setVoiceMode] = useState<VoiceMode>(() => loadVoiceMode());
  const [entries, setEntries] = useState<StoredEntry[]>(() => loadEntries());
  const [customLedger, setCustomLedger] = useState<CompactLedgerEntry[]>(() =>
    loadCustomLedger()
  );
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(() => {
    const initial = loadEntries();
    return initial[0]?.id ?? null;
  });
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [clockDisplay, setClockDisplay] = useState<string>(() => formatClock(new Date()));

  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const tick = () => setClockDisplay(formatClock(new Date()));
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    saveVoiceMode(voiceMode);
  }, [voiceMode]);

  useEffect(() => {
    saveEntries(entries);
  }, [entries]);

  useEffect(() => {
    saveCustomLedger(customLedger);
  }, [customLedger]);

  // Always pass up to the last 20 compact ledger records as PREVIOUS_ENTRIES
  const compactLedger = useMemo(() => {
    const fromSaved = toCompactLedger(entries);
    return [...fromSaved, ...customLedger].slice(0, 20);
  }, [entries, customLedger]);

  const totalLoopsCaught = useMemo(
    () => entries.reduce((sum, item) => sum + item.analysis.loops_caught_delta, 0),
    [entries]
  );

  const selectedEntry = useMemo(
    () => entries.find((item) => item.id === selectedEntryId) ?? null,
    [entries, selectedEntryId]
  );

  const selectedEntryNumber = useMemo(() => {
    if (!selectedEntry) return undefined;
    const idx = entries.findIndex((item) => item.id === selectedEntry.id);
    return idx >= 0 ? entries.length - idx : undefined;
  }, [entries, selectedEntry]);

  const nextEntryNumber = String(entries.length + 1).padStart(2, '0');

  function scrollMainTop() {
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function handleNavSelect(target: PrimaryNav) {
    setActiveNav(target);
    if (target === 'capture') {
      setMobileSubView('capture');
    }
    scrollMainTop();
  }

  async function handleAnalyzeSubmit(payload: {
    inputKind: InputKind;
    text?: string;
    audioBase64?: string;
    audioMimeType?: string;
    audioDurationSec?: number;
    audioFileName?: string;
  }): Promise<boolean> {
    setErrorMessage(null);
    setIsAnalyzing(true);
    setMobileSubView('dossier');

    const priorToSend = compactLedger;

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inputKind: payload.inputKind,
          text: payload.text,
          audioBase64: payload.audioBase64,
          audioMimeType: payload.audioMimeType,
          voiceMode,
          previousEntries: priorToSend,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | AnalysisResult
        | { error?: string }
        | null;

      if (!response.ok || !data || 'error' in data || !('entry_title' in data)) {
        const msg =
          data && 'error' in data && typeof data.error === 'string'
            ? data.error
            : 'Analysis failed. Please check your connection and try again.';
        throw new Error(msg);
      }

      const analysisData: AnalysisResult = data;

      const newEntry: StoredEntry = {
        id: createEntryId(),
        createdAt: new Date().toISOString(),
        inputKind: payload.inputKind,
        sourcePreview:
          payload.inputKind === 'text' && payload.text
            ? payload.text.slice(0, 200)
            : payload.audioFileName || 'Bedside capture',
        audioDurationSec: payload.audioDurationSec,
        audioFileName: payload.audioFileName,
        voiceModeRequested: voiceMode,
        priorLedgerIncluded: priorToSend.length > 0,
        priorLedgerCount: priorToSend.length,
        analysis: analysisData,
      };

      setEntries((prev) => [newEntry, ...prev]);
      setSelectedEntryId(newEntry.id);
      setActiveNav('capture');
      setMobileSubView('dossier');
      if (mainRef.current) {
        mainRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return true;
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to analyze entry right now.'
      );
      setMobileSubView('capture');
      return false;
    } finally {
      setIsAnalyzing(false);
    }
  }

  function handleSelectLedgerEntry(id: string) {
    setSelectedEntryId(id);
    if (window.innerWidth < 1024) {
      setActiveNav('capture');
      setMobileSubView('dossier');
      scrollMainTop();
    }
  }

  function handleDeleteEntry(id: string) {
    setEntries((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (selectedEntryId === id) {
        setSelectedEntryId(next[0]?.id ?? null);
      }
      return next;
    });
  }

  return (
    <div className="h-dvh overflow-hidden overflow-x-clip flex flex-col bg-[#07080A] text-[#E6E8EC]">
      {/* Fixed 56px Top Bar */}
      <header className="shrink-0 h-14 border-b border-[#1F242D] bg-[#07080A]/95 backdrop-blur-sm">
        <div className="h-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left: Brand */}
          <button
            type="button"
            onClick={() => handleNavSelect('capture')}
            className="min-h-[44px] flex items-center text-lg font-semibold tracking-tight text-[#E6E8EC] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D9383A] rounded"
          >
            Subtext
          </button>

          {/* Center (Desktop): Clean Single-Line Nav */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-8 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => handleNavSelect('capture')}
              className={`min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeNav === 'capture'
                  ? 'border-[#D9383A] text-[#E6E8EC]'
                  : 'border-transparent text-[#7D8590] hover:text-[#E6E8EC]'
              }`}
            >
              Capture
            </button>
            <button
              type="button"
              onClick={() => handleNavSelect('ledger')}
              className={`min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeNav === 'ledger'
                  ? 'border-[#D9383A] text-[#E6E8EC]'
                  : 'border-transparent text-[#7D8590] hover:text-[#E6E8EC]'
              }`}
            >
              Ledger ({entries.length})
            </button>
          </nav>

          {/* Right: Monospace Metadata Badge + Live Clock */}
          <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums tracking-wider whitespace-nowrap shrink-0">
            <span className="px-2 py-1 rounded bg-[#111318] border border-[#1F242D] text-[#E6E8EC]">
              ENTRY #{nextEntryNumber} ·{' '}
              <span className={totalLoopsCaught > 0 ? 'text-[#D9383A]' : 'text-[#7D8590]'}>
                {totalLoopsCaught} {totalLoopsCaught === 1 ? 'LOOP' : 'LOOPS'}
              </span>
            </span>
            <time className="text-[#7D8590]" aria-label="Current time">
              {clockDisplay}
            </time>
          </div>
        </div>
      </header>

      {/* Scrollable Main Content Container */}
      <main
        ref={mainRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-clip subtext-scroll"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 lg:py-8">
          {/* Mobile View (< lg) */}
          <div className="lg:hidden max-w-xl mx-auto">
            {activeNav === 'capture' && mobileSubView === 'capture' && (
              <EntryComposer
                voiceMode={voiceMode}
                onVoiceModeChange={setVoiceMode}
                priorLedgerCount={compactLedger.length}
                isAnalyzing={isAnalyzing}
                errorMessage={errorMessage}
                onClearError={() => setErrorMessage(null)}
                onSubmit={handleAnalyzeSubmit}
              />
            )}

            {activeNav === 'capture' && mobileSubView === 'dossier' && (
              <AnalysisView
                entry={selectedEntry}
                entryNumber={selectedEntryNumber}
                totalLoopsCaught={totalLoopsCaught}
                isAnalyzing={isAnalyzing}
                onStartNew={() => {
                  setMobileSubView('capture');
                  scrollMainTop();
                }}
              />
            )}

            {activeNav === 'ledger' && (
              <LedgerView
                entries={entries}
                customLedger={customLedger}
                compactLedger={compactLedger}
                selectedEntryId={selectedEntryId}
                onSelectEntry={handleSelectLedgerEntry}
                onDeleteEntry={handleDeleteEntry}
                onUpdateCustomLedger={setCustomLedger}
              />
            )}
          </div>

          {/* Desktop View (>= lg): 2-Column Editorial Split */}
          <div className="hidden lg:grid lg:grid-cols-12 lg:gap-10 items-start">
            <div className="lg:col-span-5">
              {activeNav === 'ledger' ? (
                <LedgerView
                  entries={entries}
                  customLedger={customLedger}
                  compactLedger={compactLedger}
                  selectedEntryId={selectedEntryId}
                  onSelectEntry={handleSelectLedgerEntry}
                  onDeleteEntry={handleDeleteEntry}
                  onUpdateCustomLedger={setCustomLedger}
                />
              ) : (
                <EntryComposer
                  voiceMode={voiceMode}
                  onVoiceModeChange={setVoiceMode}
                  priorLedgerCount={compactLedger.length}
                  isAnalyzing={isAnalyzing}
                  errorMessage={errorMessage}
                  onClearError={() => setErrorMessage(null)}
                  onSubmit={handleAnalyzeSubmit}
                />
              )}
            </div>

            <div className="lg:col-span-7 lg:pl-10 lg:border-l border-[#1F242D] min-h-[580px]">
              <AnalysisView
                entry={selectedEntry}
                entryNumber={selectedEntryNumber}
                totalLoopsCaught={totalLoopsCaught}
                isAnalyzing={isAnalyzing}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Fixed 56px Mobile Bottom Navigation ("Capture" | "Ledger (N)") */}
      <footer className="lg:hidden shrink-0 h-14 border-t border-[#1F242D] bg-[#07080A]/95 backdrop-blur-sm">
        <nav
          aria-label="Mobile navigation"
          className="h-full max-w-md mx-auto grid grid-cols-2 items-center px-2"
        >
          <button
            type="button"
            onClick={() => handleNavSelect('capture')}
            aria-current={activeNav === 'capture' ? 'page' : undefined}
            className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeNav === 'capture' ? 'text-[#D9383A]' : 'text-[#7D8590]'
            }`}
          >
            <Mic className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] font-medium leading-none">Capture</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavSelect('ledger')}
            aria-current={activeNav === 'ledger' ? 'page' : undefined}
            className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeNav === 'ledger' ? 'text-[#D9383A]' : 'text-[#7D8590]'
            }`}
          >
            <BookOpen className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] font-medium leading-none font-mono tabular-nums">
              Ledger ({entries.length})
            </span>
          </button>
        </nav>
      </footer>
    </div>
  );
}
