import { describe, expect, it, vi } from 'vitest';
import type { ChapterMusic, MusicFrame, SongMemory, Sounding } from '../contracts';
import { safeMusic } from './safeMusic';

const band = (): { [K in keyof ChapterMusic]: ReturnType<typeof vi.fn> } => ({
  frame: vi.fn(),
  begin: vi.fn(),
  note: vi.fn(),
  phrase: vi.fn(),
  cue: vi.fn(),
  finale: vi.fn(),
  quiet: vi.fn(),
  dispose: vi.fn()
});
const frame = { time: 0, beats: 0, tempo: 112, light: 0 } as MusicFrame;
const sound = { beat: 1, beats: 1, midi: 60 } as Sounding;
const boom = () => {
  throw new Error('refused');
};

describe('a band that cannot stop the world', () => {
  it('passes everything on to a band that works', () => {
    const inner = band();
    const music = safeMusic(inner as unknown as ChapterMusic);
    const memory = {} as SongMemory;
    music.begin(8, memory);
    music.frame(frame);
    music.note(sound, 2);
    music.phrase(1, 16);
    music.cue('found');
    music.cue('jump', 3);
    music.finale(40, []);
    music.quiet();
    music.dispose();
    expect(inner.begin).toHaveBeenCalledWith(8, memory);
    expect(inner.frame).toHaveBeenCalledWith(frame);
    expect(inner.note).toHaveBeenCalledWith(sound, 2);
    expect(inner.phrase).toHaveBeenCalledWith(1, 16);
    expect(inner.cue).toHaveBeenCalledWith('found');
    expect(inner.cue).toHaveBeenCalledWith('jump', 3);
    expect(inner.finale).toHaveBeenCalledWith(40, []);
    expect(inner.quiet).toHaveBeenCalledTimes(1);
    expect(inner.dispose).toHaveBeenCalledTimes(1);
  });

  it('goes silent when a call fails, and never throws', () => {
    const inner = band();
    inner.note.mockImplementation(boom);
    const report = vi.fn();
    const music = safeMusic(inner as unknown as ChapterMusic, report);
    expect(() => music.note(sound, 0)).not.toThrow();
    expect(report).toHaveBeenCalledTimes(1);
    // It was asked for silence once, and is left alone after that.
    expect(inner.quiet).toHaveBeenCalledTimes(1);
    music.frame(frame);
    music.note(sound, 1);
    music.cue('stumble');
    expect(inner.frame).not.toHaveBeenCalled();
    expect(inner.note).toHaveBeenCalledTimes(1);
    expect(inner.cue).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('lets a pause go on when silence itself fails', () => {
    const inner = band();
    inner.quiet.mockImplementation(boom);
    const music = safeMusic(inner as unknown as ChapterMusic);
    expect(() => music.quiet()).not.toThrow();
    expect(() => music.quiet()).not.toThrow();
    expect(() => music.frame(frame)).not.toThrow();
    expect(inner.frame).not.toHaveBeenCalled();
  });

  it('still takes a failed band apart when the world is left', () => {
    const inner = band();
    inner.frame.mockImplementation(boom);
    const music = safeMusic(inner as unknown as ChapterMusic);
    music.frame(frame);
    music.dispose();
    expect(inner.dispose).toHaveBeenCalledTimes(1);
    inner.dispose.mockImplementation(boom);
    expect(() => music.dispose()).not.toThrow();
  });
});
