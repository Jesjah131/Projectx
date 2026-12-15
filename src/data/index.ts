// Enda stället där konkreta datakällor väljs.
import { app } from '../config/app.ts';
import { LocalStore } from './LocalStore.ts';
import { OsrmRoutes } from './OsrmRoutes.ts';
import type { ContributionStore, PlaceSource, RouteSource } from './PlaceSource.ts';
import { StaticOsmSource } from './StaticOsmSource.ts';
import { supabaseConfig } from './supabaseConfig.ts';
import { SupabaseStore } from './SupabaseStore.ts';

const supabase = supabaseConfig(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY);

/** false = inga Supabase-uppgifter är ifyllda, och bidrag stannar i webbläsaren. */
export const isShared = supabase !== null;

export const routes: RouteSource = new OsrmRoutes();
export const openData: PlaceSource = new StaticOsmSource(import.meta.env.BASE_URL);
export const contributions: ContributionStore = supabase ? new SupabaseStore(supabase.url, supabase.key) : new LocalStore(app.storagePrefix);
