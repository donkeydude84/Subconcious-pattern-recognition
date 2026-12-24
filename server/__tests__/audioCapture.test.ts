import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createAudioRecorder,
  describeMicrophoneError,
  inferAudioMimeType,
  selectSupportedAudioMimeType,
  type RecorderInstanceLike,
} from '../../src/utils/audioCapture.ts';

function makeFakeStream(): MediaStream {
  return {} as MediaStream;
}

describe('selectSupportedAudioMimeType', () => {
  it('picks the first supported preferred MIME type (Chrome opus)', () => {
    class ChromeRecorder {
      mimeType = 'audio/webm;codecs=opus';
      state = 'inactive';
      ondataavailable = null;
      onstop = null;
      onerror = null;
      start() {}
      stop() {}
      static isTypeSupported(t: string) {
        return t === 'audio/webm;codecs=opus' || t === 'audio/webm';
      }
    }
    assert.equal(selectSupportedAudioMimeType(ChromeRecorder), 'audio/webm;codecs=opus');
  });

  it('picks audio/mp4 on Safari-like browsers', () => {
    class SafariRecorder {
      mimeType = 'audio/mp4';
      state = 'inactive';
      ondataavailable = null;
      onstop = null;
      onerror = null;
      start() {}
      stop() {}
      static isTypeSupported(t: string) {
        return t === 'audio/mp4';
      }
    }
    assert.equal(selectSupportedAudioMimeType(SafariRecorder), 'audio/mp4');
  });

  it('returns empty string when MediaRecorder is missing or isTypeSupported throws', () => {
    assert.equal(selectSupportedAudioMimeType(null as unknown as undefined), '');

    class ThrowingRecorder {
      mimeType = '';
      state = 'inactive';
      ondataavailable = null;
      onstop = null;
      onerror = null;
      start() {}
      stop() {}
      static isTypeSupported(): boolean {
        throw new Error('broken probe');
      }
    }
    assert.equal(selectSupportedAudioMimeType(ThrowingRecorder), '');
  });
});

describe('createAudioRecorder', () => {
  it('constructs with supported mimeType when accepted', () => {
    const calls: Array<{ mimeType?: string } | undefined> = [];
    class OkRecorder implements RecorderInstanceLike {
      mimeType: string;
      state = 'inactive';
      ondataavailable = null;
      onstop = null;
      onerror = null;
      constructor(_stream: MediaStream, options?: { mimeType?: string }) {
        calls.push(options);
        this.mimeType = options?.mimeType ?? 'audio/webm';
      }
      start() {}
      stop() {}
      static isTypeSupported(t: string) {
        return t === 'audio/webm;codecs=opus';
      }
    }

    const result = createAudioRecorder(makeFakeStream(), OkRecorder);
    assert.equal(result.mimeType, 'audio/webm;codecs=opus');
    assert.equal(result.usedExplicitMime, true);
    assert.deepEqual(calls, [{ mimeType: 'audio/webm;codecs=opus' }]);
  });

  it('falls back to optionless constructor when explicit mimeType throws NotSupportedError', () => {
    const calls: Array<{ mimeType?: string } | undefined> = [];
    class FallbackRecorder implements RecorderInstanceLike {
      mimeType = 'audio/mp4';
      state = 'inactive';
      ondataavailable = null;
      onstop = null;
      onerror = null;
      constructor(_stream: MediaStream, options?: { mimeType?: string }) {
        calls.push(options);
        if (options?.mimeType) {
          const err = new Error('unsupported codec');
          err.name = 'NotSupportedError';
          throw err;
        }
      }
      start() {}
      stop() {}
      static isTypeSupported(t: string) {
        return t === 'audio/webm;codecs=opus';
      }
    }

    const result = createAudioRecorder(makeFakeStream(), FallbackRecorder);
    assert.equal(result.mimeType, 'audio/mp4');
    assert.equal(result.usedExplicitMime, false);
    assert.deepEqual(calls, [{ mimeType: 'audio/webm;codecs=opus' }, undefined]);
  });

  it('throws MediaRecorderUnsupportedError when MediaRecorder is undefined', () => {
    const original = (globalThis as { MediaRecorder?: unknown }).MediaRecorder;
    delete (globalThis as { MediaRecorder?: unknown }).MediaRecorder;
    try {
      assert.throws(
        () => createAudioRecorder(makeFakeStream()),
        (err: unknown) => err instanceof Error && err.name === 'MediaRecorderUnsupportedError'
      );
    } finally {
      if (original !== undefined) {
        (globalThis as { MediaRecorder?: unknown }).MediaRecorder = original;
      }
    }
  });
});

describe('describeMicrophoneError', () => {
  it('diagnoses insecure context', () => {
    const info = describeMicrophoneError(null, { isSecureContext: false });
    assert.equal(info.title, 'HTTPS or localhost required');
    assert.equal(Boolean(info.canOpenNewTab), false);
  });

  it('diagnoses missing MediaRecorder', () => {
    const err = new Error('missing');
    err.name = 'MediaRecorderUnsupportedError';
    const info = describeMicrophoneError(err, { isSecureContext: true, hasMediaRecorder: false });
    assert.equal(info.title, 'Recording unsupported in this browser');
  });

  it('distinguishes embedded iframe vs standalone NotAllowedError', () => {
    const err = new Error('Permission denied');
    err.name = 'NotAllowedError';

    const embedded = describeMicrophoneError(err, {
      isSecureContext: true,
      hasMediaDevices: true,
      hasMediaRecorder: true,
      isEmbedded: true,
    });
    assert.equal(embedded.title, 'Microphone blocked in embedded preview');
    assert.equal(embedded.canOpenNewTab, true);

    const standalone = describeMicrophoneError(err, {
      isSecureContext: true,
      hasMediaDevices: true,
      hasMediaRecorder: true,
      isEmbedded: false,
    });
    assert.equal(standalone.title, 'Microphone permission denied');
    assert.equal(Boolean(standalone.canOpenNewTab), false);
  });

  it('diagnoses NotFoundError, NotReadableError, and NotSupportedError distinctly', () => {
    const notFound = new Error('none');
    notFound.name = 'NotFoundError';
    assert.equal(describeMicrophoneError(notFound).title, 'No microphone detected');

    const busy = new Error('in use');
    busy.name = 'NotReadableError';
    assert.equal(describeMicrophoneError(busy).title, 'Microphone busy or blocked by OS');

    const unsupported = new Error('bad codec');
    unsupported.name = 'NotSupportedError';
    assert.equal(describeMicrophoneError(unsupported).title, 'Audio codec unsupported');
  });
});

describe('inferAudioMimeType', () => {
  it('infers audio MIME types from extensions when type is empty or octet-stream', () => {
    assert.equal(inferAudioMimeType('', 'Voice_001.m4a'), 'audio/mp4');
    assert.equal(inferAudioMimeType('application/octet-stream', 'note.opus'), 'audio/ogg');
    assert.equal(inferAudioMimeType('', 'clip.wav'), 'audio/wav');
    assert.equal(inferAudioMimeType('', 'recording.webm'), 'audio/webm');
    assert.equal(inferAudioMimeType('', 'unknown.bin'), 'audio/mp4');
  });

  it('normalizes Android video/* tags and preserves explicit audio MIME types', () => {
    assert.equal(inferAudioMimeType('video/webm;codecs=opus', 'note.webm'), 'audio/webm');
    assert.equal(inferAudioMimeType('video/mp4', 'note.mp4'), 'audio/mp4');
    assert.equal(inferAudioMimeType('audio/mp4', 'note.m4a'), 'audio/mp4');
    assert.equal(inferAudioMimeType('audio/ogg;codecs=opus', 'note.ogg'), 'audio/ogg');
  });
});
