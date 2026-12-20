/**
 * Background keep-alive manager for autonomous Seed runs.
 * Combines Screen Wake Lock (re-acquired on visibilitychange) with a silent
 * near-zero-volume WebAudio oscillator so Chromium keeps the tab active while
 * sitting behind other tabs. The tab still must stay OPEN (not closed).
 */

export interface KeepAliveStatus {
  wakeLockActive: boolean;
  audioActive: boolean;
  wakeLockDenied: boolean;
  wakeLockUnsupported: boolean;
  warning: string | null;
}

type WakeLockSentinelLike = {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void) => void;
};

type NavigatorWithWakeLock = Navigator & {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
};

export function yieldToEventLoop(delayMs = 0): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, delayMs);
  });
}

export class SeedKeepAliveManager {
  private active = false;
  private sentinel: WakeLockSentinelLike | null = null;
  private audioCtx: AudioContext | null = null;
  private oscillator: OscillatorNode | null = null;
  private gainNode: GainNode | null = null;
  private warnedDeniedOnce = false;
  private onStatus: (status: KeepAliveStatus) => void;

  private status: KeepAliveStatus = {
    wakeLockActive: false,
    audioActive: false,
    wakeLockDenied: false,
    wakeLockUnsupported: false,
    warning: null,
  };

  constructor(onStatus: (status: KeepAliveStatus) => void) {
    this.onStatus = onStatus;
  }

  private emit(): void {
    this.onStatus({ ...this.status });
  }

  private handleVisibilityChange = (): void => {
    if (!this.active) return;
    if (document.visibilityState === 'visible') {
      void this.acquireWakeLock();
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().then(() => {
          this.status.audioActive = this.audioCtx?.state === 'running';
          this.emit();
        });
      }
    }
  };

  private async acquireWakeLock(): Promise<void> {
    const nav = navigator as NavigatorWithWakeLock;
    if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') {
      this.status.wakeLockUnsupported = true;
      this.status.wakeLockActive = false;
      if (!this.warnedDeniedOnce) {
        this.warnedDeniedOnce = true;
        this.status.warning = 'Screen Wake Lock is not supported in this browser — using silent audio keep-alive only.';
      }
      this.emit();
      return;
    }

    try {
      const sentinel = await nav.wakeLock.request('screen');
      if (!this.active) {
        await sentinel.release().catch(() => undefined);
        return;
      }
      this.sentinel = sentinel;
      this.status.wakeLockActive = true;
      this.status.wakeLockDenied = false;
      sentinel.addEventListener?.('release', () => {
        if (this.sentinel === sentinel) {
          this.sentinel = null;
          this.status.wakeLockActive = false;
          this.emit();
        }
      });
      this.emit();
    } catch {
      this.status.wakeLockActive = false;
      this.status.wakeLockDenied = true;
      if (!this.warnedDeniedOnce) {
        this.warnedDeniedOnce = true;
        this.status.warning =
          'Screen Wake Lock was denied by the browser — silent audio keep-alive remains active, keep the tab open.';
      }
      this.emit();
    }
  }

  private startSilentAudio(): void {
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) {
        this.status.audioActive = false;
        this.emit();
        return;
      }
      const ctx = new AudioCtor();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 30;
      // Near-zero volume keep-alive so Chromium treats the tab as active media.
      gain.gain.value = 0.0001;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      this.audioCtx = ctx;
      this.oscillator = osc;
      this.gainNode = gain;
      this.status.audioActive = ctx.state === 'running';
      if (ctx.state === 'suspended') {
        void ctx.resume().then(() => {
          this.status.audioActive = ctx.state === 'running';
          this.emit();
        }).catch(() => undefined);
      }
      this.emit();
    } catch {
      this.status.audioActive = false;
      this.emit();
    }
  }

  async start(): Promise<void> {
    if (this.active) return;
    this.active = true;
    this.warnedDeniedOnce = false;
    this.status = {
      wakeLockActive: false,
      audioActive: false,
      wakeLockDenied: false,
      wakeLockUnsupported: false,
      warning: null,
    };
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.startSilentAudio();
    await this.acquireWakeLock();
  }

  async stop(): Promise<void> {
    this.active = false;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    if (this.sentinel) {
      const s = this.sentinel;
      this.sentinel = null;
      await s.release().catch(() => undefined);
    }
    if (this.oscillator) {
      try {
        this.oscillator.stop();
        this.oscillator.disconnect();
      } catch {
        // ignore
      }
      this.oscillator = null;
    }
    if (this.gainNode) {
      try {
        this.gainNode.disconnect();
      } catch {
        // ignore
      }
      this.gainNode = null;
    }
    if (this.audioCtx) {
      const c = this.audioCtx;
      this.audioCtx = null;
      await c.close().catch(() => undefined);
    }
    this.status = {
      wakeLockActive: false,
      audioActive: false,
      wakeLockDenied: false,
      wakeLockUnsupported: false,
      warning: null,
    };
    this.emit();
  }
}
