import "@testing-library/jest-dom/vitest";

// Node's built-in `localStorage` global (stable since Node 22) shadows jsdom's
// and is unusable without a `--localstorage-file` path, so `localStorage.clear`
// etc. are missing under Vitest. Replace it with a working in-memory Storage —
// this only affects the test environment, not the real browser runtime.
class MemoryStorage implements Storage {
  private store = new Map<string, string>();

  get length() {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

const memoryStorage = new MemoryStorage();
Object.defineProperty(globalThis, "localStorage", {
  value: memoryStorage,
  configurable: true,
});
Object.defineProperty(window, "localStorage", {
  value: memoryStorage,
  configurable: true,
});

// jsdom doesn't implement ResizeObserver, which @tanstack/react-virtual needs
// to measure rendered items. A no-op stub is enough for component tests,
// which don't depend on real layout measurements.
class ResizeObserverStub implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub;

// jsdom doesn't implement real media playback — voice channel audio sink
// elements (lib/useVoiceConnection.ts) call play()/pause() on <audio>
// elements, which otherwise log "Not implemented" errors in tests.
HTMLMediaElement.prototype.play = () => Promise.resolve();
HTMLMediaElement.prototype.pause = () => {};
