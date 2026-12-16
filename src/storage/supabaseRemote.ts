import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { normalizeData } from '../core/defaults';
import type { AppData } from '../core/types';
import { NoAccessError, type AuthController } from './adapter';
import { OfflineError, type RemoteDoc, type RemoteStore } from './syncAdapter';

const TABLE = 'schoonmaak_data';
const DOC_ID = 'gedeeld';

interface Row {
  data: unknown;
  version: number;
}

function toDoc(row: Row): RemoteDoc {
  return { data: normalizeData(row.data), version: row.version };
}

/** Vertaalt Supabase-fouten naar fouten die de app begrijpt. */
function check(error: { message: string; code?: string } | null): void {
  if (!error) return;
  const msg = error.message ?? '';
  if (/fetch|network|Failed to fetch|Load failed/i.test(msg) || error.code === '') {
    throw new OfflineError('Geen verbinding met de server.');
  }
  if (error.code === '42501' || /row-level security|permission denied/i.test(msg)) {
    throw new NoAccessError();
  }
  if (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(msg)) {
    throw new Error('De database is nog niet ingericht. Voer supabase/schema.sql uit in de SQL-editor van Supabase.');
  }
  throw new Error(`Serverfout: ${msg}`);
}

async function call<T>(fn: () => PromiseLike<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    // fetch() zelf faalt (bijv. vliegtuigstand)
    if (e instanceof TypeError) throw new OfflineError('Geen verbinding met de server.');
    throw e;
  }
}

export function createSupabaseClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'schoonmaakschema:auth' },
  });
}

export function createSupabaseRemote(sb: SupabaseClient): RemoteStore {
  return {
    async checkAccess() {
      const { data, error } = await call(() => sb.rpc('heeft_toegang'));
      check(error);
      return data === true;
    },

    async fetch() {
      const { data, error } = await call(() => sb.from(TABLE).select('data, version').eq('id', DOC_ID).maybeSingle());
      check(error);
      return data ? toDoc(data as Row) : null;
    },

    async create(d: AppData) {
      const { data, error } = await call(() =>
        sb.from(TABLE).insert({ id: DOC_ID, data: d, version: 1 }).select('data, version').single(),
      );
      if (error?.code === '23505') return 'exists';
      check(error);
      return toDoc(data as Row);
    },

    async update(d: AppData, expectedVersion: number) {
      const { data, error } = await call(() =>
        sb
          .from(TABLE)
          .update({ data: d, version: expectedVersion + 1 })
          .eq('id', DOC_ID)
          .eq('version', expectedVersion)
          .select('data, version'),
      );
      check(error);
      const rows = (data ?? []) as Row[];
      return rows.length === 0 ? 'conflict' : toDoc(rows[0]);
    },

    subscribe(cb) {
      const channel = sb
        .channel('schoonmaak-data')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: TABLE, filter: `id=eq.${DOC_ID}` },
          (payload) => {
            const row = payload.new as Partial<Row> | undefined;
            if (row && row.data && typeof row.version === 'number') {
              try {
                cb(toDoc(row as Row));
              } catch {
                /* ongeldige gegevens negeren */
              }
            }
          },
        )
        .subscribe();
      return () => {
        void sb.removeChannel(channel);
      };
    },
  };
}

const AUTH_ERRORS: [RegExp, string][] = [
  [/invalid login credentials/i, 'Onjuist e-mailadres of wachtwoord.'],
  [/email not confirmed/i, 'Dit account is nog niet bevestigd. Bevestig het in het Supabase-dashboard.'],
  [/password should be at least/i, 'Het wachtwoord moet minstens 6 tekens hebben.'],
  [/same.*password|different from the old/i, 'Kies een ander wachtwoord dan het huidige.'],
  [/rate limit|too many/i, 'Te veel pogingen. Wacht even en probeer het opnieuw.'],
  [/fetch|network/i, 'Geen verbinding met de server.'],
];

function authError(e: { message: string }): Error {
  const hit = AUTH_ERRORS.find(([re]) => re.test(e.message));
  return new Error(hit ? hit[1] : e.message);
}

export function createSupabaseAuth(sb: SupabaseClient): AuthController {
  return {
    async currentEmail() {
      const { data } = await sb.auth.getSession();
      return data.session?.user.email ?? null;
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw authError(error);
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async changePassword(newPassword) {
      const { error } = await sb.auth.updateUser({ password: newPassword });
      if (error) throw authError(error);
    },
  };
}
