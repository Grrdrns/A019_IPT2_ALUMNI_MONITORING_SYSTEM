/**
 * Session Management Utilities
 * 
 * These utilities help ensure complete session isolation between accounts
 * and prevent data leakage when switching accounts.
 */

import AuthService from '../services/AuthService';

/**
 * Get the current user ID from storage
 * @returns {string|null} Current user ID or null if not logged in
 */
export const getCurrentUserId = () => {
  return AuthService.getCurrentUserId();
};

/**
 * Check if the stored user ID matches the expected user ID
 * This helps detect if account has changed
 * @param {string} expectedUserId - The user ID that should be current
 * @returns {boolean} True if user ID matches, false otherwise
 */
export const isCurrentUser = (expectedUserId) => {
  const currentUserId = getCurrentUserId();
  return currentUserId === expectedUserId;
};

/**
 * Clear all component state related to user data
 * Call this when account changes to prevent stale data
 * @param {Object} setters - Object with setter functions to reset
 * @example
 * clearUserState({
 *   setUser: setUser,
 *   setData: setData,
 *   setLoading: setLoading
 * })
 */
export const clearUserState = (setters) => {
  Object.values(setters).forEach(setter => {
    if (typeof setter === 'function') {
      // Reset to initial values based on common patterns
      const firstCall = setter.toString().match(/\(([^)]+)\)/);
      if (firstCall) {
        // Try to infer initial value type
        if (firstCall[1].includes('null')) {
          setter(null);
        } else if (firstCall[1].includes('[]')) {
          setter([]);
        } else if (firstCall[1].includes('{}')) {
          setter({});
        } else if (firstCall[1].includes('false')) {
          setter(false);
        } else if (firstCall[1].includes('0')) {
          setter(0);
        } else {
          setter(null);
        }
      } else {
        setter(null);
      }
    }
  });
};

/**
 * Verify that the current session belongs to the expected user
 * Throws error if user ID doesn't match (indicating account switch)
 * @param {string} expectedUserId - The user ID that should be current
 * @throws {Error} If user ID doesn't match
 */
export const verifySession = (expectedUserId) => {
  const currentUserId = getCurrentUserId();
  if (expectedUserId && currentUserId !== expectedUserId) {
    throw new Error('Session user mismatch - account may have changed');
  }
};

