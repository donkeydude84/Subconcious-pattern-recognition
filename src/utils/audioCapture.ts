export const PREFERRED_AUDIO_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
] as const;

export interface MicErrorInfo {
  title: string;
  detail: string;
  canOpenNewTab?: boolean;
}

export interface MicErrorContext {
  isSecureContext?: boolean;
  hasMediaDevices?: boolean;
  hasMediaRecorder?: boolean;
  isEmbedded?: boolean;
}

export interface RecorderInstanceLike {
  mimeType: string;
  state: string;
  start: (timeslice?: number) => void;
  stop: () => void;
  pause?: () => void;
  resume?: () => void;
  ondataavailable: ((this: any, event: any) => any) | null;
  onstop: ((this: any, event: any) => any) | null;
  onerror: ((this: any, event: any) => any) | null;
}

export interface RecorderConstructorLike<T extends RecorderInstanceLike = RecorderInstanceLike> {
  new (stream: MediaStream, options?: { mimeType?: string }): T;
  isTypeSupported?: (mimeType: string) => boolean;
}

function resolveRecorderCtor<T extends RecorderInstanceLike>(
  recorderCtor?: RecorderConstructorLike<T>
): RecorderConstructorLike<T> | undefined {
  if (recorderCtor !== undefined) {
    return recorderCtor;
  }
  if (typeof globalThis !== 'undefined' && 'MediaRecorder' in globalThis) {
    return (globalThis as { MediaRecorder?: unknown })
      .MediaRecorder as RecorderConstructorLike<T> | undefined;
  }
  return undefined;
}

export function selectSupportedAudioMimeType<T extends RecorderInstanceLike>(
  recorderCtor?: RecorderConstructorLike<T>
): string {
  const ctor = resolveRecorderCtor(recorderCtor);
  if (typeof ctor !== 'function' || typeof ctor.isTypeSupported !== 'function') {
    return '';
  }

  for (const candidate of PREFERRED_AUDIO_MIME_TYPES) {
    try {
      if (ctor.isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore browser-specific errors from isTypeSupported
    }
  }
  return '';
}

export function createAudioRecorder<T extends RecorderInstanceLike = RecorderInstanceLike>(
  stream: MediaStream,
  recorderCtor?: RecorderConstructorLike<T>
): { recorder: T; mimeType: string; usedExplicitMime: boolean } {
  const ctor = resolveRecorderCtor(recorderCtor);
  if (typeof ctor !== 'function') {
    const err = new Error('MediaRecorder is unavailable in this browser.');
    err.name = 'MediaRecorderUnsupportedError';
    throw err;
  }

  const supported = selectSupportedAudioMimeType(ctor);
  let recorder: T;
  let usedExplicitMime = false;

  if (supported) {
    try {
      recorder = new ctor(stream, { mimeType: supported });
      usedExplicitMime = true;
    } catch {
      recorder = new ctor(stream);
    }
  } else {
    recorder = new ctor(stream);
  }

  return {
    recorder,
    mimeType: recorder.mimeType || (usedExplicitMime ? supported : '') || 'audio/webm',
    usedExplicitMime,
  };
}

export function isEmbeddedFrame(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function describeMicrophoneError(
  err: unknown,
  context?: MicErrorContext
): MicErrorInfo {
  const errObj =
    err && typeof err === 'object' ? (err as { name?: unknown; message?: unknown }) : null;
  const name = typeof errObj?.name === 'string' ? errObj.name : '';
  const message = typeof errObj?.message === 'string' ? errObj.message.trim() : '';

  if (context?.isSecureContext === false) {
    return {
      title: 'HTTPS or localhost required',
      detail:
        'Browsers disable microphone capture on insecure HTTP URLs. Open Subtext over HTTPS or localhost, or upload an audio clip / type a raw note.',
    };
  }

  if (context?.hasMediaRecorder === false || name === 'MediaRecorderUnsupportedError') {
    return {
      title: 'Recording unsupported in this browser',
      detail:
        'This browser does not expose MediaRecorder for audio capture. Upload an audio clip or type a raw note instead.',
    };
  }

  if (context?.hasMediaDevices === false) {
    if (context.isEmbedded) {
      return {
        title: 'Microphone unavailable in preview frame',
        detail:
          'Embedded previews block microphone capture. Open Subtext in its own browser tab, or upload an audio clip / type a raw note.',
        canOpenNewTab: true,
      };
    }
    return {
      title: 'Microphone API unavailable',
      detail:
        'This browser context does not expose microphone capture. Upload an audio clip or type a raw note instead.',
    };
  }

  if (
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    name === 'SecurityError'
  ) {
    if (context?.isEmbedded) {
      return {
        title: 'Microphone blocked in embedded preview',
        detail:
          'Embedded preview panes restrict microphone permissions. Open Subtext directly in a browser tab and allow microphone access, or upload an audio clip / type a raw note.',
        canOpenNewTab: true,
      };
    }
    return {
      title: 'Microphone permission denied',
      detail:
        'Allow microphone access in your browser site settings (and OS privacy settings) and tap Record again, or upload an audio clip.',
    };
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      title: 'No microphone detected',
      detail:
        'No audio input device was found. Connect or select a microphone, or upload an audio clip / type a raw note.',
    };
  }

  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      title: 'Microphone busy or blocked by OS',
      detail:
        'Another app is using the microphone or your OS blocked browser mic access. Check system privacy settings and try again.',
    };
  }

  if (name === 'NotSupportedError') {
    return {
      title: 'Audio codec unsupported',
      detail:
        'This browser could not start an audio recording stream. Upload an audio clip or type a raw note instead.',
    };
  }

  const suffix = [name, message].filter(Boolean).join(': ');
  return {
    title: 'Could not start recording',
    detail: suffix
      ? `${suffix}. Check browser microphone settings, or upload an audio clip / type a raw note.`
      : 'Check browser microphone settings, or upload an audio clip / type a raw note.',
  };
}

export function inferAudioMimeType(fileType?: string, fileName?: string): string {
  const cleanType =
    typeof fileType === 'string' ? (fileType.split(';')[0] ?? '').trim().toLowerCase() : '';
  if (cleanType && cleanType !== 'application/octet-stream') {
    if (cleanType === 'video/webm') return 'audio/webm';
    if (cleanType === 'video/mp4') return 'audio/mp4';
    return cleanType;
  }

  const name = typeof fileName === 'string' ? fileName.trim().toLowerCase() : '';
  const extMatch = name.match(/\.([a-z0-9]+)$/);
  const ext = extMatch?.[1] ?? '';
  const extMap: Record<string, string> = {
    m4a: 'audio/mp4',
    mp4: 'audio/mp4',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    opus: 'audio/ogg',
    webm: 'audio/webm',
    aac: 'audio/aac',
    flac: 'audio/flac',
    mp3: 'audio/mp3',
  };
  return extMap[ext] || 'audio/mp4';
}
