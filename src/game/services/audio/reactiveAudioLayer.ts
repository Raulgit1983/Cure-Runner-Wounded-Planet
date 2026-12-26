import { musicalPulse } from './musicalPulse';
import { audioCueBus, type AudioCueEvent } from '@/game/services/audio/audioCueBus';
import { cueVoices, type CueVoice } from '@/game/services/audio/cueVoices';
import { registerSharedAudioOutput } from '@/game/services/audio/sharedAudioOutput';

type AudioContextCtor = typeof AudioContext;

const getAudioContextCtor = (): AudioContextCtor | null => {
  const scopedWindow = window as Window & typeof globalThis & { webkitAudioContext?: AudioContextCtor };

  return scopedWindow.AudioContext ?? scopedWindow.webkitAudioContext ?? null;
};

/** Cues carry authored volumes up to 0.07; this puts them at a phone's level. */
const MASTER_LEVEL = 0.32;
/** A cue rendered later than this would answer something the player did long ago. */
const STALE_CUE_MS = 200;
const UNLOCK_GESTURES = ['pointerup', 'click', 'keydown'] as const;

/**
 * Master gain into a limiter. Note for whoever tunes this: browsers add make-up
 * gain to a DynamicsCompressor on their own, about +10 dB with these numbers, so
 * the limiter also lifts quiet cues. The balance between cues does not change.
 */
export const createCueOutput = (context: BaseAudioContext): GainNode => {
  const master = context.createGain();
  const limiter = context.createDynamicsCompressor();

  master.gain.value = MASTER_LEVEL;
  limiter.threshold.value = -18;
  limiter.knee.value = 6;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.16;
  master.connect(limiter);
  limiter.connect(context.destination);

  return master;
};

export const playVoice = (context: BaseAudioContext, master: AudioNode, voice: CueVoice) => {
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  const filter = voice.filterFrequency ? context.createBiquadFilter() : null;
  const startTime = context.currentTime + (voice.delay ?? 0);
  const attack = voice.attack ?? 0.012;
  const releaseTime = startTime + voice.duration;
  const stopTime = releaseTime + 0.05;

  oscillator.type = voice.type;
  oscillator.frequency.setValueAtTime(voice.from, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(40, voice.to), releaseTime);

  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(voice.volume, startTime + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, releaseTime);

  if (filter) {
    filter.type = 'lowpass';
    filter.frequency.value = voice.filterFrequency ?? 520;
    oscillator.connect(filter);
    filter.connect(envelope);
  } else {
    oscillator.connect(envelope);
  }

  envelope.connect(master);

  if (voice.pulse !== false) {
    musicalPulse.schedule(
      context,
      startTime + ((context as AudioContext).baseLatency || 0),
      voice.duration,
      Math.min(1, Math.max(0.45, voice.volume / 0.04))
    );
  }

  oscillator.start(startTime);
  oscillator.stop(stopTime);
  oscillator.onended = () => {
    oscillator.disconnect();
    envelope.disconnect();
    filter?.disconnect();
  };
};

class ReactiveAudioLayer {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private externalBus: GainNode | null = null;

  constructor() {
    // Lets Phaser-free modules (the 3D scene's music) reuse this context.
    registerSharedAudioOutput(() => {
      const audio = this.ensureContext();

      if (!audio || !this.externalBus) {
        return null;
      }

      return { context: audio.context, destination: this.externalBus };
    });

    if (typeof document !== 'undefined') {
      // Capture phase: panels and dialogs stop these events from bubbling.
      for (const type of UNLOCK_GESTURES) {
        document.addEventListener(type, this.handleGesture, { capture: true, passive: true });
      }
      document.addEventListener('visibilitychange', this.handleVisibility);
    }
  }

  /**
   * Any tap or key may be the one the browser accepts as "the player wants
   * sound": iOS ignores pointerdown for this, which is what every button here
   * uses. It also revives a context the phone interrupted (a call, a lock).
   */
  private readonly handleGesture = () => {
    if (this.context?.state !== 'running') {
      audioCueBus.unlockFromGesture();
    }
  };

  /** No sound, and no audio work, behind another tab or a locked screen. */
  private readonly handleVisibility = () => {
    if (!this.context || this.context.state === 'closed') {
      return;
    }

    if (document.hidden) {
      void this.context.suspend().catch(() => undefined);
    } else {
      // Unconditional: a quick return can find a suspend still in flight.
      void this.context.resume().catch(() => undefined);
    }
  };

  private readonly offCue = audioCueBus.subscribe((event) => {
    this.handleCue(event);
  });
  private readonly offUnlock = audioCueBus.subscribeUnlock(() => {
    void this.resume();
  });

  destroy() {
    this.offCue();
    this.offUnlock();
    registerSharedAudioOutput(null);

    if (typeof document !== 'undefined') {
      for (const type of UNLOCK_GESTURES) {
        document.removeEventListener(type, this.handleGesture, { capture: true });
      }
      document.removeEventListener('visibilitychange', this.handleVisibility);
    }

    if (this.context && this.context.state !== 'closed') {
      void this.context.close().catch(() => undefined);
    }
  }

  private ensureContext() {
    if (this.context && this.master) {
      return {
        context: this.context,
        master: this.master
      };
    }

    const ContextCtor = getAudioContextCtor();

    if (!ContextCtor) {
      return null;
    }

    let context: AudioContext;
    try {
      context = new ContextCtor();
    } catch {
      // No sound to be had here: both games are played without it.
      return null;
    }
    const master = createCueOutput(context);
    const externalBus = context.createGain();

    externalBus.gain.value = 1;
    externalBus.connect(context.destination);

    this.context = context;
    this.master = master;
    this.externalBus = externalBus;

    return {
      context,
      master
    };
  }

  private async resume() {
    const audio = this.ensureContext();

    if (!audio) {
      return;
    }

    // Not just 'suspended': iOS reports 'interrupted' after a call.
    if (audio.context.state !== 'running' && audio.context.state !== 'closed') {
      await audio.context.resume().catch(() => undefined);
    }
  }

  private handleCue(event: AudioCueEvent) {
    if (!event.unlocked) {
      return;
    }

    const audio = this.ensureContext();

    if (!audio) {
      return;
    }

    if (audio.context.state !== 'running') {
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }

      void audio.context
        .resume()
        .then(() => {
          // Cues queued while the context slept would all sound at once now.
          if (performance.now() - event.timestamp <= STALE_CUE_MS) {
            this.renderCue(audio.context, audio.master, event);
          }
        })
        .catch(() => undefined);
      return;
    }

    this.renderCue(audio.context, audio.master, event);
  }

  private renderCue(context: AudioContext, master: GainNode, event: AudioCueEvent) {
    for (const voice of cueVoices(event)) {
      playVoice(context, master, voice);
    }
  }
}

export const createReactiveAudioLayer = () => new ReactiveAudioLayer();
