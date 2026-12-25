/** Everything with a `dispose()` made for the scene is registered here once. */
export interface Disposer {
  add<T extends { dispose(): void }>(resource: T): T;
  onDispose(callback: () => void): void;
  dispose(): void;
}

export const createDisposer = (): Disposer => {
  const callbacks: Array<() => void> = [];
  return {
    add(resource) {
      callbacks.push(() => resource.dispose());
      return resource;
    },
    onDispose(callback) {
      callbacks.push(callback);
    },
    dispose() {
      while (callbacks.length) callbacks.pop()?.();
    }
  };
};
