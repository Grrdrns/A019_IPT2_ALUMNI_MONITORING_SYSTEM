import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthService from '../services/AuthService';

export const useAuth = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const { isAuthenticated, user, error, code } = await AuthService.checkAuthStatus();

        setIsAuthenticated(isAuthenticated);
        setUser(user || null);

        if (error) {
          setError(error);

          // Handle specific error cases
          if (code === 'ACCOUNT_NOT_FOUND' || code === 'ACCOUNT_INACTIVE') {
            await AuthService.logout();
            navigate('/login', {
              state: {
                message: error,
                type: 'error'
              }
            });
          }
        }
      } catch (err) {
        setError('Failed to verify authentication status');
        setIsAuthenticated(false);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();

    // Start periodic session refresh
    AuthService.startSessionRefresh();

    // Listen for session refresh events
    const handleSessionRefresh = (event) => {
      const newUser = event.detail?.user;
      if (newUser) {
        setUser(newUser);
        // Update localStorage
        localStorage.setItem('user', JSON.stringify(newUser));
      }
    };

    window.addEventListener('userSessionRefreshed', handleSessionRefresh);

    return () => {
      AuthService.stopSessionRefresh();
      window.removeEventListener('userSessionRefreshed', handleSessionRefresh);
    };
  }, [navigate]);

  const login = async (email, password) => {
    try {
      const result = await AuthService.login(email, password);

      if (result.success) {
        setIsAuthenticated(true);
        setUser(result.user);
        setError(null);
        return { success: true };
      }

      setError(result.error);
      return { success: false, error: result.error };
    } catch (err) {
      setError('Login failed');
      return { success: false, error: 'Login failed' };
    }
  };

  const logout = async () => {
    await AuthService.logout();
    setIsAuthenticated(false);
    setUser(null);
    navigate('/login');
  };

  return {
    isAuthenticated,
    user,
    isLoading,
    error,
    login,
    logout
  };
};

export default useAuth;