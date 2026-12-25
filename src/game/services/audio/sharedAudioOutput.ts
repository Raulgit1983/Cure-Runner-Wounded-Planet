/**
 * One AudioContext for the whole app.
 *
 * The reactive audio layer owns the context. Other Phaser-free modules (the 3D
 * scene's music) borrow it through this registry instead of opening a second
 * context, which mobile browsers limit and which would not share the gesture
 * unlock.
 */
export interface SharedAudioOutput {
  context: AudioContext;
  /**
   * Unity-gain bus that goes straight to the speakers, independent of the
   * cue layer's own master level. Keep what you connect here quiet: no limiter
   * sits behind it.
   */
  destination: AudioNode;
}

type SharedAudioProvider = () => SharedAudioOutput | null;

let provider: SharedAudioProvider | null = null;

export const registerSharedAudioOutput = (next: SharedAudioProvider | null) => {
  provider = next;
};

/**
 * Call only from a gesture path, after `audioCueBus.unlockFromGesture()`: the
 * first call may create the context. Returns null when audio is unavailable,
 * so callers must stay silent rather than fail.
 */
export const getSharedAudioOutput = (): SharedAudioOutput | null => provider?.() ?? null;
