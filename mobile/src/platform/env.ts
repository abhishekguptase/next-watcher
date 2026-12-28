import Constants from 'expo-constants'

/** Public keys, copied from the website's .env by app.config.ts. */
export const env = (Constants.expoConfig?.extra ?? {}) as { supabaseUrl?: string; supabaseKey?: string; tmdbKey?: string }
