import { normalizeData } from '../core/defaults';
import type { AppData } from '../core/types';
import type { StorageAdapter } from './adapter';

const KEY = 'schoonmaakschema:v1';

export function createLocalStorageAdapter(storage: Storage = window.localStorage): StorageAdapter {
  return {
    async load() {
      const raw = storage.getItem(KEY);
      if (!raw) return null;
      try {
        return normalizeData(JSON.parse(raw));
      } catch {
        console.warn('Opgeslagen gegevens konden niet worden gelezen; er wordt opnieuw begonnen.');
        return null;
      }
    },
    async save(data: AppData) {
      storage.setItem(KEY, JSON.stringify(data));
    },
    async clear() {
      storage.removeItem(KEY);
    },
    subscribe(onChange) {
      const handler = (e: StorageEvent) => {
        if (e.key !== KEY || !e.newValue) return;
        try {
          onChange(normalizeData(JSON.parse(e.newValue)));
        } catch {
          /* negeer ongeldige gegevens */
        }
      };
      window.addEventListener('storage', handler);
      return () => window.removeEventListener('storage', handler);
    },
  };
}
