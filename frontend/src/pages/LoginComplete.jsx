/**
 * COMPLETE LOGIN COMPONENT IMPLEMENTATION
 * 
 * This demonstrates the complete login flow with proper session isolation.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SessionManager from '../services/SessionManager';

const LoginComplete = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      // STEP 1: Use SessionManager.login() which handles:
      // - Clearing all previous storage
      // - Making login request
      // - Setting new token
      // - Dispatching account change events
      const result = await SessionManager.login(
        formData.email,
        formData.password
      );

      if (result.success) {
        // STEP 2: Navigate based on user role
        const user = result.user;
        
        if (user.roles?.includes('admin')) {
          navigate('/admin/dashboard');
        } else if (user.role === 'course-coordinator') {
          navigate('/course-coordinator/dashboard');
        } else if (user.role === 'aru') {
          navigate('/aru/dashboard');
        } else if (user.roles?.includes('alumni')) {
          navigate('/alumni/dashboard');
        } else {
          navigate('/dashboard');
        }
      } else {
        // STEP 3: Handle login errors
        setError(result.error || 'Login failed');
      }
    } catch (error) {
      console.error('Login error:', error);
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
    // Clear error when user starts typing
    if (error) {
      setError(null);
    }
  };

  return (
    <div className="login-container">
      <form onSubmit={handleSubmit} className="login-form">
        <h2>Login</h2>
        
        {error && (
          <div className="error-message">{error}</div>
        )}

        <div className="form-group">
          <label htmlFor="email">Email</label>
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
          className="login-button"
        >
          {isLoading ? 'Logging in...' : 'Log In'}
        </button>
      </form>
    </div>
  );
};

export default LoginComplete;

