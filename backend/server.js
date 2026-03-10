const express = require('express');
const http = require('http');
const cors = require('cors');
const path = require('path');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('./models/User');

// Suppress deprecation warnings from dependencies (e.g., util._extend)
process.removeAllListeners('warning');
process.on('warning', (warning) => {
  // Only suppress specific deprecation warnings from dependencies
  if (warning.name === 'DeprecationWarning' && warning.message.includes('util._extend')) {
    return; // Suppress this specific warning
  }
  // Show other warnings
  console.warn(warning.name, warning.message);
});

// Load environment variables from backend/.env
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = express();
const server = http.createServer(app);

// middleware
app.use(cors({
  // Allow a production frontend URL via FRONTEND_URL, otherwise default to the Vite dev server in development
  origin: process.env.NODE_ENV === 'production' ? (process.env.FRONTEND_URL || 'https://your-production-domain') : 'http://localhost:5173',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded files (images, documents, etc.)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// static files (only in production)
if (process.env.NODE_ENV === 'production') {
  // Vite outputs the production build to ../frontend/dist by default
  app.use(express.static(path.join(__dirname, '..', 'frontend', 'dist')));
}

// Connect to database
const connectDB = require('./config/db');

// Wrap server startup in async function to properly handle database connection
const startServer = async () => {
  try {
    await connectDB();

    // routes
    app.use('/api/auth', require('./routes/auth'));
    app.use('/api/alumni', require('./routes/alumni'));

    // ARU / admin-style routes and user management
    app.use('/api/admin', require('./routes/admin'));
    app.use('/api/user-management', require('./routes/userManagement'));
    app.use('/api/aru', require('./routes/aru'));

    // Geocoding proxy (Nominatim)
    // app.use('/api/geocode', require('./routes/geocode'));

    // ACC (Course Coordinator) routes
    app.use('/api/course-coordinator', require('./routes/courseCoordinator'));
    app.use('/api/acc', require('./routes/acc'));

    // serve react app (only in production)
    if (process.env.NODE_ENV === 'production') {
      app.get('*', (req, res) => {
        res.sendFile(path.join(__dirname, '..', 'frontend', 'dist', 'index.html'));
      });
    } else {
      // In development, just return a message directing to the dev server
      // Only handle non-API routes
      app.get('*', (req, res) => {
        // Skip API routes
        if (req.path.startsWith('/api/')) {
          return res.status(404).json({ message: 'API endpoint not found' });
        }

        res.json({
          message: 'Backend API is running. Frontend is available at http://localhost:5173',
          api_endpoints: {
            auth: '/api/auth',
            alumni: '/api/alumni',
            admin: '/api/admin',
            courseCoordinator: '/api/course-coordinator'
          }
        });
      });
    }

    const PORT = process.env.PORT || 5000;

    // Initialize Socket.io with CORS configuration
    const io = new Server(server, {
      cors: {
        origin: process.env.NODE_ENV === 'production'
          ? (process.env.FRONTEND_URL || 'https://your-production-domain')
          : 'http://localhost:5173',
        methods: ['GET', 'POST'],
        credentials: true
      }
    });

    // Socket.io authentication middleware
    io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token;

        if (!token) {
          return next(new Error('Authentication error: No token provided'));
        }

        // Verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');

        // Find user and verify they exist and are active
        const user = await User.findById(decoded.id).select('-password');

        if (!user) {
          return next(new Error('Authentication error: User not found'));
        }

        if (!user.isActive) {
          return next(new Error('Authentication error: Account is inactive'));
        }

        // Attach user info to socket
        socket.userId = user._id.toString();
        socket.userRole = user.role;
        next();
      } catch (err) {
        if (err.name === 'JsonWebTokenError') {
          return next(new Error('Authentication error: Invalid token'));
        }
        if (err.name === 'TokenExpiredError') {
          return next(new Error('Authentication error: Token expired'));
        }
        return next(new Error('Authentication error: ' + err.message));
      }
    });

    // Socket.io connection handler
    io.on('connection', (socket) => {
      console.log(`User connected: ${socket.userId} (${socket.userRole})`);

      // Join user-specific room for private notifications
      socket.join(`user:${socket.userId}`);

      // Handle joining alumni record room for lock notifications
      socket.on('joinAlumniRoom', (alumniId) => {
        const room = `alumni:${alumniId}`;
        socket.join(room);
        console.log(`User ${socket.userId} joined room ${room}`);
      });

      // Handle leaving alumni record room
      socket.on('leaveAlumniRoom', (alumniId) => {
        const room = `alumni:${alumniId}`;
        socket.leave(room);
        console.log(`User ${socket.userId} left room ${room}`);
      });

      // Handle disconnection
      socket.on('disconnect', () => {
        console.log(`User disconnected: ${socket.userId}`);
      });

      // Handle errors
      socket.on('error', (error) => {
        console.error(`Socket error for user ${socket.userId}:`, error);
      });
    });

    // Make io available globally for notification service
    global.io = io;

    // Start lock cleanup job: Auto-release locks with no heartbeat for 30+ seconds
    const Lock = require('./models/Lock');
    const lockCleanupInterval = setInterval(async () => {
      try {
        const now = new Date();
        const heartbeatTimeout = 30000; // 30 seconds in milliseconds
        const staleThreshold = new Date(now.getTime() - heartbeatTimeout);

        // Find locks that haven't received a heartbeat in 30+ seconds
        const staleLocks = await Lock.find({
          lastHeartbeat: { $lt: staleThreshold },
          expiresAt: { $gt: now } // Only active locks
        });

        if (staleLocks.length > 0) {
          console.log(`Auto-releasing ${staleLocks.length} stale lock(s) due to inactivity`);

          // Emit lock release notifications for each stale lock
          staleLocks.forEach(async (lock) => {
            if (global.io) {
              global.io.to(`alumni:${lock.resourceId}`).emit('lockReleased', {
                alumniId: lock.resourceId.toString(),
                message: 'Lock automatically released due to inactivity',
                reason: 'inactivity'
              });
            }
          });

          // Delete stale locks
          await Lock.deleteMany({
            _id: { $in: staleLocks.map(l => l._id) }
          });
        }
      } catch (error) {
        console.error('Error in lock cleanup job:', error);
      }
    }, 10000); // Run every 10 seconds

    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      console.log(`Socket.io server initialized`);
      console.log(`Lock cleanup job started (checks every 10 seconds)`);
    });

    // Cleanup on server shutdown
    process.on('SIGTERM', () => {
      clearInterval(lockCleanupInterval);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();
