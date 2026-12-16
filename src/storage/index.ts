import type { StorageAdapter } from './adapter';
import { createLocalStorageAdapter } from './localStorageAdapter';

/** De enige plek waar wordt gekozen welke opslag de app gebruikt. */
export const storage: StorageAdapter = createLocalStorageAdapter();
export type { StorageAdapter };
