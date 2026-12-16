import type { AppData } from '../core/types';

/**
 * Alle opslag loopt via deze interface. Wil je overstappen op een andere
 * opslag, schrijf dan een nieuwe implementatie en kies die in
 * `src/storage/index.ts`. De rest van de app hoeft niet te veranderen.
 */
export interface StorageAdapter {
  /** Laadt de opgeslagen gegevens, of `null` als er nog niets is. */
  load(): Promise<AppData | null>;
  /** Slaat de volledige gegevens op. */
  save(data: AppData): Promise<void>;
  /** Wist de lokaal opgeslagen gegevens (bij een gedeelde opslag: alleen de lokale kopie). */
  clear(): Promise<void>;
  /**
   * Optioneel: meldt wijzigingen die van buitenaf komen (ander tabblad,
   * andere telefoon). Geeft een functie terug om het abonnement te stoppen.
   */
  subscribe?(onChange: (data: AppData) => void): () => void;
  /** Optioneel: meldt de synchronisatiestatus (alleen bij gedeelde opslag). */
  onStatus?(cb: (status: SyncStatus) => void): () => void;
  /** Optioneel: inloggen, als de opslag dat vereist. */
  auth?: AuthController;
  /** True als de gegevens met anderen gedeeld worden. */
  shared: boolean;
}

export type SyncStatus =
  | { state: 'synced' }
  | { state: 'saving' }
  | { state: 'offline' }
  | { state: 'error'; message: string };

export interface AuthController {
  /** E-mailadres van de ingelogde gebruiker, of null. */
  currentEmail(): Promise<string | null>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  changePassword(newPassword: string): Promise<void>;
}

/** Fout als de ingelogde gebruiker geen toegang heeft tot de gedeelde gegevens. */
export class NoAccessError extends Error {
  constructor(message = 'Dit account heeft geen toegang tot het gedeelde schema.') {
    super(message);
    this.name = 'NoAccessError';
  }
}
