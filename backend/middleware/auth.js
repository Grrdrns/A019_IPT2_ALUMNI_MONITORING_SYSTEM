const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { hasPermission, getPermission } = require('../config/accessControl');

/**
 * Authentication middleware that verifies JWT tokens and checks user account status
 */
const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({
        message: 'Authentication required',
        code: 'NO_TOKEN'
      });
    }

    try {
      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');

      // Find user and check if they still exist and are active
      const user = await User.findById(decoded.id).select('-password');

      if (!user) {
        return res.status(401).json({
          message: 'Account not found',
          code: 'ACCOUNT_NOT_FOUND'
        });
      }

      if (!user.isActive) {
        return res.status(401).json({
          message: 'Account has been deactivated',
          code: 'ACCOUNT_INACTIVE'
        });
      }

      // Attach user to request object
      req.user = user;
      next();
    } catch (err) {
      if (err.name === 'JsonWebTokenError') {
        return res.status(401).json({
          message: 'Invalid authentication token',
          code: 'INVALID_TOKEN'
        });
      }
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
          message: 'Authentication token has expired',
          code: 'TOKEN_EXPIRED'
        });
      }
      throw err;
    }
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({
      message: 'Authentication failed',
      code: 'AUTH_ERROR'
    });
  }
};

/**
 * Role-based authentication middleware
 * Always fetches fresh user data from database to ensure latest role/permissions
 * @param {string[]} roles - Array of allowed roles (supports backward compatibility)
 */
const authorize = (roles) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        message: 'Authentication required',
        code: 'NO_AUTH'
      });
    }

    // Fetch fresh user data from database to get latest role
    const user = await User.findById(req.user._id).select('role roles permissions isActive');
    
    if (!user) {
      return res.status(401).json({
        message: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        message: 'Account has been deactivated',
        code: 'ACCOUNT_INACTIVE'
      });
    }

    // Map old roles to new roles for backward compatibility
    const roleMap = {
      'admin': 'aru',
      'course-coordinator': 'acc',
      'moderator': 'aru'
    };
    
    // Normalize user role
    const normalizedUserRole = roleMap[user.role] || user.role;
    
    // Check both roles array and role field
    const userRoles = user.roles || [];
    const hasPermission = roles.some(role => {
      const normalizedRole = roleMap[role] || role;
      return userRoles.includes(role) || 
             userRoles.includes(normalizedRole) ||
             user.role === role || 
             normalizedUserRole === role ||
             normalizedUserRole === normalizedRole;
    });

    if (!hasPermission) {
      return res.status(403).json({
        message: 'You do not have permission to access this resource',
        code: 'INSUFFICIENT_PERMISSIONS',
        required: roles,
        userRole: user.role
      });
    }

    // Update req.user with fresh data
    req.user = user;
    next();
  };
};

/**
 * Permission-based authorization middleware using AccessControl
 * @param {string} action - Action (create, read, update, delete)
 * @param {string} resource - Resource name
 * @param {string} ownership - 'own' or 'any' (default: 'any')
 */
const requirePermission = (action, resource, ownership = 'any') => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        message: 'Authentication required',
        code: 'NO_AUTH'
      });
    }

    // Refresh user from database to get latest role
    const user = await User.findById(req.user._id).select('role roles permissions isActive');
    
    if (!user) {
      return res.status(401).json({
        message: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        message: 'Account has been deactivated',
        code: 'ACCOUNT_INACTIVE'
      });
    }

    // Check permission using AccessControl
    let permission = getPermission(user.role, action, resource, ownership);

    // If AccessControl doesn't grant permission, check for custom permissions
    if (!permission.granted && user.permissions && user.permissions.length > 0) {
      const permissionString = `${resource}.${action}`;
      const hasCustomPermission = user.permissions.includes(permissionString);
      
      if (hasCustomPermission) {
        permission = { granted: true, attribute: '*' };
      }
    }

    if (!permission.granted) {
      console.error('Permission denied:', {
        userRole: user.role,
        action,
        resource,
        ownership,
        permission,
        customPermissions: user.permissions
      });
      return res.status(403).json({
        message: 'Insufficient permissions',
        code: 'INSUFFICIENT_PERMISSIONS',
        required: { action, resource, ownership },
        userRole: user.role,
        userRoles: user.roles
      });
    }

    // Attach permission object to request
    req.permission = permission;
    // Update req.user with latest data
    req.user = user;
    next();
  };
};

/**
 * Check if user can manage other users (ARU only)
 */
const canManageUsers = async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      message: 'Authentication required',
      code: 'NO_AUTH'
    });
  }

  // Fetch fresh user data
  const user = await User.findById(req.user._id).select('role roles permissions isActive');
  
  if (!user) {
    return res.status(401).json({
      message: 'User not found',
      code: 'USER_NOT_FOUND'
    });
  }

  if (!user.isActive) {
    return res.status(401).json({
      message: 'Account has been deactivated',
      code: 'ACCOUNT_INACTIVE'
    });
  }

  // Map old roles for backward compatibility
  const roleMap = {
    'admin': 'aru',
    'course-coordinator': 'acc',
    'moderator': 'aru'
  };
  const normalizedRole = roleMap[user.role] || user.role;

  // Check if user is ARU (or admin for backward compatibility)
  if (normalizedRole !== 'aru' && user.role !== 'aru' && user.role !== 'admin') {
    return res.status(403).json({
      message: 'Only ARU can manage users',
      code: 'MANAGE_USERS_DENIED'
    });
  }

  // Check permissions if available
  if (user.permissions && !user.permissions.includes('manage_users')) {
    return res.status(403).json({
      message: 'Insufficient permissions to manage users',
      code: 'MANAGE_USERS_DENIED'
    });
  }

  req.user = user;
  next();
};

module.exports = { auth, authorize, requirePermission, canManageUsers };
