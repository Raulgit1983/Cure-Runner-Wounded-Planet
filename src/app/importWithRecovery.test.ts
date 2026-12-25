import { afterEach, describe, expect, it, vi } from 'vitest';

import { importWithRecovery } from './importWithRecovery';

const blockedStorage = () =>
  new Proxy(
    {},
    {
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      }
    }
  );

describe('importWithRecovery', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns the module when storage is blocked', async () => {
    vi.stubGlobal('window', {
      get sessionStorage() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      }
    });

    await expect(importWithRecovery(async () => 'module')).resolves.toBe('module');
  });

  it('does not reload in a loop when the retry flag cannot be stored', async () => {
    const reload = vi.fn();
    vi.stubGlobal('window', { sessionStorage: blockedStorage(), location: { reload } });

    await expect(
      importWithRecovery(async () => {
        throw new Error('Failed to fetch dynamically imported module');
      })
    ).rejects.toThrow('Failed to fetch');
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads once on a stale chunk, then gives up', async () => {
    const store = new Map<string, string>();
    const reload = vi.fn();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
        removeItem: (key: string) => void store.delete(key)
      },
      location: { reload }
    });
    const failing = async () => {
      throw new Error('Failed to fetch dynamically imported module');
    };

    void importWithRecovery(failing);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    await expect(importWithRecovery(failing)).rejects.toThrow('Failed to fetch');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload while the device is offline, and keeps its one retry', async () => {
    const reload = vi.fn();
    const setItem = vi.fn();
    vi.stubGlobal('window', {
      navigator: { onLine: false },
      sessionStorage: { getItem: () => null, setItem, removeItem: vi.fn() },
      location: { reload }
    });
    const stale = new TypeError('Failed to fetch dynamically imported module: /assets/runtime-abc.js');

    await expect(importWithRecovery(() => Promise.reject(stale))).rejects.toBe(stale);
    expect(reload).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });
});
