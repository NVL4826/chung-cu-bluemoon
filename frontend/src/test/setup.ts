import '@testing-library/jest-dom/vitest';

// AntD cần các API browser mà jsdom không có: matchMedia (responsive observer),
// ResizeObserver (Table/Select) và scrollIntoView (dropdown cuộn tới option đã chọn).
if (typeof window !== 'undefined') {
  window.matchMedia = window.matchMedia ?? ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }) as MediaQueryList);
  window.ResizeObserver = window.ResizeObserver ?? class {
    observe(): void { undefined; }
    unobserve(): void { undefined; }
    disconnect(): void { undefined; }
  };
  if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => undefined;
  }
}

// Node >= 22 exposes a global localStorage stub (behind a flag) that shadows
// the jsdom one and breaks access; fall back to a tiny in-memory Storage.
if (typeof globalThis.localStorage === 'undefined') {
  class MemoryStorage implements Storage {
    private data = new Map<string, string>();

    get length(): number {
      return this.data.size;
    }

    clear(): void {
      this.data.clear();
    }

    getItem(key: string): string | null {
      return this.data.get(key) ?? null;
    }

    key(index: number): string | null {
      return [...this.data.keys()][index] ?? null;
    }

    removeItem(key: string): void {
      this.data.delete(key);
    }

    setItem(key: string, value: string): void {
      this.data.set(key, String(value));
    }
  }

  Object.defineProperty(globalThis, 'localStorage', {
    value: new MemoryStorage(),
    configurable: true,
  });
}
