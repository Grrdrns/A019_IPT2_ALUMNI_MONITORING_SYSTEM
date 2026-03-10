/**
 * COMPLETE SESSION MANAGEMENT IMPLEMENTATION
 * 
 * This service provides complete session isolation for multi-account web applications.
 * Ensures no data leakage between account switches.
 */

import axios from 'axios';

class SessionManager {
  // Storage keys that should persist across sessions (if any)
  static PERSISTENT_KEYS = [];

  /**
   * STEP 1: CLEAR ALL STORAGE
   * Clears localStorage, sessionStorage, cookies, and in-memory data
   */
  static clearAllStorage() {
    // Clear localStorage (except persistent keys)
    const allLocalKeys = Object.keys(localStorage);
    allLocalKeys.forEach(key => {
      if (!this.PERSISTENT_KEYS.includes(key)) {
        localStorage.removeItem(key);
      }
    });

    // Clear sessionStorage completely
    sessionStorage.clear();

    // Clear cookies
    if (document.cookie) {
      document.cookie.split(";").forEach((c) => {
        const eqPos = c.indexOf("=");
        const name = eqPos > -1 ? c.substr(0, eqPos).trim() : c.trim();
        if (name) {
          // Clear for current path
          document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
          // Clear for domain
          document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;domain=${window.location.hostname}`;
          // Clear for parent domain (if applicable)
          const domainParts = window.location.hostname.split('.');
          if (domainParts.length > 1) {
            const parentDomain = '.' + domainParts.slice(-2).join('.');
            document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;domain=${parentDomain}`;
          }
        }
      });
    }

    // Clear axios defaults
    delete axios.defaults.headers.common['Authorization'];
    delete axios.defaults.headers.common['X-User-Id'];
    delete axios.defaults.headers.common['X-Session-Id'];

    // Clear any in-memory caches
    if (window.sessionCache) {
      window.sessionCache.clear();
    }

    // Dispatch event for components to clear their state
    window.dispatchEvent(new CustomEvent('sessionCleared'));
  }

  /**
   * STEP 2: GET CURRENT USER ID
   * Returns the current logged-in user ID from storage
   */
  static getCurrentUserId() {
    const userStr = localStorage.getItem('user');
    if (!userStr) return null;
    try {
      const user = JSON.parse(userStr);
      return user.id || user._id || null;
    } catch {
      return null;
    }
  }

  /**
   * STEP 3: SET TOKEN AND SYNC
   * Sets authentication token and syncs with axios
   */
  static setToken(token, userId = null) {
    // Get previous user ID to detect account switch
    const previousUserId = this.getCurrentUserId();
    
    // Store token
    localStorage.setItem('token', token);
    
    // Sync axios defaults
    axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    
    // Set user ID header if provided
    if (userId) {
      axios.defaults.headers.common['X-User-Id'] = userId;
    }
    
    // Dispatch token change event
    window.dispatchEvent(new CustomEvent('authTokenChanged', { 
      detail: { 
        previousUserId, 
        newUserId: userId || this.getCurrentUserId(),
        newToken: token 
      } 
    }));
  }

  /**
   * STEP 4: LOGIN FLOW
   * Complete login implementation with session isolation
   */
  static async login(email, password) {
    try {
      // CRITICAL: Clear ALL previous session data FIRST
      this.clearAllStorage();

      // Make login request
      const response = await axios.post('/api/auth/login', { 
        email, 
        password 
      });

      if (response.data.token && response.data.user) {
        // Extract user data (without password)
        const { password: _, ...safeUserData } = response.data.user;
        const userId = safeUserData.id || safeUserData._id;

        // Store user data
        localStorage.setItem('token', response.data.token);
        localStorage.setItem('user', JSON.stringify(safeUserData));
        
        // Set session metadata
        localStorage.setItem('sessionStartTime', Date.now().toString());
        localStorage.setItem('sessionId', this.generateSessionId());

        // Sync axios defaults
        this.setToken(response.data.token, userId);

        // Dispatch account change event
        window.dispatchEvent(new CustomEvent('userAccountChanged', { 
          detail: { 
            userId, 
            user: safeUserData,
            previousUserId: null // First login
          } 
        }));

        return { 
          success: true, 
          user: safeUserData,
          token: response.data.token
        };
      }

      return {
        success: false,
        error: 'Invalid response from server'
      };
    } catch (error) {
      // Ensure storage is cleared even on error
      this.clearAllStorage();
      
      const errorMessage = error.response?.data?.message || 'Login failed';
      const errorCode = error.response?.data?.code || 'LOGIN_ERROR';

      return {
        success: false,
        error: errorMessage,
        code: errorCode
      };
    }
  }

  /**
   * STEP 5: LOGOUT FLOW
   * Complete logout implementation with full cleanup
   */
  static async logout(navigate = null) {
    try {
      // Get current user ID before clearing
      const currentUserId = this.getCurrentUserId();

      // Clear ALL storage
      this.clearAllStorage();

      // Optional: Notify backend of logout
      try {
        const token = localStorage.getItem('token');
        if (token) {
          await axios.post('/api/auth/logout', {}, {
            headers: { Authorization: `Bearer ${token}` }
          });
        }
      } catch (err) {
        // Ignore logout API errors - we still want to clear local session
        console.warn('Logout API call failed:', err);
      }

      // Dispatch logout event
      window.dispatchEvent(new CustomEvent('userLoggedOut', {
        detail: { userId: currentUserId }
      }));

      // Navigate to login
      if (navigate && typeof navigate === 'function') {
        navigate('/login');
      } else {
        window.location.href = '/login';
      }
    } catch (error) {
      console.error('Logout error:', error);
      // Force navigation even on error
      window.location.href = '/login';
    }
  }

  /**
   * STEP 6: ACCOUNT SWITCH FLOW
   * Handles switching from one account to another
   */
  static async switchAccount(email, password) {
    try {
      // Get current user ID
      const previousUserId = this.getCurrentUserId();

      // Clear ALL storage (same as logout)
      this.clearAllStorage();

      // Login with new account
      const result = await this.login(email, password);

      if (result.success) {
        // Dispatch account switch event
        window.dispatchEvent(new CustomEvent('accountSwitched', {
          detail: {
            previousUserId,
            newUserId: result.user.id || result.user._id,
            newUser: result.user
          }
        }));

        return result;
      }

      return result;
    } catch (error) {
      this.clearAllStorage();
      return {
        success: false,
        error: error.message || 'Account switch failed'
      };
    }
  }

  /**
   * STEP 7: VERIFY SESSION
   * Checks if current session is valid
   */
  static async verifySession() {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        return { valid: false, reason: 'NO_TOKEN' };
      }

      const response = await axios.get('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      });

      // Verify user ID matches stored user
      const storedUser = this.getStoredUser();
      const responseUserId = response.data.id || response.data._id;
      const storedUserId = storedUser?.id || storedUser?._id;

      if (responseUserId !== storedUserId) {
        // User ID mismatch - possible account switch
        this.clearAllStorage();
        return { valid: false, reason: 'USER_ID_MISMATCH' };
      }

      return { 
        valid: true, 
        user: response.data 
      };
    } catch (error) {
      if (error.response?.status === 401) {
        this.clearAllStorage();
        return { valid: false, reason: 'INVALID_TOKEN' };
      }
      return { valid: false, reason: 'VERIFICATION_FAILED' };
    }
  }

  /**
   * STEP 8: GET STORED USER
   * Returns stored user data (for display only, not for auth)
   */
  static getStoredUser() {
    const userStr = localStorage.getItem('user');
    try {
      return userStr ? JSON.parse(userStr) : null;
    } catch {
      return null;
    }
  }

  /**
   * STEP 9: CHECK AUTHENTICATION STATUS
   * Checks if user is authenticated
   */
  static isAuthenticated() {
    const token = localStorage.getItem('token');
    const user = this.getStoredUser();
    return !!(token && user);
  }

  /**
   * STEP 10: GENERATE SESSION ID
   * Generates unique session identifier
   */
  static generateSessionId() {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * STEP 11: SYNC AXIOS DEFAULTS
   * Syncs axios default headers with current token
   */
  static syncAxiosDefaults() {
    const token = localStorage.getItem('token');
    const userId = this.getCurrentUserId();
    
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      if (userId) {
        axios.defaults.headers.common['X-User-Id'] = userId;
      }
    } else {
      delete axios.defaults.headers.common['Authorization'];
      delete axios.defaults.headers.common['X-User-Id'];
    }
  }
}

// STEP 12: AXIOS REQUEST INTERCEPTOR
// Always uses current token from localStorage (prevents stale tokens)
axios.interceptors.request.use(
  (config) => {
    // Always get the latest token from localStorage for each request
    const token = localStorage.getItem('token');
    const userId = SessionManager.getCurrentUserId();
    
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
      if (userId) {
        config.headers['X-User-Id'] = userId;
      }
    } else {
      delete config.headers.Authorization;
      delete config.headers['X-User-Id'];
    }
    
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// STEP 13: AXIOS RESPONSE INTERCEPTOR
// Handles authentication errors
axios.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      const errorCode = error.response?.data?.code;

      if (errorCode === 'ACCOUNT_NOT_FOUND' ||
          errorCode === 'ACCOUNT_INACTIVE' ||
          errorCode === 'TOKEN_EXPIRED' ||
          errorCode === 'INVALID_TOKEN') {
        // Clear session and redirect to login
        await SessionManager.logout();
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// STEP 14: INITIALIZE ON MODULE LOAD
// Sync axios defaults with localStorage
SessionManager.syncAxiosDefaults();

export default SessionManager;

