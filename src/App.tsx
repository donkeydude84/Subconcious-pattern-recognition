import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cloud,
  Download,
  FileText,
  Lock,
  Mic,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import AnalysisResultCard from './components/AnalysisResultCard.tsx';
import ArchetypeBadge from './components/ArchetypeBadge.tsx';
import EntryComposer from './components/EntryComposer.tsx';
import FollowUpDrawer from './components/FollowUpDrawer.tsx';
import LedgerArcMap from './components/LedgerArcMap.tsx';
import LiveClock from './components/LiveClock.tsx';
import SettingsModal from './components/SettingsModal.tsx';
import SynthesisView from './components/SynthesisView.tsx';
import UpgradeModal from './components/UpgradeModal.tsx';
import {
  applySampleFreePreviewGating,
  createSampleCaseEntries,
  createSampleCaseSynthesis,
} from './data/sampleCase.ts';
import {
  recordCheckoutIntent,
  resolveDefaultCheckoutIntent,
} from './lib/checkoutIntent.ts';
import {
  isFirebaseConfigured,
  signInWithGoogle,
  signOutUser,
  subscribeToAuthChanges,
  type AuthUserProfile,
} from './lib/firebase.ts';
import {
  deleteAllCloudLedgerData,
  fetchLastLedgerRecordsFromCloud,
  saveLedgerRecordToCloud,
} from './lib/firestoreLedger.ts';
import {
  SubtextApiError,
  fetchHealth,
  postAnalyzeEntry,
  postDeepAudit,
  postSynthesizeLedger,
  type DevEntitlementHeaders,
} from './services/api.ts';
import type {
  CheckoutIntent,
  CompactLedgerEntry,
  HealthStatus,
  InputKind,
  LeadCaptureState,
  LedgerSynthesisResult,
  StoredEntry,
  SynthesisAccessMode,
  UserTier,
  VoiceMode,
} from './types/analysis.ts';
import { downloadTextFile, formatChargeOutOfTen } from './utils/export.ts';
import {
  clearAllLocalData,
  exportFullArchiveJson,
  loadDraftText,
  loadEntries,
  loadIncludeLedger,
  loadLeadState,
  loadPlanState,
  loadSynthesis,
  loadVoiceMode,
  saveDraftText,
  saveEntries,
  saveIncludeLedger,
  saveLeadState,
  savePlanState,
  saveSynthesis,
  saveVoiceMode,
  toCompactLedger,
  type PlanState,
} from './utils/storage.ts';

type MobileFunnelView = 'capture' | 'dossier';
type DossierPaneMode = 'entry' | 'synthesis';

function createEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `entry-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return true;
    }
    return window.matchMedia('(min-width: 1024px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

export default function App() {
  const isDesktop = useIsDesktop();
  const [mobileView, setMobileView] = useState<MobileFunnelView>('capture');
  const [dossierPaneMode, setDossierPaneMode] = useState<DossierPaneMode>('entry');

  // Persisted real user state (never polluted by Sample Case mode)
  const [voiceMode, setVoiceMode] = useState<VoiceMode>(() => loadVoiceMode());
  const [planState, setPlanState] = useState<PlanState>(() => loadPlanState());
  const [leadState, setLeadState] = useState<LeadCaptureState>(() => loadLeadState());
  const [includePriorLedger, setIncludePriorLedger] = useState<boolean>(() => loadIncludeLedger());
  const [draftText, setDraftText] = useState<string>(() => loadDraftText());
  const [entries, setEntries] = useState<StoredEntry[]>(() => loadEntries());
  const [synthesis, setSynthesis] = useState<LedgerSynthesisResult | null>(() => loadSynthesis());

  // Non-polluting in-memory Sample Case preview state
  const [isSampleMode, setIsSampleMode] = useState(false);
  const [samplePreviewMode, setSamplePreviewMode] = useState<'free' | 'pro'>('free');
  const [sampleEntries, setSampleEntries] = useState<StoredEntry[]>([]);
  const [sampleSynthesis, setSampleSynthesis] = useState<LedgerSynthesisResult | null>(null);

  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [showArcMap, setShowArcMap] = useState(true);
  const [activeArchetypeFilter, setActiveArchetypeFilter] = useState<string | null>(null);
  const [activeMotifFilter, setActiveMotifFilter] = useState<string | null>(null);

  const [followUpTarget, setFollowUpTarget] = useState<{
    entry: StoredEntry;
    prompt: string;
  } | null>(null);
  const [threadPrompt, setThreadPrompt] = useState<string | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [synthesisError, setSynthesisError] = useState<string | null>(null);
  const [healthStatus, setHealthStatus] = useState<HealthStatus | null>(null);
  const [upgradeSheet, setUpgradeSheet] = useState<{
    triggerSource: string;
    intent: CheckoutIntent;
  } | null>(null);
  const [authUser, setAuthUser] = useState<AuthUserProfile | null>(null);
  const [cloudRecords, setCloudRecords] = useState<CompactLedgerEntry[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [dismissSignInBanner, setDismissSignInBanner] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const firebaseConfigured = isFirebaseConfigured();

  const mainRef = useRef<HTMLElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const STORAGE_WARNING_MSG =
    'Local browser storage is full or unavailable. Export a JSON backup to protect your entries.';

  // Effective view data (real vs non-polluting sample)
  const visibleEntries = useMemo(() => {
    if (!isSampleMode) return entries;
    return samplePreviewMode === 'free'
      ? sampleEntries.map((entry) => applySampleFreePreviewGating(entry))
      : sampleEntries;
  }, [isSampleMode, sampleEntries, samplePreviewMode, entries]);

  const filteredVisibleEntries = useMemo(() => {
    return visibleEntries.filter((entry) => {
      if (activeArchetypeFilter && entry.analysis.primary_archetype !== activeArchetypeFilter) {
        return false;
      }
      if (
        activeMotifFilter &&
        !entry.analysis.recurring_motifs.some(
          (m) => m.trim().toLowerCase() === activeMotifFilter.trim().toLowerCase()
        )
      ) {
        return false;
      }
      return true;
    });
  }, [visibleEntries, activeArchetypeFilter, activeMotifFilter]);

  const activeSynthesis = isSampleMode ? sampleSynthesis : synthesis;

  const userTier: UserTier = planState.tier;
  const effectiveTier: UserTier = isSampleMode ? samplePreviewMode : userTier;
  const realEntryCount = useMemo(() => entries.filter((e) => !e.isDemo).length, [entries]);
  const isFirstCaseActive =
    userTier === 'free' && planState.firstCaseUnlocked && !planState.firstCaseCompleted;
  const isFirstCaseFile = isFirstCaseActive && realEntryCount < 3;
  const synthesisAccessMode: SynthesisAccessMode = isSampleMode
    ? samplePreviewMode === 'pro'
      ? 'pro'
      : 'locked'
    : planState.deepAuditCredit
      ? 'deep_audit'
      : userTier === 'pro'
        ? 'pro'
        : isFirstCaseActive
          ? 'first_case_file'
          : 'locked';

  const devHeaders: DevEntitlementHeaders | undefined = healthStatus?.devTierHeadersEnabled
    ? {
        tier: planState.tier,
        firstCaseFile: isFirstCaseActive,
        deepAuditCredit: planState.deepAuditCredit,
      }
    : undefined;

  useEffect(() => {
    let active = true;
    void fetchHealth().then((data) => {
      if (active && data) {
        setHealthStatus(data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeToAuthChanges((user) => {
      if (!active) return;
      setAuthUser(user);
      if (user) {
        void fetchLastLedgerRecordsFromCloud(user.uid, 20).then((records) => {
          if (active) setCloudRecords(records);
        });
      } else {
        setCloudRecords([]);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    saveVoiceMode(voiceMode);
  }, [voiceMode]);

  useEffect(() => {
    if (!savePlanState(planState)) {
      setStorageWarning(STORAGE_WARNING_MSG);
    }
  }, [planState]);

  useEffect(() => {
    saveLeadState(leadState);
  }, [leadState]);

  useEffect(() => {
    saveIncludeLedger(includePriorLedger);
  }, [includePriorLedger]);

  useEffect(() => {
    saveDraftText(draftText);
  }, [draftText]);

  useEffect(() => {
    if (saveEntries(entries)) {
      setStorageWarning(null);
    } else {
      setStorageWarning(STORAGE_WARNING_MSG);
    }
  }, [entries]);

  useEffect(() => {
    if (!saveSynthesis(synthesis)) {
      setStorageWarning(STORAGE_WARNING_MSG);
    }
  }, [synthesis]);

  const compactLedger = useMemo(() => toCompactLedger(entries, 20), [entries]);

  const totalLoopsCaught = useMemo(
    () => visibleEntries.reduce((sum, item) => sum + item.analysis.loops_caught_delta, 0),
    [visibleEntries]
  );

  const selectedEntry = useMemo(() => {
    if (selectedEntryId) {
      const match = visibleEntries.find((item) => item.id === selectedEntryId);
      if (match) return match;
    }
    return visibleEntries[0] ?? null;
  }, [visibleEntries, selectedEntryId]);

  const selectedEntryNumber = useMemo(() => {
    if (!selectedEntry) return undefined;
    const idx = visibleEntries.findIndex((item) => item.id === selectedEntry.id);
    return idx >= 0 ? visibleEntries.length - idx : undefined;
  }, [visibleEntries, selectedEntry]);

  const nextEntryNumber = String(visibleEntries.length + 1).padStart(2, '0');

  function scrollMainTop() {
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function handleOpenUpgrade(triggerSource: string, explicitIntent?: CheckoutIntent) {
    const intent = explicitIntent ?? resolveDefaultCheckoutIntent(triggerSource);
    recordCheckoutIntent(intent, triggerSource, effectiveTier, 'open');
    setUpgradeSheet({ triggerSource, intent });
  }

  function handleTrackCheckoutIntent(
    intent: CheckoutIntent,
    action: 'select' | 'checkout_cta'
  ) {
    recordCheckoutIntent(intent, upgradeSheet?.triggerSource ?? 'upgrade_sheet', effectiveTier, action);
  }

  function handleToggleSampleMode() {
    if (isSampleMode) {
      setIsSampleMode(false);
      setActiveArchetypeFilter(null);
      setActiveMotifFilter(null);
      setSelectedEntryId(entries[0]?.id ?? null);
      setDossierPaneMode('entry');
      setFollowUpTarget(null);
      setMobileView(entries.length > 0 ? 'dossier' : 'capture');
      scrollMainTop();
      return;
    }
    const created = createSampleCaseEntries();
    setSampleEntries(created);
    setSampleSynthesis(createSampleCaseSynthesis());
    setSamplePreviewMode('free');
    setIsSampleMode(true);
    setActiveArchetypeFilter(null);
    setActiveMotifFilter(null);
    setSelectedEntryId(created[0]?.id ?? null);
    setDossierPaneMode('entry');
    setErrorMessage(null);
    setSynthesisError(null);
    setMobileView('dossier');
    scrollMainTop();
  }

  function handleCancelAnalyze() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsAnalyzing(false);
    setMobileView('capture');
  }

  async function handleAnalyzeSubmit(payload: {
    inputKind: InputKind;
    text?: string;
    audioBase64?: string;
    audioMimeType?: string;
    audioDurationSec?: number;
    audioFileName?: string;
    parentEntryId?: string;
    threadPromptUsed?: string;
  }): Promise<boolean> {
    if (isSampleMode) {
      setIsSampleMode(false);
    }

    setErrorMessage(null);
    setIsAnalyzing(true);
    setDossierPaneMode('entry');
    setMobileView('dossier');

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const priorLimit = userTier === 'pro' ? 20 : isFirstCaseFile ? 3 : 0;
    let priorToSend: CompactLedgerEntry[] = [];
    if (includePriorLedger && priorLimit > 0) {
      if (authUser) {
        const latestCloud = await fetchLastLedgerRecordsFromCloud(authUser.uid, 20);
        const mergedMap = new Map<string, CompactLedgerEntry>();
        for (const rec of [...latestCloud, ...compactLedger]) {
          if (!mergedMap.has(rec.id)) mergedMap.set(rec.id, rec);
        }
        priorToSend = Array.from(mergedMap.values()).slice(0, priorLimit);
      } else {
        priorToSend = compactLedger.slice(0, priorLimit);
      }
    }

    try {
      const data = await postAnalyzeEntry(
        {
          inputKind: payload.inputKind,
          text: payload.text,
          audioBase64: payload.audioBase64,
          audioMimeType: payload.audioMimeType,
          voiceMode,
          previousEntries: priorToSend,
          isFirstCaseFile,
        },
        { signal: controller.signal, devHeaders, authUid: authUser?.uid ?? null }
      );

      const newEntry: StoredEntry = {
        id: createEntryId(),
        createdAt: new Date().toISOString(),
        inputKind: payload.inputKind,
        sourcePreview:
          payload.inputKind === 'text' && payload.text
            ? payload.text.slice(0, 200)
            : payload.audioFileName || 'Bedside capture',
        sourceText: payload.inputKind === 'text' ? payload.text : undefined,
        audioDurationSec: payload.audioDurationSec,
        audioFileName: payload.audioFileName,
        voiceModeRequested: voiceMode,
        priorLedgerIncluded: priorToSend.length > 0,
        priorLedgerCount: priorToSend.length,
        parentEntryId: payload.parentEntryId,
        threadPromptUsed: payload.threadPromptUsed,
        analysis: data,
      };

      setEntries((prev) => [newEntry, ...prev]);
      if (authUser && !data.crisis_flag) {
        void saveLedgerRecordToCloud(authUser.uid, newEntry).then((ok) => {
          if (ok) {
            void fetchLastLedgerRecordsFromCloud(authUser.uid, 20).then(setCloudRecords);
          }
        });
      }
      setSelectedEntryId(newEntry.id);
      setDossierPaneMode('entry');
      setMobileView('dossier');
      setThreadPrompt(null);
      if (mainRef.current) {
        mainRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return false;
      }
      if (err instanceof SubtextApiError) {
        setErrorMessage(err.message);
        if (err.upgradeRequired || err.status === 429) {
          const trigger =
            err.code === 'PAYLOAD_TOO_LARGE'
              ? 'payload_limit'
              : err.status === 429
                ? 'rate_limit'
                : 'hidden_subtext_vault';
          handleOpenUpgrade(trigger, err.recommendedIntent);
        }
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to analyze entry right now.'
        );
      }
      setMobileView('capture');
      return false;
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsAnalyzing(false);
    }
  }

  async function handleSynthesizeArc() {
    if (isSampleMode) {
      if (samplePreviewMode === 'free') {
        handleOpenUpgrade('arc_synthesis', 'deep_audit_29');
        return;
      }
      setDossierPaneMode('synthesis');
      setMobileView('dossier');
      scrollMainTop();
      return;
    }

    const synthesisLimit =
      synthesisAccessMode === 'deep_audit'
        ? 30
        : synthesisAccessMode === 'first_case_file'
          ? 3
          : 20;
    const nonCrisisCompact = toCompactLedger(entries, synthesisLimit);
    if (nonCrisisCompact.length < 2 || isSynthesizing) return;

    setSynthesisError(null);
    if (synthesisAccessMode === 'locked') {
      handleOpenUpgrade('arc_synthesis', 'deep_audit_29');
      return;
    }

    setIsSynthesizing(true);
    try {
      const data = await postSynthesizeLedger(
        {
          entries: nonCrisisCompact,
          voiceMode,
          requestFirstCaseFile: synthesisAccessMode === 'first_case_file',
          requestDeepAudit: synthesisAccessMode === 'deep_audit',
        },
        { devHeaders, authUid: authUser?.uid ?? null }
      );
      setSynthesis(data);
      if (synthesisAccessMode === 'first_case_file') {
        setPlanState((prev) => ({ ...prev, firstCaseCompleted: true }));
      } else if (synthesisAccessMode === 'deep_audit') {
        setPlanState((prev) => ({ ...prev, deepAuditCredit: false }));
      }
      setDossierPaneMode('synthesis');
      setMobileView('dossier');
      scrollMainTop();
    } catch (err) {
      if (err instanceof SubtextApiError) {
        setSynthesisError(err.message);
        if (err.upgradeRequired || err.status === 429) {
          handleOpenUpgrade(
            err.status === 429 ? 'rate_limit' : 'arc_synthesis',
            err.recommendedIntent ?? 'deep_audit_29'
          );
        }
      } else {
        setSynthesisError(
          err instanceof Error ? err.message : 'Unable to synthesize ledger arc.'
        );
      }
    } finally {
      setIsSynthesizing(false);
    }
  }

  async function handleRunDeepAudit() {
    if (isSampleMode) {
      handleOpenUpgrade('deep_audit_entry_10', 'deep_audit_29');
      return;
    }
    if (realEntryCount < 10 || (!planState.deepAuditCredit && userTier !== 'pro')) {
      handleOpenUpgrade('deep_audit_entry_10', 'deep_audit_29');
      return;
    }
    const nonCrisisCompact = toCompactLedger(entries, 30);
    if (nonCrisisCompact.length < 2 || isSynthesizing) return;

    setSynthesisError(null);
    setIsSynthesizing(true);
    try {
      const data = await postDeepAudit(
        { entries: nonCrisisCompact, voiceMode },
        { devHeaders, authUid: authUser?.uid ?? null }
      );
      setSynthesis(data);
      if (planState.deepAuditCredit) {
        setPlanState((prev) => ({ ...prev, deepAuditCredit: false }));
      }
      setDossierPaneMode('synthesis');
      setMobileView('dossier');
      scrollMainTop();
    } catch (err) {
      if (err instanceof SubtextApiError) {
        setSynthesisError(err.message);
        if (err.upgradeRequired || err.status === 402) {
          handleOpenUpgrade('deep_audit_entry_10', 'deep_audit_29');
        }
      } else {
        setSynthesisError(
          err instanceof Error ? err.message : 'Unable to run Deep Pattern Audit.'
        );
      }
    } finally {
      setIsSynthesizing(false);
    }
  }

  async function handleDeleteAllData() {
    if (authUser) {
      await deleteAllCloudLedgerData(authUser.uid);
      setCloudRecords([]);
    }
    clearAllLocalData();
    setEntries([]);
    setSynthesis(null);
    setDraftText('');
    setSelectedEntryId(null);
    setActiveArchetypeFilter(null);
    setActiveMotifFilter(null);
    setFollowUpTarget(null);
    setThreadPrompt(null);
    setErrorMessage(null);
    setSynthesisError(null);
    setLeadState({
      submitted: false,
      dismissed: false,
      updatedAt: '',
      weeklyBriefingOptIn: false,
    });
    setPlanState({
      tier: 'free',
      firstCaseUnlocked: true,
      firstCaseCompleted: false,
      deepAuditCredit: false,
    });
    setMobileView('capture');
  }

  function handleSelectEntry(id: string) {
    setSelectedEntryId(id);
    setDossierPaneMode('entry');
    setMobileView('dossier');
    scrollMainTop();
  }

  function handleToggleWatchCompleted(entryId: string) {
    const updater = (list: StoredEntry[]) =>
      list.map((item) => {
        if (item.id !== entryId) return item;
        const next = !item.watchCompleted;
        return {
          ...item,
          watchCompleted: next,
          watchCompletedAt: next ? new Date().toISOString() : undefined,
        };
      });

    if (isSampleMode) {
      setSampleEntries(updater);
    } else {
      setEntries(updater);
    }
  }

  function handleDeleteEntry(id: string) {
    if (isSampleMode) {
      const remaining = sampleEntries.filter((e) => e.id !== id);
      setSampleEntries(remaining);
      if (selectedEntryId === id) setSelectedEntryId(remaining[0]?.id ?? null);
      return;
    }
    const remaining = entries.filter((item) => item.id !== id);
    setEntries(remaining);
    if (selectedEntryId === id) {
      setSelectedEntryId(remaining[0]?.id ?? null);
    }
    if (remaining.filter((e) => !e.analysis.crisis_flag).length < 2) {
      setSynthesis(null);
      setDossierPaneMode('entry');
    }
  }

  const showLeadCapture =
    !leadState.submitted &&
    !leadState.dismissed &&
    !selectedEntry?.analysis.crisis_flag &&
    ((isSampleMode && samplePreviewMode === 'pro') ||
      (!isSampleMode && (planState.firstCaseCompleted || realEntryCount >= 1)));

  const composerNode = (
    <div className="space-y-4">
      {isSampleMode && (
        <div className="rounded-xl border border-[#D9383A]/45 bg-[#160D0E] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] tracking-wider text-[#D9383A]">
              SAMPLE CASE PREVIEW · READ-ONLY
            </span>
            <button
              type="button"
              onClick={handleToggleSampleMode}
              className="min-h-[44px] px-2.5 rounded-lg border border-[#2B3242] bg-[#07080B] font-mono text-[10px] text-[#ECEAE4] hover:border-[#D9383A]/60 whitespace-nowrap"
            >
              Exit Sample
            </button>
          </div>
          <p className="text-xs text-[#C7C3BA] leading-snug">
            Inspect the fictional 5-entry dossier without altering your local archive.
          </p>
          <div
            role="radiogroup"
            aria-label="Sample preview tier"
            className="grid grid-cols-2 p-1 gap-1 rounded-lg bg-[#07080B] border border-[#1E232E]"
          >
            {(
              [
                { value: 'free', label: 'Free Paywall View' },
                { value: 'pro', label: 'Pro Unlocked View' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={samplePreviewMode === opt.value}
                onClick={() => setSamplePreviewMode(opt.value)}
                className={`min-h-[44px] px-2 rounded-md font-mono text-[10px] transition-colors ${
                  samplePreviewMode === opt.value
                    ? 'bg-[#171B26] text-[#ECEAE4] border border-[#D9383A]/50'
                    : 'text-[#8C93A0] hover:text-[#ECEAE4]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {!isSampleMode && !authUser && realEntryCount >= 1 && !dismissSignInBanner && (
        <div className="rounded-xl border border-[#2B3242] bg-[#0F1117] p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="font-mono text-[10px] tracking-wider text-[#D9383A] inline-flex items-center gap-1.5">
                <Cloud className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>SYNC ENTRY #2+ · 20-ENTRY MEMORY</span>
              </p>
              <p className="text-xs text-[#C7C3BA] leading-snug">
                Sign in with Google to save compact Ledger Records in Firestore and detect recurring loops automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDismissSignInBanner(true)}
              className="min-h-[44px] px-2 font-mono text-[10px] text-[#8C93A0] hover:text-[#ECEAE4] shrink-0"
            >
              Later
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="min-h-[44px] w-full rounded-lg border border-[#2B3242] bg-[#07080B] hover:border-[#D9383A]/55 text-xs font-medium text-[#ECEAE4] inline-flex items-center justify-center gap-2"
          >
            <Cloud className="w-3.5 h-3.5 text-[#D9383A]" aria-hidden="true" />
            <span>{firebaseConfigured ? 'Connect Google Account' : 'Cloud & Privacy Settings'}</span>
          </button>
        </div>
      )}

      <EntryComposer
        voiceMode={voiceMode}
        onVoiceModeChange={setVoiceMode}
        userTier={userTier}
        isFirstCaseFile={isFirstCaseFile}
        priorLedgerCount={compactLedger.length}
        includePriorLedger={includePriorLedger}
        onToggleIncludePriorLedger={() => setIncludePriorLedger((prev) => !prev)}
        draftText={draftText}
        onDraftTextChange={setDraftText}
        threadPrompt={threadPrompt}
        onClearThreadPrompt={() => setThreadPrompt(null)}
        isAnalyzing={isAnalyzing}
        onCancelAnalyze={handleCancelAnalyze}
        isApiConfigured={healthStatus?.configured ?? null}
        hasEntries={entries.length > 0}
        onLoadDemo={handleToggleSampleMode}
        errorMessage={errorMessage}
        onClearError={() => setErrorMessage(null)}
        onRecordingStateChange={setIsRecordingVoice}
        onSubmit={handleAnalyzeSubmit}
      />

      {/* Compact Case Files + Collapsible Arc Map (replaces multi-tab Ledger exploration) */}
      {visibleEntries.length > 0 && (
        <section className="rounded-xl dossier-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-mono text-[11px] tracking-wider text-[#ECEAE4]">
              CASE FILES ({visibleEntries.length})
            </h2>

            <div className="flex items-center gap-1.5">
              {!isSampleMode && entries.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `subtext-backup-${new Date().toISOString().slice(0, 10)}.json`,
                      exportFullArchiveJson(entries),
                      'application/json;charset=utf-8'
                    )
                  }
                  className="min-h-[44px] px-2.5 rounded-lg border border-[#1E232E] bg-[#07080B] hover:border-[#2B3242] font-mono text-[10px] text-[#8C93A0] hover:text-[#ECEAE4] inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Backup</span>
                </button>
              )}

              {visibleEntries.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setShowArcMap((prev) => !prev)}
                  className="min-h-[44px] px-2.5 rounded-lg border border-[#1E232E] bg-[#07080B] font-mono text-[10px] text-[#8C93A0] hover:text-[#ECEAE4] inline-flex items-center gap-1"
                >
                  <span>Map</span>
                  {showArcMap ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          </div>

          {showArcMap && visibleEntries.length >= 2 && (
            <LedgerArcMap
              entries={visibleEntries}
              selectedEntryId={selectedEntry?.id ?? null}
              activeArchetypeFilter={activeArchetypeFilter}
              activeMotifFilter={activeMotifFilter}
              onFilterArchetype={setActiveArchetypeFilter}
              onFilterMotif={setActiveMotifFilter}
              onSelectEntry={handleSelectEntry}
            />
          )}

          {visibleEntries.length >= 2 && (
            <button
              type="button"
              onClick={() => void handleSynthesizeArc()}
              disabled={isSynthesizing}
              className={`min-h-[44px] w-full px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                synthesisAccessMode === 'locked'
                  ? 'border-[#D9383A]/45 bg-[#160D0E] text-[#ECEAE4] hover:bg-[#1F1214]'
                  : 'border-[#2B3242] bg-[#151923] text-[#ECEAE4] hover:bg-[#1B202D]'
              }`}
            >
              {synthesisAccessMode === 'locked' ? (
                <>
                  <Lock className="w-3.5 h-3.5 text-[#D9383A]" aria-hidden="true" />
                  <span>Arc Synthesis · Pro or $29 Deep Audit</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-[#D9383A]" aria-hidden="true" />
                  <span>
                    {isSampleMode
                      ? 'View Sample Arc Synthesis'
                      : synthesis
                        ? 'View Arc Synthesis'
                        : `Synthesize Arc (${visibleEntries.length} files)`}
                  </span>
                </>
              )}
            </button>
          )}

          {visibleEntries.length >= 10 && (
            <button
              type="button"
              onClick={() => void handleRunDeepAudit()}
              disabled={isSynthesizing}
              className="min-h-[44px] w-full px-3.5 rounded-lg border border-[#D9383A]/55 bg-[#D9383A]/15 hover:bg-[#D9383A]/25 text-xs font-semibold text-[#ECEAE4] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D9383A]" aria-hidden="true" />
              <span>
                {planState.deepAuditCredit || userTier === 'pro'
                  ? 'Run Deep Pattern Audit (gemini-4-carbon)'
                  : 'Unlock Entry #10 Deep Pattern Audit ($29)'}
              </span>
            </button>
          )}

          {synthesisError && (
            <p role="alert" className="text-xs text-[#F2A0A2]">
              {synthesisError}
            </p>
          )}

          <ul className="space-y-2">
            {filteredVisibleEntries.map((item) => {
              const isSelected = selectedEntry?.id === item.id;
              const num = visibleEntries.length - visibleEntries.findIndex((e) => e.id === item.id);
              const confirming = confirmDeleteId === item.id;
              return (
                <li
                  key={item.id}
                  className={`rounded-xl border transition-colors ${
                    isSelected
                      ? 'border-[#D9383A]/55 bg-[#141824]'
                      : 'border-[#1E232E] bg-[#07080B] hover:border-[#2B3242]'
                  }`}
                >
                  <div className="flex items-center gap-2 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => handleSelectEntry(item.id)}
                      className="flex-1 min-w-0 min-h-[44px] flex items-center gap-2.5 text-left"
                    >
                      <ArchetypeBadge archetype={item.analysis.primary_archetype} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-[#ECEAE4] truncate">
                          {item.analysis.entry_title}
                        </p>
                        <p className="font-mono text-[10px] text-[#8C93A0] truncate tabular-nums">
                          #{String(num).padStart(2, '0')} · {formatChargeOutOfTen(item.analysis.emotional_charge)}
                          {item.analysis.loops_caught_delta === 1 ? ' · LOOP' : ''}
                          {item.parentEntryId ? ' · THREAD' : ''}
                        </p>
                      </div>
                    </button>

                    {!isSampleMode &&
                      (confirming ? (
                        <button
                          type="button"
                          onClick={() => {
                            handleDeleteEntry(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[44px] px-2.5 rounded-lg bg-[#D9383A] font-mono text-[10px] font-semibold text-[#ECEAE4] shrink-0"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${item.analysis.entry_title}`}
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#8C93A0] hover:text-[#D9383A] shrink-0"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );

  const rightPane =
    dossierPaneMode === 'synthesis' && activeSynthesis ? (
      <SynthesisView
        synthesis={activeSynthesis}
        allEntries={visibleEntries}
        isSynthesizing={isSynthesizing}
        onResynthesize={() => void handleSynthesizeArc()}
        onSelectEntry={handleSelectEntry}
        onBack={() => setDossierPaneMode('entry')}
        errorMessage={synthesisError}
      />
    ) : (
      <AnalysisResultCard
        entry={selectedEntry}
        allEntries={visibleEntries}
        entryNumber={selectedEntryNumber}
        totalLoopsCaught={totalLoopsCaught}
        isAnalyzing={isAnalyzing}
        onCancelAnalyze={handleCancelAnalyze}
        onSelectEntry={handleSelectEntry}
        onToggleWatchCompleted={handleToggleWatchCompleted}
        onOpenFollowUp={(entry, prompt) => setFollowUpTarget({ entry, prompt })}
        onUpgradeClick={handleOpenUpgrade}
        onLoadSampleCase={handleToggleSampleMode}
        userTier={effectiveTier}
        isRecordingVoice={isRecordingVoice}
        isSampleMode={isSampleMode}
        showLeadCapture={showLeadCapture}
        onLeadSubmitted={(weeklyOptIn) => {
          setLeadState({
            submitted: true,
            dismissed: false,
            updatedAt: new Date().toISOString(),
            weeklyBriefingOptIn: weeklyOptIn,
          });
        }}
        onLeadDismissed={() => {
          setLeadState({
            submitted: false,
            dismissed: true,
            updatedAt: new Date().toISOString(),
            weeklyBriefingOptIn: false,
          });
        }}
        overarchingQuestion={activeSynthesis?.overarching_question}
      />
    );

  return (
    <div className="h-dvh overflow-hidden overflow-x-clip flex flex-col bg-[#07080B] text-[#ECEAE4]">
      <div className="subtext-grain" aria-hidden="true" />

      {/* Fixed 56px Top Bar */}
      <header className="relative z-10 shrink-0 h-14 border-b border-[#1E232E] bg-[#07080B]/95 backdrop-blur-sm">
        <div className="h-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDossierPaneMode('entry');
                setMobileView('capture');
                scrollMainTop();
              }}
              className="min-h-[44px] flex items-center text-lg font-semibold tracking-tight text-[#ECEAE4] whitespace-nowrap"
            >
              <span className="font-serif text-[26px] leading-none font-normal">Subtext</span>
            </button>

            <button
              type="button"
              onClick={handleToggleSampleMode}
              className={`min-h-[44px] px-3 rounded-lg border font-mono text-[10px] tracking-wider whitespace-nowrap transition-colors ${
                isSampleMode
                  ? 'border-[#D9383A]/60 bg-[#D9383A]/15 text-[#ECEAE4]'
                  : 'border-[#2B3242] bg-[#0F1117] text-[#8C93A0] hover:text-[#ECEAE4]'
              }`}
            >
              {isSampleMode ? (
                <>
                  <span className="sm:hidden">Exit</span>
                  <span className="hidden sm:inline">Exit Sample</span>
                </>
              ) : (
                <>
                  <span className="sm:hidden">Sample</span>
                  <span className="hidden sm:inline">Preview Sample Case</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums tracking-wider whitespace-nowrap shrink-0">
            <button
              type="button"
              onClick={() => handleOpenUpgrade('header', 'pro_annual')}
              className={`min-h-[44px] px-3 rounded-lg border text-[10px] font-semibold uppercase tracking-wider transition-colors ${
                userTier === 'pro'
                  ? 'border-[#D9383A]/45 bg-[#D9383A]/15 text-[#D9383A]'
                  : 'border-[#D9383A]/55 bg-[#D9383A] text-[#ECEAE4] hover:bg-[#E24446]'
              }`}
            >
              {planState.deepAuditCredit
                ? 'AUDIT CREDIT'
                : userTier === 'pro'
                  ? 'PRO'
                  : 'Upgrade'}
            </button>

            <button
              type="button"
              onClick={() => setShowSettings(true)}
              aria-label="Archive and privacy settings"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-[#1E232E] bg-[#0F1117] text-[#8C93A0] hover:text-[#ECEAE4] hover:border-[#2B3242] transition-colors"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </button>

            <span className="hidden sm:inline-flex items-center px-2.5 h-9 rounded-lg bg-[#0F1117] border border-[#1E232E] text-[#ECEAE4]">
              CASE #{nextEntryNumber} ·{' '}
              <span className={`ml-1 ${totalLoopsCaught > 0 ? 'text-[#D9383A]' : 'text-[#8C93A0]'}`}>
                {totalLoopsCaught} {totalLoopsCaught === 1 ? 'LOOP' : 'LOOPS'}
              </span>
            </span>
            <LiveClock />
          </div>
        </div>
      </header>

      {storageWarning && (
        <div
          role="alert"
          className="relative z-10 shrink-0 bg-[#190D0E] border-b border-[#4A2022] text-[#F2A0A2]"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <p>{storageWarning}</p>
            <button
              type="button"
              onClick={() => setStorageWarning(null)}
              className="min-h-[44px] px-3 font-medium text-[#ECEAE4]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Scrollable Conversion Desk */}
      <main
        ref={mainRef}
        className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-clip subtext-scroll"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 lg:py-8">
          {isDesktop ? (
            <div className="grid grid-cols-12 gap-10 items-start">
              <div className="col-span-5">{composerNode}</div>
              <div className="col-span-7 pl-10 border-l border-[#1E232E] min-h-[560px]">
                {rightPane}
              </div>
            </div>
          ) : (
            <div className="max-w-xl mx-auto">
              {mobileView === 'capture' ? composerNode : rightPane}
            </div>
          )}
        </div>
      </main>

      {/* Fixed 56px Mobile Funnel Bar */}
      <footer className="relative z-10 lg:hidden shrink-0 h-14 border-t border-[#1E232E] bg-[#07080B]/95 backdrop-blur-sm">
        <nav
          aria-label="Mobile funnel navigation"
          className={`h-full max-w-md mx-auto grid items-center gap-1 px-2 ${
            userTier === 'free' ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setMobileView('capture');
              scrollMainTop();
            }}
            aria-current={mobileView === 'capture' ? 'page' : undefined}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              mobileView === 'capture' ? 'text-[#D9383A]' : 'text-[#8C93A0]'
            }`}
          >
            <Mic className="w-4 h-4" aria-hidden="true" />
            <span className="text-[11px] font-medium leading-none">Capture</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileView('dossier');
              scrollMainTop();
            }}
            aria-current={mobileView === 'dossier' ? 'page' : undefined}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              mobileView === 'dossier' ? 'text-[#D9383A]' : 'text-[#8C93A0]'
            }`}
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span className="text-[11px] font-medium leading-none">
              Case ({visibleEntries.length})
            </span>
          </button>

          {userTier === 'free' && (
            <button
              type="button"
              onClick={() => handleOpenUpgrade('hidden_subtext_vault', 'pro_annual')}
              className="min-h-[44px] rounded-lg bg-[#D9383A] text-[#ECEAE4] flex flex-col items-center justify-center gap-0.5"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span className="text-[11px] font-semibold leading-none">Upgrade</span>
            </button>
          )}
        </nav>
      </footer>

      {followUpTarget && (
        <FollowUpDrawer
          parentEntry={followUpTarget.entry}
          prompt={followUpTarget.prompt}
          isSubmitting={isAnalyzing}
          isSampleMode={isSampleMode}
          onSubmitFollowUp={(text, parentEntryId, prompt) =>
            handleAnalyzeSubmit({
              inputKind: 'text',
              text,
              parentEntryId,
              threadPromptUsed: prompt,
            })
          }
          onClose={() => setFollowUpTarget(null)}
        />
      )}

      {upgradeSheet && (
        <UpgradeModal
          triggerSource={upgradeSheet.triggerSource}
          initialIntent={upgradeSheet.intent}
          planState={planState}
          userTier={effectiveTier}
          entryCount={realEntryCount}
          authUid={authUser?.uid ?? null}
          authEmail={authUser?.email ?? null}
          devTierHeadersEnabled={Boolean(healthStatus?.devTierHeadersEnabled)}
          onSelectPlanState={(next) => {
            setSynthesisError(null);
            setPlanState(next);
          }}
          onTrackCheckoutIntent={handleTrackCheckoutIntent}
          onClose={() => setUpgradeSheet(null)}
        />
      )}

      {showSettings && (
        <SettingsModal
          authUser={authUser}
          firebaseConfigured={firebaseConfigured}
          entryCount={entries.length}
          cloudSyncCount={cloudRecords.length}
          onSignIn={async () => {
            const profile = await signInWithGoogle();
            setAuthUser(profile);
            const recs = await fetchLastLedgerRecordsFromCloud(profile.uid, 20);
            setCloudRecords(recs);
          }}
          onSignOut={async () => {
            await signOutUser();
            setAuthUser(null);
            setCloudRecords([]);
          }}
          onExportJson={() =>
            downloadTextFile(
              `subtext-backup-${new Date().toISOString().slice(0, 10)}.json`,
              exportFullArchiveJson(entries),
              'application/json;charset=utf-8'
            )
          }
          onDeleteAllData={handleDeleteAllData}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
