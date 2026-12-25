const CHUNK_RETRY_KEY = 'mateo:chunk-retry-once';

const chunkFailurePatterns = [
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /Loading chunk [\d\w-]+ failed/i,
  /error loading dynamically imported module/i
];

/**
 * Reading `window.sessionStorage` throws when storage is blocked (cookies off,
 * some private modes, an embedding frame). A successful import must never fail
 * because of the retry flag, so every access goes through here.
 */
const retryFlag = {
  isSet(): boolean {
    try {
      return window.sessionStorage.getItem(CHUNK_RETRY_KEY) !== null;
    } catch {
      // Without storage a reload could loop, so behave as if we already retried.
      return true;
    }
  },
  set() {
    try {
      window.sessionStorage.setItem(CHUNK_RETRY_KEY, '1');
      return true;
    } catch {
      return false;
    }
  },
  clear() {
    try {
      window.sessionStorage.removeItem(CHUNK_RETRY_KEY);
    } catch {
      // Nothing was stored.
    }
  }
};

const isRecoverableChunkError = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);

  return chunkFailurePatterns.some((pattern) => pattern.test(message));
};

export const importWithRecovery = async <T>(loader: () => Promise<T>) => {
  try {
    const loaded = await loader();
    if (typeof window !== 'undefined') retryFlag.clear();
    return loaded;
  } catch (error) {
    // Offline, a reload would swap the game for the browser's error page. The
    // check comes first so the one retry is not spent while there is no network.
    if (
      typeof window !== 'undefined' &&
      isRecoverableChunkError(error) &&
      window.navigator?.onLine !== false &&
      !retryFlag.isSet() &&
      retryFlag.set()
    ) {
      window.location.reload();

      return new Promise<never>(() => undefined);
    }

    throw error;
  }
};
