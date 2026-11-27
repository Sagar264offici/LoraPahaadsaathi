import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const SUPABASE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL.startsWith('https://') && SUPABASE_PUBLISHABLE_KEY.length > 10
);

const isRuntimeBrowserOrNative = typeof window !== 'undefined';

export const supabase = createClient(
  SUPABASE_URL || 'https://placeholder.supabase.co',
  SUPABASE_PUBLISHABLE_KEY || 'placeholder-key',
  {
    auth: {
      ...(isRuntimeBrowserOrNative ? { storage: AsyncStorage } : {}),
      autoRefreshToken: isRuntimeBrowserOrNative,
      persistSession: isRuntimeBrowserOrNative,
      detectSessionInUrl: false,
    },
  }
);
