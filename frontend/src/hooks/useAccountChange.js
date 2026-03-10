import { useEffect, useRef } from 'react';
import AuthService from '../services/AuthService';

/**
 * Custom hook to detect account changes and trigger callbacks
 * This ensures components refresh data when switching accounts
 * 
 * @param {Function} onAccountChange - Callback when account changes (receives { userId, user })
 * @param {Function} onLogout - Callback when user logs out
 */
export const useAccountChange = (onAccountChange, onLogout) => {
  const currentUserIdRef = useRef(null);

  useEffect(() => {
    // Initialize with current user ID
    currentUserIdRef.current = AuthService.getCurrentUserId();

    // Handler for account change events
    const handleAccountChange = (event) => {
      const { userId, user } = event.detail || {};
      
      // Only trigger if user ID actually changed
      if (userId && userId !== currentUserIdRef.current) {
        currentUserIdRef.current = userId;
        if (onAccountChange) {
          onAccountChange({ userId, user });
        }
      }
    };

    // Handler for logout events
    const handleLogout = () => {
      currentUserIdRef.current = null;
      if (onLogout) {
        onLogout();
      }
    };

    // Listen for account change events
    window.addEventListener('userAccountChanged', handleAccountChange);
    window.addEventListener('userLoggedOut', handleLogout);

    // Also listen for storage changes (for cross-tab synchronization)
    const handleStorageChange = (e) => {
      if (e.key === 'user' || e.key === 'token') {
        const newUserId = AuthService.getCurrentUserId();
        if (newUserId !== currentUserIdRef.current) {
          currentUserIdRef.current = newUserId;
          if (onAccountChange && newUserId) {
            // Fetch fresh user data
            AuthService.checkAuthStatus().then(({ user }) => {
              if (user) {
                onAccountChange({ userId: user.id, user });
              }
            });
          }
        }
      }
    };

    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('userAccountChanged', handleAccountChange);
      window.removeEventListener('userLoggedOut', handleLogout);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [onAccountChange, onLogout]);

  return currentUserIdRef.current;
};

