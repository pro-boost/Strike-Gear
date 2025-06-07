import { useEffect, useState, useCallback, useRef } from 'react';
import type { Database } from '@/integrations/supabase/types';
import { useAuth } from '@clerk/clerk-react';
import { supabase, getClient } from '@/lib/supabaseClient';

export const useSupabase = () => {
  const { getToken, isSignedIn } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);
  const initializationPromise = useRef<Promise<void> | null>(null);

  useEffect(() => {
    if (initializationPromise.current) {
      return;
    }

    initializationPromise.current = (async () => {
      try {
        setIsLoading(true);
        const { error } = await supabase.from('categories').select('count').limit(1);
        if (error) throw error;
        setIsInitialized(true);
      } catch (error) {
        console.error('Error initializing Supabase client:', error);
      } finally {
        setIsLoading(false);
      }
    })();

    return () => {
      initializationPromise.current = null;
    };
  }, []);

  const getAuthenticatedClient = useCallback(async () => {
    if (!isInitialized) {
      return supabase;
    }

    if (!isSignedIn) {
      return supabase;
    }

    try {
      const token = await getToken({ template: 'supabase' });
      return await getClient(token);
    } catch (error) {
      console.error('Error getting authenticated Supabase client:', error);
      return supabase;
    }
  }, [isInitialized, isSignedIn, getToken]);

  return { getClient: getAuthenticatedClient, isLoading, isInitialized };
};
