/**
 * SESSION ISOLATION - Complete Implementation Example
 * 
 * This file demonstrates the complete pattern for ensuring
 * session isolation when switching between accounts.
 * 
 * Copy and adapt these patterns to your components.
 */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import AuthService from '../services/AuthService';
import { useAccountChange } from '../hooks/useAccountChange';

/**
 * EXAMPLE 1: Basic Component with Session Isolation
 * 
 * This shows the minimum required pattern for any component
 * that displays user-specific data.
 */
export const ExampleComponent = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // STEP 1: Always use useAccountChange hook
  useAccountChange(
    // Callback when account changes
    ({ userId, user: newUser }) => {
      console.log('Account changed to:', userId);
      
      // Clear ALL state related to previous account
      setUser(null);
      setData(null);
      setError(null);
      setLoading(true);
      
      // Refetch data for new account
      fetchUserData();
      fetchData();
    },
    // Callback when user logs out
    () => {
      console.log('User logged out');
      setUser(null);
      setData(null);
      setError(null);
    }
  );

  // STEP 2: Fetch data on component mount
  useEffect(() => {
    fetchUserData();
    fetchData();
  }, []);

  // STEP 3: Always get token from localStorage (never cache)
  const fetchUserData = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/login');
        return;
      }

      // Always use the current token from localStorage
      const response = await axios.get('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      });

      setUser(response.data);
    } catch (err) {
      if (err.response?.status === 401) {
        // Token invalid - logout
        AuthService.logout(navigate);
      } else {
        setError('Failed to load user data');
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchData = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;

      const response = await axios.get('/api/data', {
        headers: { Authorization: `Bearer ${token}` }
      });

      setData(response.data);
    } catch (err) {
      if (err.response?.status === 401) {
        AuthService.logout(navigate);
      } else {
        setError('Failed to load data');
      }
    }
  };

  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error}</div>;

  return (
    <div>
      <h1>Welcome, {user?.email}</h1>
      {/* Render data */}
    </div>
  );
};

/**
 * EXAMPLE 2: Login Component Pattern
 * 
 * Shows how to properly handle login with storage clearing
 */
export const LoginExample = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const response = await axios.post('/api/auth/login', {
        email: formData.email,
        password: formData.password
      });

      // CRITICAL STEP 1: Clear ALL previous storage
      AuthService.clearAllStorage();

      // CRITICAL STEP 2: Set new token
      AuthService.setToken(response.data.token);
      localStorage.setItem('user', JSON.stringify(response.data.user));

      // CRITICAL STEP 3: Notify components of account change
      window.dispatchEvent(new CustomEvent('userAccountChanged', {
        detail: {
          userId: response.data.user.id,
          user: response.data.user
        }
      }));

      // Navigate to appropriate dashboard
      navigate('/dashboard');
    } catch (error) {
      setError(error.response?.data?.message || 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {/* Form fields */}
    </form>
  );
};

/**
 * EXAMPLE 3: Logout Pattern
 * 
 * Shows how to properly handle logout
 */
export const LogoutExample = () => {
  const navigate = useNavigate();

  const handleLogout = async () => {
    // AuthService.logout() handles:
    // 1. Clearing all storage
    // 2. Dispatching logout event
    // 3. Navigation
    await AuthService.logout(navigate);
  };

  return <button onClick={handleLogout}>Logout</button>;
};

/**
 * EXAMPLE 4: Component with Multiple Data Sources
 * 
 * Shows how to handle multiple API calls with proper cleanup
 */
export const MultiDataComponent = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [loading, setLoading] = useState(true);

  // Handle account change - clear ALL state
  useAccountChange(
    ({ userId }) => {
      // Clear everything
      setUser(null);
      setProfile(null);
      setNotifications([]);
      setStatistics(null);
      setLoading(true);

      // Refetch everything
      fetchAllData();
    },
    () => {
      // Clear on logout
      setUser(null);
      setProfile(null);
      setNotifications([]);
      setStatistics(null);
    }
  );

  useEffect(() => {
    fetchAllData();
  }, []);

  const fetchAllData = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/login');
        return;
      }

      // Fetch all data in parallel
      const [userRes, profileRes, notificationsRes, statsRes] = await Promise.all([
        axios.get('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }),
        axios.get('/api/profile', { headers: { Authorization: `Bearer ${token}` } }),
        axios.get('/api/notifications', { headers: { Authorization: `Bearer ${token}` } }),
        axios.get('/api/statistics', { headers: { Authorization: `Bearer ${token}` } })
      ]);

      setUser(userRes.data);
      setProfile(profileRes.data);
      setNotifications(notificationsRes.data.notifications || []);
      setStatistics(statsRes.data);
    } catch (err) {
      if (err.response?.status === 401) {
        AuthService.logout(navigate);
      }
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      {/* Render all data */}
    </div>
  );
};

/**
 * EXAMPLE 5: Protected Route Pattern
 * 
 * Shows how to protect routes and verify session
 */
export const ProtectedRouteExample = ({ children }) => {
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    checkAuth();
  }, []);

  // Also check on account change
  useAccountChange(
    ({ userId }) => {
      // Re-verify authentication after account change
      checkAuth();
    },
    () => {
      setIsAuthenticated(false);
      navigate('/login');
    }
  );

  const checkAuth = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/login');
        return;
      }

      const response = await axios.get('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      });

      setIsAuthenticated(true);
    } catch (err) {
      if (err.response?.status === 401) {
        AuthService.logout(navigate);
      } else {
        navigate('/login');
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) return <div>Loading...</div>;
  if (!isAuthenticated) return null;

  return children;
};

/**
 * CHECKLIST FOR IMPLEMENTING SESSION ISOLATION:
 * 
 * ✅ Import useAccountChange hook
 * ✅ Use useAccountChange in component
 * ✅ Clear all state in onAccountChange callback
 * ✅ Refetch data in onAccountChange callback
 * ✅ Clear state in onLogout callback
 * ✅ Always get token from localStorage (never cache)
 * ✅ Always use Authorization header in API calls
 * ✅ Handle 401 errors by calling AuthService.logout()
 * ✅ Clear storage before setting new token in login
 * ✅ Dispatch userAccountChanged event after login
 */

