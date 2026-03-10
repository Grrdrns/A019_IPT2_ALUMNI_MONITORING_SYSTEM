/**
 * SESSION ISOLATION HOOK
 * 
 * React hook that ensures components automatically refresh when account changes.
 * Must be used in every component that displays user-specific data.
 */

import { useEffect, useRef, useCallback } from 'react';
import SessionManager from '../services/SessionManager';

/**
 * Custom hook for session isolation
 * 
 * @param {Function} onAccountChange - Callback when account changes
 * @param {Function} onLogout - Callback when user logs out
 * @param {Function} onAccountSwitch - Callback when switching accounts
 * @returns {string|null} Current user ID
 */
export const useSessionIsolation = (
  onAccountChange = null,
  onLogout = null,
  onAccountSwitch = null
) => {
  const currentUserIdRef = useRef(null);
  const isInitializedRef = useRef(false);

  // Initialize with current user ID
  useEffect(() => {
    if (!isInitializedRef.current) {
      currentUserIdRef.current = SessionManager.getCurrentUserId();
      isInitializedRef.current = true;
    }
  }, []);

  // Handler for account change events
  const handleAccountChange = useCallback((event) => {
    const { userId, user, previousUserId } = event.detail || {};
    
    // Only trigger if user ID actually changed
    if (userId && userId !== currentUserIdRef.current) {
      const prevUserId = currentUserIdRef.current;
      currentUserIdRef.current = userId;
      
      if (onAccountChange) {
        onAccountChange({ 
          userId, 
          user, 
          previousUserId: prevUserId 
        });
      }
    }
  }, [onAccountChange]);

  // Handler for logout events
  const handleLogout = useCallback((event) => {
    const { userId } = event.detail || {};
    currentUserIdRef.current = null;
    
    if (onLogout) {
      onLogout({ userId });
    }
  }, [onLogout]);

  // Handler for account switch events
  const handleAccountSwitch = useCallback((event) => {
    const { previousUserId, newUserId, newUser } = event.detail || {};
    
    if (newUserId && newUserId !== currentUserIdRef.current) {
      currentUserIdRef.current = newUserId;
      
      if (onAccountSwitch) {
        onAccountSwitch({ 
          previousUserId, 
          newUserId, 
          newUser 
        });
      }
    }
  }, [onAccountSwitch]);

  // Handler for session cleared events
  const handleSessionCleared = useCallback(() => {
    currentUserIdRef.current = null;
    
    // Trigger logout callback if session is cleared
    if (onLogout) {
      onLogout({ userId: null });
    }
  }, [onLogout]);

  // Handler for storage changes (cross-tab synchronization)
  const handleStorageChange = useCallback((e) => {
    if (e.key === 'user' || e.key === 'token') {
      const newUserId = SessionManager.getCurrentUserId();
      
      if (newUserId !== currentUserIdRef.current) {
        const prevUserId = currentUserIdRef.current;
        currentUserIdRef.current = newUserId;
        
        if (onAccountChange && newUserId) {
          // Fetch fresh user data
          SessionManager.verifySession().then(({ user }) => {
            if (user) {
              onAccountChange({ 
                userId: user.id || user._id, 
                user,
                previousUserId: prevUserId 
              });
            }
          });
        }
      }
    }
  }, [onAccountChange]);

  // Set up event listeners
  useEffect(() => {
    // Listen for account change events
    window.addEventListener('userAccountChanged', handleAccountChange);
    window.addEventListener('userLoggedOut', handleLogout);
    window.addEventListener('accountSwitched', handleAccountSwitch);
    window.addEventListener('sessionCleared', handleSessionCleared);
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('userAccountChanged', handleAccountChange);
      window.removeEventListener('userLoggedOut', handleLogout);
      window.removeEventListener('accountSwitched', handleAccountSwitch);
      window.removeEventListener('sessionCleared', handleSessionCleared);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [handleAccountChange, handleLogout, handleAccountSwitch, handleSessionCleared, handleStorageChange]);

  return currentUserIdRef.current;
};

/**
 * Simplified hook for account change detection only
 * (Backward compatibility with useAccountChange)
 */
export const useAccountChange = (onAccountChange, onLogout) => {
  return useSessionIsolation(onAccountChange, onLogout);
};

