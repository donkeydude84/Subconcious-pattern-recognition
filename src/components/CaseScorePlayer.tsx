import { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import type { CheckoutIntent, PrimaryArchetype, UserTier } from '../types/analysis.ts';
import {
  formatArchetypeTitle,
  getArchetypeAsset,
  getArchetypeDroneProfile,
} from '../lib/archetypeAssets.ts';
import {
  DEFAULT_BASE_VOLUME,
  DUCK_RAMP_MS,
  computeEffectiveGain,
} from '../utils/caseScoreAudio.ts';
import ArchetypeBadge from './ArchetypeBadge.tsx';

interface CaseScorePlayerProps {
  primaryArchetype: PrimaryArchetype | string | null | undefined;
  emotionalCharge?: number;
  isDucked?: boolean;
  userTier: UserTier;
  onUpgradeClick: (triggerSource: string, intent?: CheckoutIntent) => void;
}

type EngineMode = 'idle' | 'static-mp3' | 'ambient-synth';

interface DroneNodes {
  ctx: AudioContext;
  masterGain: GainNode;
  oscillators: OscillatorNode[];
}

export default function CaseScorePlayer({
  primaryArchetype,
  isDucked = false,
  userTier,
  onUpgradeClick,
}: CaseScorePlayerProps) {
  const asset = getArchetypeAsset(primaryArchetype);
  const title = formatArchetypeTitle(asset.archetype);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(DEFAULT_BASE_VOLUME);
  const [engineMode, setEngineMode] = useState<EngineMode>('idle');

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const droneRef = useRef<DroneNodes | null>(null);
  const volumeFadeTimerRef = useRef<number | null>(null);

  const stopDrone = useCallback(() => {
    const nodes = droneRef.current;
    droneRef.current = null;
    if (!nodes) return;
    try {
      const now = nodes.ctx.currentTime;
      nodes.masterGain.gain.cancelScheduledValues(now);
      nodes.masterGain.gain.setTargetAtTime(0.0001, now, 0.04);
      for (const osc of nodes.oscillators) {
        try {
          osc.stop(now + 0.12);
        } catch {
          // Ignore already stopped oscillators
        }
      }
      window.setTimeout(() => {
        void nodes.ctx.close().catch(() => {});
      }, 180);
    } catch {
      // Ignore audio teardown errors
    }
  }, []);

  const stopHtmlAudio = useCallback(() => {
    if (volumeFadeTimerRef.current !== null) {
      window.clearInterval(volumeFadeTimerRef.current);
      volumeFadeTimerRef.current = null;
    }
    const el = audioElRef.current;
    audioElRef.current = null;
    if (el) {
      el.pause();
      el.src = '';
    }
  }, []);

  const stopAll = useCallback(() => {
    stopHtmlAudio();
    stopDrone();
    setIsPlaying(false);
    setEngineMode('idle');
  }, [stopDrone, stopHtmlAudio]);

  // Smooth volume ramping for both static MP3 audio and Web Audio fallback
  useEffect(() => {
    const target = computeEffectiveGain(volume, isDucked, isMuted);

    if (droneRef.current) {
      const { ctx, masterGain } = droneRef.current;
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      // Scale Web Audio drone quietly so it stays restrained like a darkroom bed
      masterGain.gain.setTargetAtTime(Math.max(0.0001, target * 0.12), now, DUCK_RAMP_MS / 1000 / 3);
    }

    if (audioElRef.current) {
      const el = audioElRef.current;
      const start = el.volume;
      const steps = 8;
      const stepMs = Math.max(16, Math.round(DUCK_RAMP_MS / steps));
      let count = 0;
      if (volumeFadeTimerRef.current !== null) {
        window.clearInterval(volumeFadeTimerRef.current);
      }
      volumeFadeTimerRef.current = window.setInterval(() => {
        count += 1;
        const ratio = Math.min(1, count / steps);
        el.volume = Math.min(1, Math.max(0, start + (target - start) * ratio));
        if (count >= steps && volumeFadeTimerRef.current !== null) {
          window.clearInterval(volumeFadeTimerRef.current);
          volumeFadeTimerRef.current = null;
        }
      }, stepMs);
    }
  }, [volume, isDucked, isMuted, isPlaying, engineMode]);

  // Teardown when archetype changes or component unmounts
  useEffect(() => {
    return () => {
      stopAll();
    };
  }, [asset.slug, stopAll]);

  const startWebAudioFallback = useCallback(() => {
    stopHtmlAudio();
    stopDrone();
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      setIsPlaying(false);
      setEngineMode('idle');
      return;
    }

    try {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const profile = getArchetypeDroneProfile(asset.archetype);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = profile.filterCutoffHz;

      const masterGain = ctx.createGain();
      const target = computeEffectiveGain(volume, isDucked, isMuted);
      masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      masterGain.gain.setTargetAtTime(Math.max(0.0001, target * 0.12), ctx.currentTime, 0.25);

      filter.connect(masterGain);
      masterGain.connect(ctx.destination);

      const freqs = [profile.baseHz, profile.fifthHz, profile.colorHz];
      const oscillators = freqs.map((freq, idx) => {
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.value = freq;
        oscGain.gain.value = idx === 0 ? 0.55 : idx === 1 ? 0.28 : 0.17;
        osc.connect(oscGain);
        oscGain.connect(filter);
        osc.start();
        return osc;
      });

      droneRef.current = { ctx, masterGain, oscillators };
      setEngineMode('ambient-synth');
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
      setEngineMode('idle');
    }
  }, [asset.archetype, isDucked, isMuted, stopDrone, stopHtmlAudio, volume]);

  const handleTogglePlay = async () => {
    if (isPlaying) {
      stopAll();
      return;
    }

    // Never call dynamic score endpoints — use static archetype audio fallback only
    if (typeof Audio === 'undefined') {
      startWebAudioFallback();
      return;
    }

    const el = new Audio(asset.ambientAudioSrc);
    el.loop = true;
    el.preload = 'none';
    el.volume = computeEffectiveGain(volume, isDucked, isMuted);
    audioElRef.current = el;

    let fellBack = false;
    const fallbackOnce = () => {
      if (fellBack || audioElRef.current !== el) return;
      fellBack = true;
      startWebAudioFallback();
    };

    el.addEventListener('error', fallbackOnce, { once: true });

    try {
      await el.play();
      if (!fellBack && audioElRef.current === el) {
        setEngineMode('static-mp3');
        setIsPlaying(true);
      }
    } catch {
      fallbackOnce();
    }
  };

  return (
    <section
      aria-label="Static archetype audio"
      className="rounded-xl dossier-card p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <ArchetypeBadge archetype={asset.archetype} size="sm" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[10px] tracking-wider text-[#8C93A0]">
                CASE SCORE
              </span>
              <span className="rounded border border-[#2B3242] bg-[#07080B] px-1.5 py-0.5 font-mono text-[9px] text-[#8C93A0]">
                {engineMode === 'ambient-synth'
                  ? 'AMBIENT FALLBACK'
                  : isDucked && isPlaying
                    ? 'DUCKED'
                    : 'STATIC AUDIO'}
              </span>
            </div>
            <p className="text-xs font-medium text-[#ECEAE4] truncate mt-0.5">
              {title} · {asset.slug}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsMuted((prev) => !prev)}
            aria-label={isMuted ? 'Unmute ambient audio' : 'Mute ambient audio'}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-[#1E232E] bg-[#07080B] text-[#8C93A0] hover:text-[#ECEAE4] hover:border-[#2B3242] transition-colors"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleTogglePlay()}
            aria-label={isPlaying ? 'Pause archetype audio' : 'Play archetype audio'}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-[#D9383A] hover:bg-[#E24446] text-[#ECEAE4] transition-colors"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 ml-0.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3 pt-1">
        <label htmlFor={`score-vol-${asset.slug}`} className="font-mono text-[10px] text-[#8C93A0] shrink-0">
          VOL
        </label>
        <input
          id={`score-vol-${asset.slug}`}
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={isMuted ? 0 : volume}
          onChange={(e) => {
            const next = Number(e.target.value);
            setVolume(next);
            if (next > 0 && isMuted) setIsMuted(false);
          }}
          className="flex-1 accent-[#D9383A] cursor-pointer h-6"
        />
        {userTier === 'free' && (
          <button
            type="button"
            onClick={() => onUpgradeClick('case_score_player', 'pro_annual')}
            className="min-h-[44px] px-3 rounded-lg border border-[#D9383A]/40 bg-[#D9383A]/10 hover:bg-[#D9383A]/18 font-mono text-[10px] font-semibold text-[#ECEAE4] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Lock className="w-3 h-3 text-[#D9383A]" aria-hidden="true" />
            <span>Pro Audio Pack</span>
          </button>
        )}
      </div>
    </section>
  );
}
