/**
 * COMPLETE ACCOUNT SWITCH COMPONENT IMPLEMENTATION
 * 
 * This demonstrates switching from one account to another with proper session isolation.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SessionManager from '../services/SessionManager';

const AccountSwitchComplete = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSwitchAccount = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      // STEP 1: Use SessionManager.switchAccount() which handles:
      // - Getting current user ID
      // - Clearing all storage (same as logout)
      // - Logging in with new account
      // - Dispatching account switch events
      const result = await SessionManager.switchAccount(
        formData.email,
        formData.password
      );

      if (result.success) {
        // STEP 2: Navigate based on new user role
        const user = result.user;
        
        if (user.roles?.includes('admin')) {
          navigate('/admin/dashboard');
        } else if (user.role === 'course-coordinator') {
          navigate('/course-coordinator/dashboard');
        } else {
          navigate('/dashboard');
        }
      } else {
        setError(result.error || 'Account switch failed');
      }
    } catch (error) {
      console.error('Account switch error:', error);
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
    if (error) {
      setError(null);
    }
  };

  return (
    <div className="account-switch-container">
      <h2>Switch Account</h2>
      
      {error && (
        <div className="error-message">{error}</div>
      )}

      <form onSubmit={handleSwitchAccount}>
        <div className="form-group">
          <label htmlFor="email">New Account Email</label>
          <input
            type="email"
            id="email"
            name="email"
            value={formData.email}
            onChange={handleChange}
            required
            disabled={isLoading}
          />
        </div>

        <div className="form-group">
          <label htmlFor="password">Password</label>
          <input
            type="password"
            id="password"
            name="password"
            value={formData.password}
            onChange={handleChange}
            required
            disabled={isLoading}
          />
        </div>

        <button 
          type="submit" 
          disabled={isLoading}
          className="switch-button"
        >
          {isLoading ? 'Switching...' : 'Switch Account'}
        </button>
      </form>
    </div>
  );
};

export default AccountSwitchComplete;

