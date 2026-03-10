import axios from 'axios';

class AuthService {
  /**
   * Clear all storage mechanisms to ensure complete session isolation
   * This prevents data leakage between account switches
   */
  static clearAllStorage() {
    // Clear localStorage (except items that should persist across sessions)
    const keysToPreserve = []; // Add any keys that should persist if needed
    const allKeys = Object.keys(localStorage);
    allKeys.forEach(key => {
      if (!keysToPreserve.includes(key)) {
        localStorage.removeItem(key);
      }
    });

    // Clear sessionStorage completely
    sessionStorage.clear();

    // Clear any cookies (if any exist)
    if (document.cookie) {
      document.cookie.split(";").forEach((c) => {
        const eqPos = c.indexOf("=");
        const name = eqPos > -1 ? c.substr(0, eqPos).trim() : c.trim();
        if (name) {
          // Clear cookie by setting it to expire in the past
          document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
          document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;domain=${window.location.hostname}`;
        }
      });
    }

    // Clear axios defaults
    delete axios.defaults.headers.common['Authorization'];
  }

  /**
   * Get current user ID from stored user data
   */
  static getCurrentUserId() {
    const userStr = localStorage.getItem('user');
    if (!userStr) return null;
    try {
      const user = JSON.parse(userStr);
      return user.id || null;
    } catch {
      return null;
    }
  }

  /**
   * Sync axios defaults with the current token from localStorage
   * This ensures that axios always uses the most recent token
   */
  static syncAxiosDefaults() {
    const token = localStorage.getItem('token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    } else {
      delete axios.defaults.headers.common['Authorization'];
    }
  }

  /**
   * Set token in localStorage and sync axios defaults
   * Also dispatches a storage event to notify components of the change
   */
  static setToken(token) {
    // Get previous user ID to detect account switch
    const previousUserId = this.getCurrentUserId();
    
    localStorage.setItem('token', token);
    this.syncAxiosDefaults();
    
    // Dispatch custom event to notify components of token change
    window.dispatchEvent(new CustomEvent('authTokenChanged', { 
      detail: { previousUserId, newToken: token } 
    }));
  }

  static async login(email, password) {
    try {
      // IMPORTANT: Clear all previous session data before logging in
      // This ensures complete isolation between account switches
      this.clearAllStorage();

      const response = await axios.post('/api/auth/login', { email, password });

      if (response.data.token && response.data.user) {
        // Store only non-sensitive user data
        const { password, ...safeUserData } = response.data.user;
        localStorage.setItem('token', response.data.token);
        localStorage.setItem('user', JSON.stringify(safeUserData));

        // Sync axios defaults with the new token
        this.syncAxiosDefaults();

        // Dispatch event to notify components of account change
        window.dispatchEvent(new CustomEvent('userAccountChanged', { 
          detail: { userId: safeUserData.id, user: safeUserData } 
        }));

        return { success: true, user: safeUserData };
      }

      return {
        success: false,
        error: 'Invalid response from server'
      };
    } catch (error) {
      const errorMessage = error.response?.data?.message || 'An error occurred during login';
      const errorCode = error.response?.data?.code || 'LOGIN_ERROR';

      return {
        success: false,
        error: errorMessage,
        code: errorCode
      };
    }
  }

  static async logout(navigate = null) {
    // Clear ALL storage to ensure complete session cleanup
    this.clearAllStorage();

    // Dispatch event to notify components of logout
    window.dispatchEvent(new CustomEvent('userLoggedOut'));

    // Navigate to login page if navigate function is provided
    if (navigate && typeof navigate === 'function') {
      navigate('/login');
    } else {
      // Fallback: use window.location if navigate is not provided
      window.location.href = '/login';
    }
  }

  static async checkAuthStatus() {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        return { isAuthenticated: false };
      }

      const response = await axios.get('/api/auth/me');
      return {
        isAuthenticated: true,
        user: response.data
      };
    } catch (error) {
      if (error.response?.data?.code === 'ACCOUNT_NOT_FOUND' ||
        error.response?.data?.code === 'ACCOUNT_INACTIVE') {
        // Handle deleted or deactivated accounts
        this.logout();
        return {
          isAuthenticated: false,
          error: error.response.data.message,
          code: error.response.data.code
        };
      }

      return {
        isAuthenticated: false,
        error: 'Failed to verify authentication status'
      };
    }
  }

  static getStoredUser() {
    const userStr = localStorage.getItem('user');
    try {
      return userStr ? JSON.parse(userStr) : null;
    } catch {
      return null;
    }
  }

  static isAuthenticated() {
    return !!localStorage.getItem('token');
  }

  static async refreshSession() {
    try {
      const response = await axios.get('/api/auth/refresh-session');
      
      if (response.data.success && response.data.user) {
        // Update stored user data
        localStorage.setItem('user', JSON.stringify(response.data.user));
        
        // Dispatch event to notify components
        window.dispatchEvent(new CustomEvent('userSessionRefreshed', {
          detail: { user: response.data.user }
        }));
        
        return { success: true, user: response.data.user };
      }
      
      return { success: false };
    } catch (error) {
      console.error('Error refreshing session:', error);
      
      // If refresh fails due to auth error, logout
      if (error.response?.status === 401) {
        this.logout();
      }
      
      return { success: false, error: error.message };
    }
  }

  // Start periodic session refresh (every 30 seconds)
  static startSessionRefresh() {
    // Clear any existing interval
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
    }

    // Refresh session every 30 seconds to catch role changes
    this.refreshInterval = setInterval(async () => {
      if (this.isAuthenticated()) {
        await this.refreshSession();
      }
    }, 30000);
  }

  // Stop periodic session refresh
  static stopSessionRefresh() {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
      this.refreshInterval = null;
    }
  }
}

// Axios request interceptor to always use the current token from localStorage
// This prevents issues when switching accounts - each request will use the latest token
axios.interceptors.request.use(
  (config) => {
    // Always get the latest token from localStorage for each request
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else {
      delete config.headers.Authorization;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Axios response interceptor to handle auth errors
axios.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      const errorCode = error.response?.data?.code;

      if (errorCode === 'ACCOUNT_NOT_FOUND' ||
        errorCode === 'ACCOUNT_INACTIVE' ||
        errorCode === 'TOKEN_EXPIRED') {
        // Clear auth state and redirect to login
        await AuthService.logout();
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// Initialize axios defaults on module load to sync with localStorage
AuthService.syncAxiosDefaults();

export default AuthService;