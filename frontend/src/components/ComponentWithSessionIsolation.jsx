/**
 * COMPLETE COMPONENT IMPLEMENTATION WITH SESSION ISOLATION
 * 
 * This demonstrates how to implement any component with proper session isolation.
 * Copy this pattern to all components that display user-specific data.
 */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import SessionManager from '../services/SessionManager';
import { useSessionIsolation } from '../hooks/useSessionIsolation';

const ComponentWithSessionIsolation = () => {
  const navigate = useNavigate();
  
  // Component state - NO global variables
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // STEP 1: Use session isolation hook
  // This automatically detects account changes and triggers callbacks
  useSessionIsolation(
    // Callback when account changes
    ({ userId, user: newUser, previousUserId }) => {
      console.log(`Account changed from ${previousUserId} to ${userId}`);
      
      // STEP 2: Clear ALL component state
      setUser(null);
      setData(null);
      setError(null);
      setLoading(true);
      
      // STEP 3: Refetch data for new account
      fetchUserData();
      fetchData();
    },
    // Callback when user logs out
    ({ userId }) => {
      console.log(`User ${userId} logged out`);
      
      // Clear all state
      setUser(null);
      setData(null);
      setError(null);
      navigate('/login');
    },
    // Callback when switching accounts
    ({ previousUserId, newUserId, newUser }) => {
      console.log(`Switched from account ${previousUserId} to ${newUserId}`);
      
      // Clear and refetch
      setUser(null);
      setData(null);
      setError(null);
      setLoading(true);
      fetchUserData();
      fetchData();
    }
  );

  // STEP 4: Fetch data on component mount
  useEffect(() => {
    fetchUserData();
    fetchData();
  }, []);

  // STEP 5: Always get token from localStorage (never cache)
  const fetchUserData = async () => {
    try {
      // Always get fresh token
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/login');
        return;
      }

      // Always include Authorization header
      const response = await axios.get('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      });

      setUser(response.data);
    } catch (err) {
      console.error('Error fetching user data:', err);
      
      if (err.response?.status === 401) {
        // Token invalid - logout
        await SessionManager.logout(navigate);
      } else {
        setError('Failed to load user data');
      }
    } finally {
      setLoading(false);
    }
  };

  // STEP 6: Fetch component-specific data
  const fetchData = async () => {
    try {
      // Always get fresh token
      const token = localStorage.getItem('token');
      if (!token) return;

      // Always include Authorization header
      const response = await axios.get('/api/data', {
        headers: { Authorization: `Bearer ${token}` }
      });

      setData(response.data);
    } catch (err) {
      console.error('Error fetching data:', err);
      
      if (err.response?.status === 401) {
        await SessionManager.logout(navigate);
      } else {
        setError('Failed to load data');
      }
    }
  };

  // STEP 7: Handle refresh
  const handleRefresh = async () => {
    setLoading(true);
    setError(null);
    await Promise.all([fetchUserData(), fetchData()]);
  };

  // Loading state
  if (loading && !user) {
    return <div>Loading...</div>;
  }

  // Error state
  if (error && !user) {
    return (
      <div>
        <div className="error">{error}</div>
        <button onClick={handleRefresh}>Retry</button>
      </div>
    );
  }

  // Render component
  return (
    <div>
      <h1>Welcome, {user?.email}</h1>
      <button onClick={handleRefresh}>Refresh</button>
      {/* Render your data */}
      {data && (
        <div>
          {/* Your component content */}
        </div>
      )}
    </div>
  );
};

export default ComponentWithSessionIsolation;

