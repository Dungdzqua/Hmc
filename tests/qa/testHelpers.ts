import { clearStoredToken } from '../../src/services/api';
import { resetMockDb } from '../../src/services/mockApi';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

export function ensureLocalStorage(): Storage {
  if (
    typeof window !== 'undefined' &&
    window.localStorage &&
    typeof window.localStorage.clear === 'function' &&
    typeof window.localStorage.getItem === 'function'
  ) {
    return window.localStorage;
  }

  const memStorage = createMemoryStorage();
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      enumerable: true,
      writable: true,
      value: memStorage,
    });
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    enumerable: true,
    writable: true,
    value: memStorage,
  });
  return memStorage;
}

export function setupCleanTestEnv(): void {
  const storage = ensureLocalStorage();
  storage.clear();
  clearStoredToken();
  resetMockDb();
}
