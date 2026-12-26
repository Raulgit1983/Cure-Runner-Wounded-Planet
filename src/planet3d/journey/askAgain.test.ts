import { afterEach, describe, expect, it, vi } from 'vitest';
import { askAgain } from './askAgain';

const gone = new Error('Failed to fetch dynamically imported module: world.js');

const browser = (page: () => Promise<{ ok: boolean }>) => {
  const reload = vi.fn();
  const stored = new Map<string, string>();
  vi.stubGlobal('window', {
    location: { href: 'https://example.test/', reload },
    navigator: { onLine: true },
    sessionStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key)
    }
  });
  vi.stubGlobal('fetch', vi.fn(page));
  return reload;
};

describe('asking again for a world that did not arrive', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('goes on if it arrives now', async () => {
    const reload = browser(async () => ({ ok: true }));
    await expect(askAgain(async () => 'world')).resolves.toBe('world');
    expect(reload).not.toHaveBeenCalled();
  });

  it('keeps the page while nothing can be downloaded', async () => {
    const reload = browser(() => Promise.reject(new TypeError('offline')));
    await expect(askAgain(() => Promise.reject(gone))).rejects.toBe(gone);
    expect(reload).not.toHaveBeenCalled();
  });

  it('starts from a fresh page, once, if only the world is missing', async () => {
    const reload = browser(async () => ({ ok: true }));
    void askAgain(() => Promise.reject(gone));
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    await expect(askAgain(() => Promise.reject(gone))).rejects.toBe(gone);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does the same for a drawing, whose failure the browser tells as an event', async () => {
    const reload = browser(async () => ({ ok: true }));
    const event = { type: 'error' };
    void askAgain(() => Promise.reject(event));
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    await expect(askAgain(() => Promise.reject(event))).rejects.toBe(event);
  });
});
