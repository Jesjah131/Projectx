import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { supabaseConfig } from './src/data/supabaseConfig.ts';

export default defineConfig(({ mode }) => {
  // Stoppar dev och bygge vid fel uppgifter, särskilt en hemlig nyckel.
  const env = loadEnv(mode, import.meta.dirname);
  supabaseConfig(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_KEY);
  // Relativ bas: samma bygge fungerar på GitHub Pages, egen domän och i Capacitor.
  return { base: './', plugins: [react()], build: { chunkSizeWarningLimit: 1600 } };
});
