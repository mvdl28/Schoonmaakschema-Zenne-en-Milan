/**
 * Verbinding met Supabase. De "publishable key" mag openbaar zijn: de
 * beveiliging zit in het inloggen en de toegangsregels (Row Level Security)
 * in de database (zie supabase/schema.sql).
 *
 * Laat beide leeg om de app alleen lokaal (zonder delen) te gebruiken.
 * Ze kunnen ook bij het bouwen worden meegegeven via VITE_SUPABASE_URL en
 * VITE_SUPABASE_KEY.
 */
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? 'https://obmknnciexbcekdwtkga.supabase.co';
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_B4RaNA89_VQC43TJg1IDWw_qLatS9x_';
