import React, { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  FileAudio,
  Link2,
  Link2Off,
  Loader2,
  Mic,
  Pause,
  PenLine,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { InputKind, UserTier, VoiceMode } from '../types/analysis.ts';
import {
  createAudioRecorder,
  describeMicrophoneError,
  inferAudioMimeType,
  isEmbeddedFrame,
  type MicErrorInfo,
  type RecorderInstanceLike,
} from '../utils/audioCapture.ts';
import { formatDuration } from '../utils/export.ts';

const MAX_TEXT_CHARS = 12_000;
const MAX_RECORDING_SECONDS_FREE = 60;
const MAX_RECORDING_SECONDS_PRO = 300;
const MAX_AUDIO_BYTES_FREE = 1_500_000;
const MAX_AUDIO_BYTES_PRO = 10_000_000;
const BAR_COUNT = 28;

interface EntryComposerProps {
  voiceMode: VoiceMode;
  onVoiceModeChange: (mode: VoiceMode) => void;
  userTier: UserTier;
  isFirstCaseFile: boolean;
  priorLedgerCount: number;
  includePriorLedger: boolean;
  onToggleIncludePriorLedger: () => void;
  draftText: string;
  onDraftTextChange: (text: string) => void;
  threadPrompt: string | null;
  onClearThreadPrompt: () => void;
  isAnalyzing: boolean;
  onCancelAnalyze: () => void;
  isApiConfigured: boolean | null;
  hasEntries: boolean;
  onLoadDemo: () => void;
  errorMessage: string | null;
  onClearError: () => void;
  onRecordingStateChange?: (recording: boolean) => void;
  onSubmit: (payload: {
    inputKind: InputKind;
    text?: string;
    audioBase64?: string;
    audioMimeType?: string;
    audioDurationSec?: number;
    audioFileName?: string;
  }) => Promise<boolean>;
}

const SAMPLE_ENTRIES = [
  {
    label: 'Stairwell delay',
    text: 'I told everyone at the table that I was fine taking on the redesign by myself, even though my calendar is already full through Friday. Right after the meeting ended I walked to the stairwell and stared at my phone for ten minutes without opening a single message. It is easier to look composed and overcommitted than to admit I have no margin left.',
  },
  {
    label: 'Recurring loop',
    text: 'Skipped lunch again to rewrite a slide deck nobody asked me to revise. When my manager asked if I needed another pair of hands, I laughed it off and said it was faster alone. Then I sat in my car for fifteen minutes after work staring at my phone, waiting for the quiet to catch up.',
  },
  {
    label: 'Polite refusal',
    text: 'A close friend asked if I wanted to grab dinner after a rough week and I immediately said I had to catch up on errands. In reality I sat on the couch scrolling through old photos for two hours, slightly relieved and slightly irritated that nobody pushed back.',
  },
];

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function readAudioFileDuration(url: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const audio = new Audio();
    const timer = window.setTimeout(() => {
      cleanup();
      resolve(undefined);
    }, 3000);
    const cleanup = () => {
      window.clearTimeout(timer);
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('error', onError);
      audio.src = '';
    };
    const onLoaded = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? Math.round(audio.duration) : undefined;
      cleanup();
      resolve(dur);
    };
    const onError = () => {
      cleanup();
      resolve(undefined);
    };
    audio.preload = 'metadata';
    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('error', onError);
    audio.src = url;
  });
}

export default function EntryComposer({
  voiceMode,
  onVoiceModeChange,
  userTier,
  isFirstCaseFile,
  priorLedgerCount,
  includePriorLedger,
  onToggleIncludePriorLedger,
  draftText,
  onDraftTextChange,
  threadPrompt,
  onClearThreadPrompt,
  isAnalyzing,
  onCancelAnalyze,
  isApiConfigured,
  hasEntries,
  onLoadDemo,
  errorMessage,
  onClearError,
  onRecordingStateChange,
  onSubmit,
}: EntryComposerProps) {
  const maxRecordingSeconds =
    userTier === 'pro' ? MAX_RECORDING_SECONDS_PRO : MAX_RECORDING_SECONDS_FREE;
  const maxAudioBytes =
    userTier === 'pro' ? MAX_AUDIO_BYTES_PRO : MAX_AUDIO_BYTES_FREE;

  const [inputKind, setInputKind] = useState<InputKind>('audio');

  const [isRequestingMic, setIsRequestingMic] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [canPause, setCanPause] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [signalLow, setSignalLow] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMimeType, setAudioMimeType] = useState<string>('audio/webm');
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState<string | undefined>(undefined);
  const [audioDurationSec, setAudioDurationSec] = useState<number | undefined>(undefined);
  const [audioError, setAudioError] = useState<MicErrorInfo | null>(null);

  const mediaRecorderRef = useRef<RecorderInstanceLike | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const captureInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioPreviewUrlRef = useRef<string | null>(null);
  const isPausedRef = useRef(false);
  const isMountedRef = useRef(true);
  const micRequestIdRef = useRef(0);
  const elapsedSecondsRef = useRef(0);
  const lowSignalSinceRef = useRef<number | null>(null);
  const trackCleanupRef = useRef<Array<() => void>>([]);

  useEffect(() => {
    audioPreviewUrlRef.current = audioPreviewUrl;
  }, [audioPreviewUrl]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    onRecordingStateChange?.(isRecording && !isPaused);
  }, [isRecording, isPaused, onRecordingStateChange]);

  useEffect(() => {
    if (threadPrompt) {
      setInputKind('text');
    }
  }, [threadPrompt]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      micRequestIdRef.current += 1;
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.ondataavailable = null;
          mediaRecorderRef.current.onstop = null;
          mediaRecorderRef.current.onerror = null;
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Ignore recorder teardown errors on unmount
      }
      mediaRecorderRef.current = null;
      stopMediaCleanup();
      if (audioPreviewUrlRef.current) {
        URL.revokeObjectURL(audioPreviewUrlRef.current);
        audioPreviewUrlRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-stop cleanly outside state updater
  useEffect(() => {
    if (isRecording && recordingSeconds >= maxRecordingSeconds) {
      stopRecording();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRecording, recordingSeconds, maxRecordingSeconds]);

  function fillRoundedBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
  ) {
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, radius);
      ctx.fill();
    } else {
      ctx.fillRect(x, y, width, height);
    }
  }

  function drawStaticBars(mode: 'idle' | 'captured' | 'paused') {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 268;
    const h = canvas.clientHeight || 44;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const gap = 4;
    const barW = Math.max(2, (w - gap * (BAR_COUNT - 1)) / BAR_COUNT);
    const midY = h / 2;

    for (let i = 0; i < BAR_COUNT; i++) {
      let norm = 0.12;
      if (mode === 'captured') {
        const wave = Math.sin(i * 0.65) * 0.25 + Math.cos(i * 1.15) * 0.18;
        norm = Math.min(0.88, Math.max(0.18, 0.45 + wave));
      } else if (mode === 'paused') {
        norm = 0.18 + ((i * 3) % 4) * 0.05;
      }
      const barH = Math.max(4, norm * (h - 6));
      const x = i * (barW + gap);
      ctx.fillStyle =
        mode === 'captured' ? '#8C93A0' : mode === 'paused' ? '#704345' : '#1E232E';
      fillRoundedBar(ctx, x, midY - barH / 2, barW, barH, barW / 2);
    }
  }

  useEffect(() => {
    if (!isRecording) {
      drawStaticBars(audioBase64 ? 'captured' : 'idle');
    } else if (isPaused) {
      drawStaticBars('paused');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRecording, isPaused, audioBase64, inputKind]);

  function stopMediaCleanup() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (trackCleanupRef.current.length > 0) {
      for (const detach of trackCleanupRef.current) {
        detach();
      }
      trackCleanupRef.current = [];
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    lowSignalSinceRef.current = null;
    if (isMountedRef.current) {
      setSignalLow(false);
    }
  }

  function clearAudio() {
    if (audioPreviewUrlRef.current) {
      URL.revokeObjectURL(audioPreviewUrlRef.current);
      audioPreviewUrlRef.current = null;
    }
    setAudioPreviewUrl(null);
    setAudioBase64(null);
    setAudioFileName(undefined);
    setAudioDurationSec(undefined);
    setRecordingSeconds(0);
    elapsedSecondsRef.current = 0;
    setAudioError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (captureInputRef.current) {
      captureInputRef.current.value = '';
    }
  }

  function stopRecording() {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
        return;
      } catch {
        // Fall through to manual cleanup if recorder.stop() fails
      }
    }
    mediaRecorderRef.current = null;
    stopMediaCleanup();
    if (isMountedRef.current) {
      setIsRequestingMic(false);
      setIsRecording(false);
      setIsPaused(false);
    }
  }

  function togglePauseRecording() {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    if (rec.state === 'recording' && typeof rec.pause === 'function') {
      rec.pause();
      setIsPaused(true);
      isPausedRef.current = true;
      setSignalLow(false);
      lowSignalSinceRef.current = null;
    } else if (rec.state === 'paused' && typeof rec.resume === 'function') {
      rec.resume();
      setIsPaused(false);
      isPausedRef.current = false;
    }
  }

  async function ingestAudioFile(file: File) {
    onClearError();
    setAudioError(null);

    if (file.size > maxAudioBytes) {
      setAudioError({
        title: 'Audio file exceeds limit',
        detail:
          userTier === 'free'
            ? 'Free audio entries are capped at ~60 seconds (1.5 MB). Switch to Pro for 5-minute recordings.'
            : 'Audio file exceeds 10 MB (~5 minutes). Choose a shorter clip.',
      });
      return;
    }

    clearAudio();
    const previewUrl = URL.createObjectURL(file);
    setAudioPreviewUrl(previewUrl);
    setAudioMimeType(inferAudioMimeType(file.type, file.name));
    setAudioFileName(file.name);

    try {
      const [buffer, duration] = await Promise.all([
        file.arrayBuffer(),
        readAudioFileDuration(previewUrl),
      ]);
      setAudioBase64(arrayBufferToBase64(buffer));
      if (duration) setAudioDurationSec(duration);
    } catch {
      setAudioError({
        title: 'Could not read audio file',
        detail: 'Failed to read the selected audio file. Try a different clip or format.',
      });
    }
  }

  async function startRecording() {
    if (isRequestingMic || isRecording || isAnalyzing) {
      return;
    }

    onClearError();
    setAudioError(null);
    clearAudio();

    const isSecureContext =
      typeof window !== 'undefined' ? window.isSecureContext : true;
    const hasMediaDevices = Boolean(
      typeof navigator !== 'undefined' &&
        navigator.mediaDevices &&
        typeof navigator.mediaDevices.getUserMedia === 'function'
    );
    const hasMediaRecorder = typeof MediaRecorder !== 'undefined';
    const isEmbedded = isEmbeddedFrame();

    if (!isSecureContext || !hasMediaDevices || !hasMediaRecorder) {
      setAudioError(
        describeMicrophoneError(null, {
          isSecureContext,
          hasMediaDevices,
          hasMediaRecorder,
          isEmbedded,
        })
      );
      return;
    }

    const requestId = ++micRequestIdRef.current;
    setIsRequestingMic(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isMountedRef.current || micRequestIdRef.current !== requestId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;

      const attachRecorderHandlers = (
        recorder: RecorderInstanceLike,
        fallbackMime: string
      ) => {
        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onerror = (event) => {
          mediaRecorderRef.current = null;
          stopMediaCleanup();
          if (!isMountedRef.current) return;
          setIsRequestingMic(false);
          setIsRecording(false);
          setIsPaused(false);
          setAudioError(
            describeMicrophoneError(event?.error ?? event, {
              isSecureContext,
              hasMediaDevices,
              hasMediaRecorder,
              isEmbedded,
            })
          );
        };

        recorder.onstop = async () => {
          const mime = recorder.mimeType || fallbackMime || 'audio/webm';
          const blob = new Blob(chunksRef.current, { type: mime });
          chunksRef.current = [];
          const finalDuration = elapsedSecondsRef.current;
          mediaRecorderRef.current = null;
          stopMediaCleanup();
          if (!isMountedRef.current) return;
          setIsRequestingMic(false);
          setIsRecording(false);
          setIsPaused(false);

          if (blob.size === 0) {
            setAudioError({
              title: 'No audio captured',
              detail:
                'No audio data was recorded. Check that your microphone is unmuted and try again.',
            });
            return;
          }

          if (blob.size > maxAudioBytes) {
            setAudioError({
              title: 'Recording exceeds size limit',
              detail:
                userTier === 'free'
                  ? 'Free audio entries are capped at ~60 seconds (1.5 MB). Switch to Pro for 5-minute recordings.'
                  : 'Recording exceeds 10 MB (~5 minutes). Record a shorter entry.',
            });
            return;
          }

          const previewUrl = URL.createObjectURL(blob);
          setAudioPreviewUrl(previewUrl);
          setAudioMimeType(mime);
          setAudioFileName('Bedside capture');
          setAudioDurationSec(finalDuration > 0 ? finalDuration : undefined);

          try {
            const buffer = await blob.arrayBuffer();
            if (!isMountedRef.current) return;
            setAudioBase64(arrayBufferToBase64(buffer));
          } catch {
            if (!isMountedRef.current) return;
            setAudioError({
              title: 'Could not encode audio',
              detail: 'Could not encode the recorded audio clip. Please try again.',
            });
          }
        };
      };

      const created = createAudioRecorder(stream);
      let activeRecorder: RecorderInstanceLike = created.recorder;
      chunksRef.current = [];
      mediaRecorderRef.current = activeRecorder;
      attachRecorderHandlers(activeRecorder, created.mimeType);

      try {
        activeRecorder.start();
      } catch (startErr) {
        if (!created.usedExplicitMime) {
          throw startErr;
        }
        // Retry once with an optionless MediaRecorder for browser codec quirks
        activeRecorder.ondataavailable = null;
        activeRecorder.onstop = null;
        activeRecorder.onerror = null;
        const fallbackRecorder = new MediaRecorder(stream);
        activeRecorder = fallbackRecorder;
        chunksRef.current = [];
        mediaRecorderRef.current = activeRecorder;
        attachRecorderHandlers(activeRecorder, fallbackRecorder.mimeType || 'audio/webm');
        activeRecorder.start();
      }

      setCanPause(
        typeof activeRecorder.pause === 'function' &&
          typeof activeRecorder.resume === 'function'
      );

      // Stop cleanly if the microphone disconnects mid-recording
      const cleanups: Array<() => void> = [];
      for (const track of stream.getAudioTracks()) {
        const onEnded = () => {
          stopRecording();
        };
        track.addEventListener('ended', onEnded);
        cleanups.push(() => track.removeEventListener('ended', onEnded));
      }
      trackCleanupRef.current = cleanups;

      setIsRequestingMic(false);
      setIsRecording(true);
      setIsPaused(false);
      isPausedRef.current = false;
      setRecordingSeconds(0);
      elapsedSecondsRef.current = 0;

      timerRef.current = window.setInterval(() => {
        if (isPausedRef.current) return;
        elapsedSecondsRef.current += 1;
        setRecordingSeconds(elapsedSecondsRef.current);
      }, 1000);

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          if (ctx.state === 'suspended') {
            void ctx.resume().catch(() => {});
          }
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          const freqData = new Uint8Array(analyser.frequencyBinCount);

          const tick = (now: number) => {
            const canvas = canvasRef.current;
            if (canvas && !isPausedRef.current) {
              analyser.getByteFrequencyData(freqData);

              // Signal quality check
              let sum = 0;
              for (let i = 0; i < freqData.length; i++) sum += freqData[i] ?? 0;
              const avg = freqData.length ? sum / freqData.length : 0;
              if (avg < 4) {
                if (lowSignalSinceRef.current === null) lowSignalSinceRef.current = now;
                else if (now - lowSignalSinceRef.current > 2200) {
                  setSignalLow(true);
                }
              } else {
                lowSignalSinceRef.current = null;
                setSignalLow(false);
              }

              const cctx = canvas.getContext('2d');
              if (cctx) {
                const dpr = window.devicePixelRatio || 1;
                const w = canvas.clientWidth || 268;
                const h = canvas.clientHeight || 44;
                if (
                  canvas.width !== Math.round(w * dpr) ||
                  canvas.height !== Math.round(h * dpr)
                ) {
                  canvas.width = Math.round(w * dpr);
                  canvas.height = Math.round(h * dpr);
                }
                cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                cctx.clearRect(0, 0, w, h);

                const gap = 4;
                const barW = Math.max(2, (w - gap * (BAR_COUNT - 1)) / BAR_COUNT);
                const midY = h / 2;

                for (let i = 0; i < BAR_COUNT; i++) {
                  const dist = Math.abs(i - (BAR_COUNT - 1) / 2);
                  const bin = Math.min(freqData.length - 1, Math.floor(dist));
                  const val = freqData[bin] ?? 0;
                  const norm = Math.max(0.12, Math.min(1, val / 190));
                  const barH = Math.max(4, norm * (h - 6));
                  const x = i * (barW + gap);
                  cctx.fillStyle = norm > 0.25 ? '#D9383A' : '#8C3336';
                  fillRoundedBar(cctx, x, midY - barH / 2, barW, barH, barW / 2);
                }
              }
            }
            rafRef.current = window.requestAnimationFrame(tick);
          };
          rafRef.current = window.requestAnimationFrame(tick);
        }
      } catch {
        // Optional live waveform; recording continues normally
      }
    } catch (err) {
      mediaRecorderRef.current = null;
      stopMediaCleanup();
      if (!isMountedRef.current) return;
      setIsRequestingMic(false);
      setIsRecording(false);
      setIsPaused(false);
      setAudioError(
        describeMicrophoneError(err, {
          isSecureContext,
          hasMediaDevices,
          hasMediaRecorder,
          isEmbedded,
        })
      );
    }
  }

  async function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await ingestAudioFile(file);
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDraggingFile(false);
    if (isRecording) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (
      !file.type.startsWith('audio/') &&
      !/\.(m4a|mp3|wav|webm|ogg|opus|aac|flac)$/i.test(file.name)
    ) {
      setAudioError({
        title: 'Unsupported file type',
        detail: 'Please drop an audio file (.mp3, .m4a, .wav, .webm, .ogg, or .opus).',
      });
      return;
    }
    await ingestAudioFile(file);
  }

  async function submitCurrentEntry() {
    if (isAnalyzing || isRecording || isRequestingMic) return;
    onClearError();

    if (inputKind === 'text') {
      const trimmed = draftText.trim();
      if (!trimmed || trimmed.length > MAX_TEXT_CHARS) return;
      const ok = await onSubmit({ inputKind: 'text', text: trimmed });
      if (ok) {
        onDraftTextChange('');
        if (threadPrompt) onClearThreadPrompt();
      }
    } else {
      if (!audioBase64) return;
      const ok = await onSubmit({
        inputKind: 'audio',
        audioBase64,
        audioMimeType,
        audioDurationSec: audioDurationSec ?? (recordingSeconds > 0 ? recordingSeconds : undefined),
        audioFileName,
      });
      if (ok) {
        clearAudio();
      }
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    await submitCurrentEntry();
  }

  const wordCount = draftText.trim() ? draftText.trim().split(/\s+/).length : 0;
  const charCount = draftText.length;
  const isOverTextLimit = charCount > MAX_TEXT_CHARS;
  const canSubmit =
    !isAnalyzing &&
    !isRecording &&
    !isRequestingMic &&
    ((inputKind === 'text' && draftText.trim().length > 0 && !isOverTextLimit) ||
      (inputKind === 'audio' && Boolean(audioBase64)));

  return (
    <form
      onSubmit={handleFormSubmit}
      className="min-h-[calc(100dvh-148px)] lg:min-h-[600px] flex flex-col justify-between gap-6"
    >
      {/* Top Zone: Segmented Voice Dial & Prior-Ledger Link Toggle */}
      <div className="space-y-2.5">
        <div
          role="radiogroup"
          aria-label="Voice dial"
          className="grid grid-cols-2 p-1 rounded-xl bg-[#0F1117] border border-[#1E232E]"
        >
          <button
            type="button"
            role="radio"
            aria-checked={voiceMode === 'detective'}
            onClick={() => onVoiceModeChange('detective')}
            className={`min-h-[44px] px-4 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              voiceMode === 'detective'
                ? 'bg-[#171B26] text-[#ECEAE4] border border-[#2B3242]'
                : 'text-[#8C93A0] hover:text-[#ECEAE4] border border-transparent'
            }`}
          >
            Detective
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={voiceMode === 'clinical'}
            onClick={() => onVoiceModeChange('clinical')}
            className={`min-h-[44px] px-4 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              voiceMode === 'clinical'
                ? 'bg-[#171B26] text-[#ECEAE4] border border-[#2B3242]'
                : 'text-[#8C93A0] hover:text-[#ECEAE4] border border-transparent'
            }`}
          >
            Clinical
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 px-0.5 text-[11px] font-mono text-[#8C93A0]">
          <span>
            {voiceMode === 'detective' ? 'OBSERVANT · RESTRAINED' : 'PLAIN · LOWER-INTENSITY'}
          </span>

          {userTier === 'free' && !isFirstCaseFile ? (
            <span
              className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[#8C93A0] border border-[#1E232E] tabular-nums"
              title="Upgrade to Pro or use First Case File to cross-check prior entries"
            >
              <Link2Off className="w-3 h-3" aria-hidden="true" />
              <span>STANDALONE · FREE</span>
            </span>
          ) : userTier === 'free' && isFirstCaseFile ? (
            <span
              className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[#ECEAE4] bg-[#151923] border border-[#2B3242] tabular-nums"
              title="First Case File unlocks up to 3 prior entries for cross-checking"
            >
              <Link2 className="w-3 h-3 text-[#D9383A]" aria-hidden="true" />
              <span>FIRST CASE · UP TO 3 PRIOR</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={onToggleIncludePriorLedger}
              aria-pressed={includePriorLedger}
              title="Toggle cross-checking against your last 20 ledger entries"
              className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 transition-colors tabular-nums ${
                includePriorLedger && priorLedgerCount > 0
                  ? 'text-[#ECEAE4] bg-[#151923] border border-[#2B3242] hover:border-[#D9383A]/50'
                  : 'text-[#8C93A0] border border-transparent hover:text-[#ECEAE4] hover:border-[#1E232E]'
              }`}
            >
              {includePriorLedger ? (
                <Link2 className="w-3 h-3 text-[#D9383A]" aria-hidden="true" />
              ) : (
                <Link2Off className="w-3 h-3" aria-hidden="true" />
              )}
              <span>
                {includePriorLedger
                  ? priorLedgerCount > 0
                    ? `LINKED · ${priorLedgerCount} PRIOR`
                    : 'LINKED · STANDBY'
                  : 'ISOLATED'}
              </span>
            </button>
          )}
        </div>

        {isApiConfigured === false && (
          <div className="rounded-lg border border-[#2B3242] bg-[#0F1117] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#8C93A0] flex items-center justify-between gap-3 flex-wrap">
            <span>
              Live inference requires <code className="font-mono text-[#ECEAE4]">GEMINI_API_KEY</code> in{' '}
              <code className="font-mono text-[#ECEAE4]">.env.local</code>.
            </span>
            {!hasEntries && (
              <button
                type="button"
                onClick={onLoadDemo}
                className="font-mono text-[10px] tracking-wider text-[#D9383A] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                LOAD SAMPLES
              </button>
            )}
          </div>
        )}
      </div>

      {/* Lower-Center Hero Capture Zone */}
      <div className="flex-1 flex flex-col justify-end gap-5 pt-2">
        {inputKind === 'audio' ? (
          <div className="flex flex-col items-center text-center gap-6">
            <div className="space-y-2 max-w-sm">
              <h1 className="font-serif text-[34px] sm:text-[40px] leading-[1.06] tracking-tight text-[#ECEAE4] [text-wrap:balance]">
                {isRecording
                  ? isPaused
                    ? 'Recording paused.'
                    : 'Capturing voice entry...'
                  : audioBase64
                    ? 'Audio captured.'
                    : 'Speak before the story edits itself.'}
              </h1>
              <p className="text-xs text-[#8C93A0] leading-relaxed">
                {isRecording
                  ? 'Hesitations, tempo shifts, and pauses are analyzed directly.'
                  : audioBase64
                    ? 'Raw audio is discarded from memory right after inference.'
                    : `Up to ${Math.round(maxRecordingSeconds / 60)} ${maxRecordingSeconds === 60 ? 'minute' : 'minutes'} of ephemeral bedside audio, or drop a clip below.`}
              </p>
            </div>

            {/* Canvas Live Waveform / Drag-and-Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isRecording) setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleDrop}
              className={`w-full max-w-[320px] rounded-xl px-4 py-3.5 space-y-2.5 transition-colors dossier-card ${
                isDraggingFile ? 'border-[#D9383A] bg-[#160E10]' : ''
              }`}
            >
              <canvas
                ref={canvasRef}
                aria-hidden="true"
                className="w-full h-11 block"
              />
              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-[#8C93A0]">
                <span className="inline-flex items-center gap-1.5">
                  {isRecording && !isPaused && (
                    <span className="w-2 h-2 rounded-full bg-[#D9383A]" aria-hidden="true" />
                  )}
                  <span className={isRecording ? 'text-[#ECEAE4]' : ''}>
                    {formatDuration(recordingSeconds)}
                  </span>
                  {isRecording && !isPaused && (
                    <span
                      className={`text-[10px] ${
                        signalLow ? 'text-[#E2B45A]' : 'text-[#8C93A0]'
                      }`}
                    >
                      · {signalLow ? 'LOW INPUT' : 'SIGNAL OK'}
                    </span>
                  )}
                  {isRecording && isPaused && (
                    <span className="text-[10px] text-[#E2B45A]">· PAUSED</span>
                  )}
                </span>
                <span>
                  {isDraggingFile ? 'DROP AUDIO' : `${formatDuration(maxRecordingSeconds)} MAX`}
                </span>
              </div>
            </div>

            {/* Hero Thumb-Reachable Circular Crimson Record Button (+ Pause/Resume) */}
            {!audioBase64 || isRecording ? (
              <div className="flex flex-col items-center gap-3">
                <div className="flex items-center justify-center gap-4">
                  <div className="relative inline-flex items-center justify-center">
                    {isRecording && !isPaused && (
                      <span
                        className="absolute inset-0 rounded-full border border-[#D9383A] record-ring pointer-events-none"
                        aria-hidden="true"
                      />
                    )}
                    <button
                      type="button"
                      onClick={isRecording ? stopRecording : startRecording}
                      disabled={isRequestingMic || isAnalyzing}
                      aria-label={
                        isRequestingMic
                          ? 'Requesting microphone access'
                          : isRecording
                            ? 'Stop recording'
                            : 'Start voice recording'
                      }
                      className={`relative w-24 h-24 rounded-full flex items-center justify-center transition-transform active:scale-95 disabled:opacity-70 disabled:cursor-wait focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9383A] ${
                        isRecording
                          ? 'bg-[#0F1117] border-2 border-[#D9383A] text-[#D9383A]'
                          : 'bg-[#D9383A] hover:bg-[#E24446] text-[#ECEAE4] border border-[#E85B5D]/40 shadow-[0_8px_28px_rgba(217,56,58,0.22)]'
                      }`}
                    >
                      {isRequestingMic ? (
                        <Loader2 className="w-8 h-8 animate-spin" aria-hidden="true" />
                      ) : isRecording ? (
                        <Square className="w-7 h-7 fill-current" aria-hidden="true" />
                      ) : (
                        <Mic className="w-8 h-8" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {isRecording && canPause && (
                    <button
                      type="button"
                      onClick={togglePauseRecording}
                      aria-label={isPaused ? 'Resume recording' : 'Pause recording'}
                      className="w-12 h-12 rounded-full border border-[#2B3242] bg-[#0F1117] hover:bg-[#171B26] text-[#ECEAE4] flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#D9383A]"
                    >
                      {isPaused ? (
                        <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                      ) : (
                        <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>

                <span className="font-mono text-[11px] tracking-wider text-[#8C93A0]">
                  {isRequestingMic
                    ? 'REQUESTING MICROPHONE...'
                    : isRecording
                      ? isPaused
                        ? 'PAUSED · TAP TO STOP OR RESUME'
                        : 'TAP SQUARE TO STOP'
                      : 'TAP TO RECORD'}
                </span>
              </div>
            ) : (
              <div className="w-full rounded-xl dossier-card p-4 space-y-3 text-left">
                <div className="flex items-center justify-between gap-2 text-xs text-[#8C93A0]">
                  <span className="inline-flex items-center gap-1.5 truncate font-mono text-[#ECEAE4]">
                    <FileAudio className="w-3.5 h-3.5 text-[#D9383A] shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {audioFileName || 'Bedside capture'}
                      {audioDurationSec ? ` · ${formatDuration(audioDurationSec)}` : ''}
                    </span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={startRecording}
                      aria-label="Record again"
                      className="min-h-[44px] min-w-[44px] -my-2 inline-flex items-center justify-center text-[#8C93A0] hover:text-[#ECEAE4] transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={clearAudio}
                      aria-label="Discard recording"
                      className="min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center text-[#8C93A0] hover:text-[#D9383A] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {audioPreviewUrl && <audio controls src={audioPreviewUrl} className="w-full h-11" />}
              </div>
            )}

            {audioError && (
              <div
                role="alert"
                className="w-full max-w-sm rounded-xl border border-[#4A2022] bg-[#190D0E] p-3.5 text-left space-y-2.5"
              >
                <div className="space-y-1">
                  <p className="font-mono text-[11px] font-semibold tracking-wide text-[#F2A0A2]">
                    {audioError.title}
                  </p>
                  <p className="text-xs leading-relaxed text-[#E3B7B8]">
                    {audioError.detail}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {audioError.canOpenNewTab && typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[34px] px-2.5 rounded-lg border border-[#D9383A]/50 bg-[#D9383A]/15 hover:bg-[#D9383A]/25 text-[11px] font-medium text-[#ECEAE4] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Open in new tab</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => captureInputRef.current?.click()}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[#D9383A]/50 bg-[#D9383A]/15 hover:bg-[#D9383A]/25 text-[11px] font-medium text-[#ECEAE4] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Mic className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Record with device mic</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[#4A2022] bg-[#0F1117] hover:bg-[#151923] text-[11px] font-medium text-[#ECEAE4] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Upload audio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      micRequestIdRef.current += 1;
                      setIsRequestingMic(false);
                      setInputKind('text');
                      setAudioError(null);
                      onClearError();
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[#4A2022] bg-[#0F1117] hover:bg-[#151923] text-[11px] font-medium text-[#ECEAE4] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <PenLine className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Type raw note</span>
                  </button>
                </div>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="w-full rounded-xl border border-[#4A2022] bg-[#190D0E] p-3.5 text-xs text-[#F2A0A2] text-left"
              >
                {errorMessage}
              </div>
            )}

            {audioBase64 && !isRecording && (
              <div className="w-full space-y-2">
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="w-full min-h-[48px] px-6 rounded-xl bg-[#D9383A] hover:bg-[#E24446] text-[#ECEAE4] text-sm font-semibold tracking-tight inline-flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                      <span>Analyzing audio...</span>
                    </>
                  ) : (
                    <span>Analyze recording</span>
                  )}
                </button>
                {isAnalyzing && (
                  <button
                    type="button"
                    onClick={onCancelAnalyze}
                    className="w-full min-h-[38px] text-xs text-[#8C93A0] hover:text-[#ECEAE4] transition-colors"
                  >
                    Cancel request
                  </button>
                )}
              </div>
            )}

            {/* Subtle Secondary Toggle Underneath */}
            <div className="flex items-center justify-center gap-4 text-xs text-[#8C93A0]">
              <button
                type="button"
                onClick={() => {
                  micRequestIdRef.current += 1;
                  setIsRequestingMic(false);
                  if (isRecording) stopRecording();
                  setInputKind('text');
                  onClearError();
                }}
                className="min-h-[44px] px-2 inline-flex items-center gap-1.5 hover:text-[#ECEAE4] transition-colors whitespace-nowrap"
              >
                <PenLine className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Or type a raw note</span>
              </button>

              <span className="text-[#1E232E]" aria-hidden="true">
                ·
              </span>

              <label className="min-h-[44px] px-2 inline-flex items-center gap-1.5 hover:text-[#ECEAE4] cursor-pointer transition-colors whitespace-nowrap">
                <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Upload audio</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.m4a,.mp3,.wav,.webm,.ogg,.opus,.aac,.flac"
                  onChange={handleFileInput}
                  className="sr-only"
                />
              </label>

              {/* Native device microphone fallback (launches Android/iOS voice recorder) */}
              <input
                ref={captureInputRef}
                type="file"
                accept="audio/*"
                capture
                onChange={handleFileInput}
                className="sr-only"
              />
            </div>
          </div>
        ) : (
          /* Minimalist Raw Note Textarea */
          <div className="flex flex-col gap-4">
            <div className="space-y-1.5">
              <h1 className="font-serif text-[30px] sm:text-[34px] leading-[1.08] tracking-tight text-[#ECEAE4]">
                Write the raw version.
              </h1>
              <p className="text-xs text-[#8C93A0]">
                Saved locally as you type until analyzed.
              </p>
            </div>

            {threadPrompt && (
              <div className="rounded-xl border border-[#D9383A]/40 bg-[#160E10] px-4 py-3 flex items-start justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <span className="font-mono text-[10px] tracking-wider text-[#D9383A] block">
                    FOLLOW-UP THREAD
                  </span>
                  <p className="text-xs leading-relaxed text-[#ECEAE4]">{threadPrompt}</p>
                </div>
                <button
                  type="button"
                  onClick={onClearThreadPrompt}
                  aria-label="Dismiss follow-up thread prompt"
                  className="min-h-[32px] min-w-[32px] -mr-1 -mt-1 inline-flex items-center justify-center rounded text-[#8C93A0] hover:text-[#ECEAE4] transition-colors shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}

            <div
              className={`rounded-xl dossier-card transition-colors ${
                isOverTextLimit ? 'border-[#D9383A]' : 'focus-within:border-[#D9383A]'
              }`}
            >
              <label htmlFor="entry-textarea" className="sr-only">
                Write a raw note
              </label>
              <textarea
                id="entry-textarea"
                value={draftText}
                onChange={(e) => {
                  onDraftTextChange(e.target.value);
                  if (errorMessage) onClearError();
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void submitCurrentEntry();
                  }
                }}
                rows={7}
                placeholder={
                  threadPrompt ||
                  "Write what happened—or the version you'd rather tell..."
                }
                className="w-full min-h-[190px] p-4 bg-transparent text-[15px] leading-relaxed text-[#ECEAE4] placeholder:text-[#5B6270] focus:outline-none resize-y"
              />
              <div className="flex items-center justify-between px-4 py-2 border-t border-[#1E232E] text-xs text-[#8C93A0]">
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isOverTextLimit ? 'text-[#D9383A]' : ''
                  }`}
                >
                  {wordCount} {wordCount === 1 ? 'word' : 'words'} · {charCount.toLocaleString()} /{' '}
                  {MAX_TEXT_CHARS.toLocaleString()} chars
                </span>
                {draftText.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onDraftTextChange('')}
                    className="min-h-[44px] min-w-[44px] -my-2 -mr-2 px-3 inline-flex items-center justify-center gap-1.5 text-xs text-[#8C93A0] hover:text-[#ECEAE4] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-[#8C93A0]">
              <span className="font-mono text-[10px] tracking-wider">PROMPTS:</span>
              {SAMPLE_ENTRIES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    onDraftTextChange(sample.text);
                    onClearError();
                  }}
                  className="min-h-[38px] py-1 underline underline-offset-4 decoration-[#2B3242] hover:text-[#D9383A] hover:decoration-current transition-colors text-left"
                >
                  {sample.label}
                </button>
              ))}
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-[#4A2022] bg-[#190D0E] p-3.5 text-xs text-[#F2A0A2]"
              >
                {errorMessage}
              </div>
            )}

            <div className="space-y-2">
              <button
                type="submit"
                disabled={!canSubmit}
                className="w-full min-h-[48px] px-6 rounded-xl bg-[#D9383A] hover:bg-[#E24446] text-[#ECEAE4] text-sm font-semibold tracking-tight inline-flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                    <span>Analyzing entry...</span>
                  </>
                ) : (
                  <>
                    <span>Analyze entry</span>
                    <span className="hidden sm:inline font-mono text-[10px] font-normal text-[#ECEAE4]/70 ml-1">
                      ⌘↵
                    </span>
                  </>
                )}
              </button>

              {isAnalyzing && (
                <button
                  type="button"
                  onClick={onCancelAnalyze}
                  className="w-full min-h-[38px] text-xs text-[#8C93A0] hover:text-[#ECEAE4] transition-colors"
                >
                  Cancel request
                </button>
              )}
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setInputKind('audio');
                  onClearError();
                }}
                className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-xs text-[#8C93A0] hover:text-[#ECEAE4] transition-colors whitespace-nowrap"
              >
                <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Return to voice capture</span>
              </button>
            </div>
          </div>
        )}

        {/* Quiet Monospace Trust Footer */}
        <p className="text-center font-mono text-[10px] tracking-[0.14em] text-[#8C93A0]/75 pt-1">
          EPHEMERAL AUDIO · LOCAL LEDGER · NO TRACKERS
        </p>
      </div>
    </form>
  );
}
