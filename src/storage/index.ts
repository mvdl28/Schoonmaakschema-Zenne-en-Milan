import type { StorageAdapter } from './adapter';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { createLocalStorageAdapter, LOCAL_KEY } from './localStorageAdapter';
import { createSupabaseAuth, createSupabaseClient, createSupabaseRemote } from './supabaseRemote';
import { createSyncAdapter } from './syncAdapter';

function choose(): StorageAdapter {
  if (SUPABASE_URL && SUPABASE_KEY) {
    const sb = createSupabaseClient(SUPABASE_URL, SUPABASE_KEY);
    return createSyncAdapter(createSupabaseRemote(sb), {
      cache: window.localStorage,
      cacheKey: 'schoonmaakschema:sync:v1',
      legacyKey: LOCAL_KEY,
      auth: createSupabaseAuth(sb),
      win: window,
    });
  }
  return createLocalStorageAdapter();
}

/** De enige plek waar wordt gekozen welke opslag de app gebruikt. */
export const storage: StorageAdapter = choose();
export type { StorageAdapter };
