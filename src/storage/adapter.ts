import type { AppData } from '../core/types';

/**
 * Alle opslag loopt via deze interface. Wil je later overstappen op een
 * gedeelde database (Supabase, eigen server), schrijf dan een nieuwe
 * implementatie en geef die door in `src/storage/index.ts`. De rest van de
 * app hoeft niet te veranderen.
 */
export interface StorageAdapter {
  /** Laadt de opgeslagen gegevens, of `null` als er nog niets is. */
  load(): Promise<AppData | null>;
  /** Slaat de volledige gegevens op. */
  save(data: AppData): Promise<void>;
  /** Wist alle opgeslagen gegevens. */
  clear(): Promise<void>;
  /**
   * Optioneel: meldt wijzigingen die van buitenaf komen (ander tabblad,
   * andere telefoon). Geeft een functie terug om het abonnement te stoppen.
   */
  subscribe?(onChange: (data: AppData) => void): () => void;
}
