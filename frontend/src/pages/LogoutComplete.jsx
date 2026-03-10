/**
 * COMPLETE LOGOUT COMPONENT IMPLEMENTATION
 * 
 * This demonstrates the complete logout flow with proper session cleanup.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SessionManager from '../services/SessionManager';

const LogoutComplete = () => {
  const navigate = useNavigate();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    // Confirm logout
    const confirmed = window.confirm('Are you sure you want to log out?');
    if (!confirmed) return;

    setIsLoggingOut(true);

    try {
      // STEP 1: Use SessionManager.logout() which handles:
      // - Clearing all storage (localStorage, sessionStorage, cookies)
      // - Clearing axios defaults
      // - Notifying backend (optional)
      // - Dispatching logout events
      // - Navigation to login page
      await SessionManager.logout(navigate);
    } catch (error) {
      console.error('Logout error:', error);
      // Force navigation even on error
      window.location.href = '/login';
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <button 
      onClick={handleLogout}
      disabled={isLoggingOut}
      className="logout-button"
    >
      {isLoggingOut ? 'Logging out...' : 'Logout'}
    </button>
  );
};

export default LogoutComplete;

