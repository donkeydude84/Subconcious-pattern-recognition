import React, { useEffect, useRef, useState } from 'react';
import {
  FileAudio,
  Loader2,
  Mic,
  PenLine,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type { InputKind, VoiceMode } from '../types/analysis.ts';
import { formatDuration } from '../utils/export.ts';

const MAX_RECORDING_SECONDS = 180;

interface EntryComposerProps {
  voiceMode: VoiceMode;
  onVoiceModeChange: (mode: VoiceMode) => void;
  priorLedgerCount: number;
  isAnalyzing: boolean;
  errorMessage: string | null;
  onClearError: () => void;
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
    label: 'Sample 1 · Stairwell delay',
    text: 'I told everyone at the table that I was fine taking on the redesign by myself, even though my calendar is already full through Friday. Right after the meeting ended I walked to the stairwell and stared at my phone for ten minutes without opening a single message. It is easier to look composed and overcommitted than to admit I have no margin left.',
  },
  {
    label: 'Sample 2 · Recurring loop',
    text: 'Skipped lunch again to rewrite a slide deck nobody asked me to revise. When my manager asked if I needed another pair of hands, I laughed it off and said it was faster alone. Then I sat in my car for fifteen minutes after work staring at my phone, waiting for the quiet to catch up.',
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

export default function EntryComposer({
  voiceMode,
  onVoiceModeChange,
  priorLedgerCount,
  isAnalyzing,
  errorMessage,
  onClearError,
  onSubmit,
}: EntryComposerProps) {
  const [inputKind, setInputKind] = useState<InputKind>('audio');
  const [text, setText] = useState('');

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMimeType, setAudioMimeType] = useState<string>('audio/webm');
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState<string | undefined>(undefined);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [meterLevels, setMeterLevels] = useState<number[]>(() => Array(24).fill(0.1));

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      stopMediaCleanup();
      if (audioPreviewUrl) {
        URL.revokeObjectURL(audioPreviewUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopMediaCleanup() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setMeterLevels(Array(24).fill(0.1));
  }

  function clearAudio() {
    if (audioPreviewUrl) {
      URL.revokeObjectURL(audioPreviewUrl);
    }
    setAudioPreviewUrl(null);
    setAudioBase64(null);
    setAudioFileName(undefined);
    setRecordingSeconds(0);
    setAudioError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopMediaCleanup();
      setIsRecording(false);
    }
  }

  async function startRecording() {
    onClearError();
    setAudioError(null);
    clearAudio();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setAudioError(
        'Microphone capture is unavailable here. Upload an audio clip or type a raw note.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const supportedMime =
        typeof MediaRecorder !== 'undefined'
          ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || ''
          : '';

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const mime = recorder.mimeType || supportedMime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        chunksRef.current = [];
        stopMediaCleanup();
        setIsRecording(false);

        if (blob.size === 0) {
          setAudioError('No audio was captured. Try speaking closer to the microphone.');
          return;
        }

        const previewUrl = URL.createObjectURL(blob);
        setAudioPreviewUrl(previewUrl);
        setAudioMimeType(mime);
        setAudioFileName('Bedside capture');

        try {
          const buffer = await blob.arrayBuffer();
          setAudioBase64(arrayBufferToBase64(buffer));
        } catch {
          setAudioError('Could not encode recorded audio. Please try again.');
        }
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);

      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORDING_SECONDS) {
            stopRecording();
            return MAX_RECORDING_SECONDS;
          }
          return next;
        });
      }, 1000);

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          const freqData = new Uint8Array(analyser.frequencyBinCount);

          const tick = () => {
            analyser.getByteFrequencyData(freqData);
            const bars: number[] = [];
            for (let i = 0; i < 24; i++) {
              const val = freqData[i] ?? 0;
              bars.push(Math.max(0.1, Math.min(1, val / 205)));
            }
            setMeterLevels(bars);
            rafRef.current = window.requestAnimationFrame(tick);
          };
          rafRef.current = window.requestAnimationFrame(tick);
        }
      } catch {
        // Optional waveform meter; recording continues normally
      }
    } catch {
      stopMediaCleanup();
      setIsRecording(false);
      setAudioError(
        'Microphone access was denied or unavailable. Check browser permissions or upload a clip.'
      );
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    onClearError();
    setAudioError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      setAudioError('Audio file exceeds 15 MB. Choose a shorter clip.');
      return;
    }

    clearAudio();
    const previewUrl = URL.createObjectURL(file);
    setAudioPreviewUrl(previewUrl);
    setAudioMimeType(file.type || 'audio/mpeg');
    setAudioFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      setAudioBase64(arrayBufferToBase64(buffer));
    } catch {
      setAudioError('Failed to read the selected audio file.');
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isAnalyzing || isRecording) return;
    onClearError();

    if (inputKind === 'text') {
      const trimmed = text.trim();
      if (!trimmed) return;
      const ok = await onSubmit({ inputKind: 'text', text: trimmed });
      if (ok) {
        setText('');
      }
    } else {
      if (!audioBase64) return;
      const ok = await onSubmit({
        inputKind: 'audio',
        audioBase64,
        audioMimeType,
        audioDurationSec: recordingSeconds > 0 ? recordingSeconds : undefined,
        audioFileName,
      });
      // Immediately discard raw ephemeral audio after inference
      if (ok) {
        clearAudio();
      }
    }
  }

  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const canSubmit =
    !isAnalyzing &&
    !isRecording &&
    ((inputKind === 'text' && text.trim().length > 0) ||
      (inputKind === 'audio' && Boolean(audioBase64)));

  return (
    <form
      onSubmit={handleFormSubmit}
      className="min-h-[calc(100dvh-148px)] lg:min-h-[580px] flex flex-col justify-between gap-6"
    >
      {/* Top Zone: Segmented Voice Dial */}
      <div className="space-y-2.5">
        <div
          role="radiogroup"
          aria-label="Voice dial"
          className="grid grid-cols-2 p-1 rounded-xl bg-[#111318] border border-[#1F242D]"
        >
          <button
            type="button"
            role="radio"
            aria-checked={voiceMode === 'detective'}
            onClick={() => onVoiceModeChange('detective')}
            className={`min-h-[44px] px-4 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              voiceMode === 'detective'
                ? 'bg-[#191D26] text-[#E6E8EC] border border-[#2A313E]'
                : 'text-[#7D8590] hover:text-[#E6E8EC] border border-transparent'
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
                ? 'bg-[#191D26] text-[#E6E8EC] border border-[#2A313E]'
                : 'text-[#7D8590] hover:text-[#E6E8EC] border border-transparent'
            }`}
          >
            Clinical
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 px-0.5 text-[11px] font-mono text-[#7D8590]">
          <span>
            {voiceMode === 'detective'
              ? 'OBSERVANT · RESTRAINED'
              : 'PLAIN · LOWER-INTENSITY'}
          </span>
          <span className="tabular-nums">
            {priorLedgerCount > 0 ? `${priorLedgerCount} PRIOR LINKED` : 'STANDALONE'}
          </span>
        </div>
      </div>

      {/* Lower-Center Hero Capture Zone */}
      <div className="flex-1 flex flex-col justify-end gap-5 pt-2">
        {inputKind === 'audio' ? (
          <div className="flex flex-col items-center text-center gap-6">
            <div className="space-y-1.5 max-w-xs">
              <h1 className="text-2xl font-semibold tracking-tight text-[#E6E8EC] [text-wrap:balance]">
                {isRecording
                  ? 'Capturing voice entry...'
                  : audioBase64
                    ? 'Audio captured.'
                    : 'Speak before the story edits itself.'}
              </h1>
              <p className="text-xs text-[#7D8590] leading-relaxed">
                {isRecording
                  ? 'Hesitations, tempo shifts, and pauses are analyzed directly.'
                  : audioBase64
                    ? 'Raw audio is discarded immediately after inference.'
                    : 'Hold nothing back. Up to 3 minutes of ephemeral bedside audio.'}
              </p>
            </div>

            {/* Live Minimal Dark Waveform */}
            <div className="w-full max-w-[300px] rounded-xl bg-[#111318] border border-[#1F242D] px-4 py-3.5 space-y-2.5">
              <div className="h-10 flex items-center justify-center gap-1" aria-hidden="true">
                {meterLevels.map((level, idx) => (
                  <span
                    key={idx}
                    className={`w-1 rounded-full transition-transform duration-100 ${
                      isRecording
                        ? 'bg-[#D9383A]'
                        : audioBase64
                          ? 'bg-[#7D8590]'
                          : 'bg-[#1F242D]'
                    }`}
                    style={{
                      height: '36px',
                      transform: `scaleY(${
                        isRecording
                          ? level
                          : audioBase64
                            ? 0.2 + ((idx * 5) % 6) * 0.1
                            : 0.14
                      })`,
                    }}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-[#7D8590]">
                <span className="inline-flex items-center gap-1.5">
                  {isRecording && (
                    <span className="w-2 h-2 rounded-full bg-[#D9383A]" aria-hidden="true" />
                  )}
                  <span className={isRecording ? 'text-[#E6E8EC]' : ''}>
                    {formatDuration(recordingSeconds)}
                  </span>
                </span>
                <span>{formatDuration(MAX_RECORDING_SECONDS)} MAX</span>
              </div>
            </div>

            {/* Hero Thumb-Reachable Circular Crimson Record Button */}
            {!audioBase64 || isRecording ? (
              <div className="flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={isRecording ? stopRecording : startRecording}
                  aria-label={isRecording ? 'Stop recording' : 'Start voice recording'}
                  className={`w-24 h-24 rounded-full flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9383A] ${
                    isRecording
                      ? 'bg-[#111318] border-2 border-[#D9383A] text-[#D9383A]'
                      : 'bg-[#D9383A] hover:bg-[#E24446] text-[#E6E8EC] border border-[#E85B5D]/40'
                  }`}
                >
                  {isRecording ? (
                    <Square className="w-7 h-7 fill-current" aria-hidden="true" />
                  ) : (
                    <Mic className="w-8 h-8" aria-hidden="true" />
                  )}
                </button>
                <span className="font-mono text-[11px] tracking-wider text-[#7D8590]">
                  {isRecording ? 'TAP TO STOP' : 'TAP TO RECORD'}
                </span>
              </div>
            ) : (
              <div className="w-full rounded-xl border border-[#1F242D] bg-[#111318] p-4 space-y-3 text-left">
                <div className="flex items-center justify-between gap-2 text-xs text-[#7D8590]">
                  <span className="inline-flex items-center gap-1.5 truncate font-mono text-[#E6E8EC]">
                    <FileAudio className="w-3.5 h-3.5 text-[#D9383A] shrink-0" aria-hidden="true" />
                    <span className="truncate">{audioFileName || 'Bedside capture'}</span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={startRecording}
                      aria-label="Record again"
                      className="min-h-[44px] min-w-[44px] -my-2 inline-flex items-center justify-center text-[#7D8590] hover:text-[#E6E8EC] transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={clearAudio}
                      aria-label="Discard recording"
                      className="min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center text-[#7D8590] hover:text-[#D9383A] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {audioPreviewUrl && <audio controls src={audioPreviewUrl} className="w-full h-11" />}
              </div>
            )}

            {audioError && (
              <p role="alert" className="text-xs text-[#F2A0A2] leading-relaxed max-w-sm">
                {audioError}
              </p>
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
              <button
                type="submit"
                disabled={!canSubmit}
                className="w-full min-h-[48px] px-6 rounded-xl bg-[#D9383A] hover:bg-[#E24446] text-[#E6E8EC] text-sm font-semibold tracking-tight inline-flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap"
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
            )}

            {/* Subtle Secondary Toggle Underneath */}
            <div className="flex items-center justify-center gap-4 text-xs text-[#7D8590]">
              <button
                type="button"
                onClick={() => {
                  if (isRecording) stopRecording();
                  setInputKind('text');
                  onClearError();
                }}
                className="min-h-[44px] px-2 inline-flex items-center gap-1.5 hover:text-[#E6E8EC] transition-colors whitespace-nowrap"
              >
                <PenLine className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Or type a raw note</span>
              </button>

              <span className="text-[#1F242D]" aria-hidden="true">
                ·
              </span>

              <label className="min-h-[44px] px-2 inline-flex items-center gap-1.5 hover:text-[#E6E8EC] cursor-pointer transition-colors whitespace-nowrap">
                <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Upload audio</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.m4a,.mp3,.wav,.webm,.ogg"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
        ) : (
          /* Minimalist Raw Note Textarea */
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-[#1F242D] bg-[#111318] focus-within:border-[#D9383A] transition-colors">
              <label htmlFor="entry-textarea" className="sr-only">
                Write a raw note
              </label>
              <textarea
                id="entry-textarea"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (errorMessage) onClearError();
                }}
                rows={7}
                placeholder="Write what happened—or the version you'd rather tell..."
                className="w-full min-h-[190px] p-4 bg-transparent text-[15px] leading-relaxed text-[#E6E8EC] placeholder:text-[#5B6270] focus:outline-none resize-y"
              />
              <div className="flex items-center justify-between px-4 py-2 border-t border-[#1F242D] text-xs text-[#7D8590]">
                <span className="font-mono tabular-nums">
                  {wordCount} {wordCount === 1 ? 'word' : 'words'}
                </span>
                {text.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setText('')}
                    className="min-h-[44px] min-w-[44px] -my-2 -mr-2 px-3 inline-flex items-center justify-center gap-1.5 text-xs text-[#7D8590] hover:text-[#E6E8EC] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#7D8590]">
              <span className="font-mono text-[11px]">TEST INPUT:</span>
              {SAMPLE_ENTRIES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setText(sample.text);
                    onClearError();
                  }}
                  className="min-h-[44px] py-2 underline underline-offset-4 decoration-[#1F242D] hover:text-[#D9383A] hover:decoration-current transition-colors text-left"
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

            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full min-h-[48px] px-6 rounded-xl bg-[#D9383A] hover:bg-[#E24446] text-[#E6E8EC] text-sm font-semibold tracking-tight inline-flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Analyzing entry...</span>
                </>
              ) : (
                <span>Analyze entry</span>
              )}
            </button>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setInputKind('audio');
                  onClearError();
                }}
                className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-xs text-[#7D8590] hover:text-[#E6E8EC] transition-colors whitespace-nowrap"
              >
                <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Return to voice capture</span>
              </button>
            </div>
          </div>
        )}

        {/* Quiet Monospace Trust Footer */}
        <p className="text-center font-mono text-[11px] tracking-wider text-[#7D8590]/80 pt-1">
          EPHEMERAL AUDIO · NO TRACKERS
        </p>
      </div>
    </form>
  );
}
