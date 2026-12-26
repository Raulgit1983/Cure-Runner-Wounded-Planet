import { importWithRecovery } from '@/app/importWithRecovery';

/**
 * A world that failed once is asked for again when the player says so. If it
 * fails again although the game's own page can be had, its file is gone (a new
 * version has replaced it) or this browser remembers the failure for as long as
 * the page lives. Only a fresh page helps then, once; what was reached is saved.
 */
export const askAgain = async <T>(load: () => Promise<T>): Promise<T> => {
  try {
    return await load();
  } catch (error) {
    const page = await fetch(window.location.href, { method: 'HEAD', cache: 'no-store' }).catch(() => null);
    if (!page?.ok) throw error;
    return importWithRecovery<T>(() => Promise.reject(error));
  }
};
