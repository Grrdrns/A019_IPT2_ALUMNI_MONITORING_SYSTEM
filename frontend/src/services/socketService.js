import { io } from 'socket.io-client';

class SocketService {
  constructor() {
    this.socket = null;
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.listeners = new Map();
  }

  /**
   * Get the Socket.io server URL
   */
  getServerUrl() {
    // Use the same base URL as API calls
    const isProduction = import.meta.env.PROD;
    if (isProduction) {
      return window.location.origin;
    }
    return 'http://localhost:5000';
  }

  /**
   * Connect to Socket.io server with authentication
   */
  connect() {
    // Don't connect if already connected
    if (this.socket?.connected) {
      console.log('Socket.io already connected');
      return;
    }

    // Get authentication token
    const token = localStorage.getItem('token');
    if (!token) {
      console.warn('No authentication token found. Socket.io connection skipped.');
      return;
    }

    // Disconnect existing socket if any
    if (this.socket) {
      this.disconnect();
    }

    const serverUrl = this.getServerUrl();

    try {
      // Create socket connection with authentication
      this.socket = io(serverUrl, {
        auth: {
          token: token
        },
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        reconnectionAttempts: this.maxReconnectAttempts,
        transports: ['websocket', 'polling']
      });

      // Connection event handlers
      this.socket.on('connect', () => {
        console.log('Socket.io connected');
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.emit('connected');
      });

      this.socket.on('disconnect', (reason) => {
        console.log('Socket.io disconnected:', reason);
        this.isConnected = false;
        this.emit('disconnected', reason);
      });

      this.socket.on('connect_error', (error) => {
        console.error('Socket.io connection error:', error.message);
        this.reconnectAttempts++;
        
        // If authentication failed, don't try to reconnect
        if (error.message.includes('Authentication')) {
          console.error('Authentication failed. Stopping reconnection attempts.');
          this.socket.disconnect();
          this.emit('auth_error', error);
        } else {
          this.emit('connect_error', error);
        }
      });

      this.socket.on('reconnect', (attemptNumber) => {
        console.log('Socket.io reconnected after', attemptNumber, 'attempts');
        this.reconnectAttempts = 0;
        this.emit('reconnected', attemptNumber);
      });

      this.socket.on('reconnect_error', (error) => {
        console.error('Socket.io reconnection error:', error);
        this.emit('reconnect_error', error);
      });

      this.socket.on('reconnect_failed', () => {
        console.error('Socket.io reconnection failed after maximum attempts');
        this.emit('reconnect_failed');
      });

    } catch (error) {
      console.error('Error creating Socket.io connection:', error);
    }
  }

  /**
   * Disconnect from Socket.io server
   */
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnected = false;
      this.listeners.clear();
    }
  }

  /**
   * Reconnect to Socket.io server
   */
  reconnect() {
    this.disconnect();
    this.connect();
  }

  /**
   * Listen to a Socket.io event
   * @param {string} event - Event name
   * @param {Function} callback - Callback function
   */
  on(event, callback) {
    if (!this.socket) {
      console.warn('Socket.io not connected. Call connect() first.');
      return;
    }

    // Store listener for cleanup
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(callback);

    this.socket.on(event, callback);
  }

  /**
   * Remove event listener
   * @param {string} event - Event name
   * @param {Function} callback - Callback function (optional)
   */
  off(event, callback) {
    if (!this.socket) {
      return;
    }

    if (callback) {
      this.socket.off(event, callback);
      const listeners = this.listeners.get(event);
      if (listeners) {
        const index = listeners.indexOf(callback);
        if (index > -1) {
          listeners.splice(index, 1);
        }
      }
    } else {
      // Remove all listeners for this event
      this.socket.off(event);
      this.listeners.delete(event);
    }
  }

  /**
   * Emit a custom event (for internal use)
   * @param {string} event - Event name
   * @param {*} data - Data to emit
   */
  emit(event, data) {
    // This is for internal events, not Socket.io events
    const listeners = this.listeners.get(event);
    if (listeners) {
      listeners.forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error('Error in event listener:', error);
        }
      });
    }
  }

  /**
   * Get the Socket.io instance
   */
  getSocket() {
    return this.socket;
  }

  /**
   * Check if socket is connected
   */
  getIsConnected() {
    return this.isConnected && this.socket?.connected;
  }
}

// Create a singleton instance
const socketService = new SocketService();

export default socketService;

