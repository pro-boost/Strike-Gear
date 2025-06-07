import { useUser as useClerkUser } from '@clerk/clerk-react';
import { useEffect, useState } from 'react';

export interface UseAuthReturn {
  user: ReturnType<typeof useClerkUser>['user'];
  isInitialized: boolean;
  isSignedIn: boolean;
}

export const useAuth = (): UseAuthReturn => {
  const { user, isLoaded: clerkIsLoaded, isSignedIn } = useClerkUser();
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    if (clerkIsLoaded) {
      setIsInitialized(true);
    }
  }, [clerkIsLoaded]);

  return {
    user,
    isInitialized,
    isSignedIn: !!isSignedIn,
  };
}; 