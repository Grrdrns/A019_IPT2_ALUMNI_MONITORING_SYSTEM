/**
 * AccessControl Configuration
 * 
 * This module uses the 'accesscontrol' npm package for Role-Based Access Control (RBAC).
 * Package: https://www.npmjs.com/package/accesscontrol
 * 
 * It defines permissions for three main roles:
 * - ARU (Administrator): Full access to all resources
 * - ACC (Course Coordinator): Limited access to assigned course resources
 * - Alumni: Access only to own resources
 * 
 * Backward compatibility is maintained for legacy roles:
 * - 'admin' extends 'aru'
 * - 'course-coordinator' extends 'acc'
 * - 'moderator' extends 'aru'
 */

const AccessControl = require('accesscontrol');

// Initialize AccessControl instance
const ac = new AccessControl();

// Define roles and permissions
// ARU (Administrator) - Full access
ac.grant('aru')
  // Own profile
  .readOwn('profile')
  .updateOwn('profile')
  // User management
  .createAny('user')
  .readAny('user')
  .updateAny('user')
  .deleteAny('user')
  // Role management
  .updateAny('role')
  // Alumni management
  .readAny('alumni')
  .updateAny('alumni')
  .deleteAny('alumni')
  // Document management
  .readAny('document')
  .createAny('document')
  .updateAny('document')
  .deleteAny('document')
  // Course management
  .readAny('course')
  .createAny('course')
  .updateAny('course')
  .deleteAny('course')
  // Analytics
  .readAny('analytics')
  // Course coordinator management
  .readAny('courseCoordinator')
  .createAny('courseCoordinator')
  .updateAny('courseCoordinator')
  .deleteAny('courseCoordinator')
  // Notifications
  .readAny('notification')
  .createAny('notification')
  .updateAny('notification')
  .deleteAny('notification');

// ACC (Course Coordinator) - Limited to assigned course
ac.grant('acc')
  // Own profile
  .readOwn('profile')
  .updateOwn('profile')
  // Assigned alumni (from their course)
  .readAny('alumni')
  .updateAny('alumni')
  // Documents for assigned alumni
  .readAny('document')
  .updateAny('document')
  // Own notifications
  .readOwn('notification')
  .updateOwn('notification');

// Alumni - Limited to own data
ac.grant('alumni')
  // Own profile
  .readOwn('profile')
  .updateOwn('profile')
  // Own document requests
  .createOwn('documentRequest')
  .readOwn('documentRequest')
  .updateOwn('documentRequest')
  // Own notifications
  .readOwn('notification')
  .updateOwn('notification');

// Backward compatibility: Map old roles to new roles
ac.grant('admin').extend('aru');
ac.grant('course-coordinator').extend('acc');
ac.grant('moderator').extend('aru');

/**
 * Get permission for a user action
 * @param {string} role - User role
 * @param {string} action - Action (create, read, update, delete)
 * @param {string} resource - Resource name
 * @param {string} ownership - 'own' or 'any' (default: 'any')
 * @returns {Object} Permission object with granted boolean
 */
const getPermission = (role, action, resource, ownership = 'any') => {
  try {
    // Map old roles to new roles for backward compatibility
    const roleMap = {
      'admin': 'aru',
      'course-coordinator': 'acc',
      'moderator': 'aru'
    };
    
    const normalizedRole = roleMap[role] || role;
    
    if (ownership === 'own') {
      return ac.can(normalizedRole)[action + 'Own'](resource);
    } else {
      return ac.can(normalizedRole)[action + 'Any'](resource);
    }
  } catch (error) {
    console.error('Error getting permission:', error);
    return { granted: false };
  }
};

/**
 * Check if user has permission for an action
 * @param {string} role - User role
 * @param {string} action - Action (create, read, update, delete)
 * @param {string} resource - Resource name
 * @param {string} ownership - 'own' or 'any' (default: 'any')
 * @returns {boolean} True if permission granted
 */
const hasPermission = (role, action, resource, ownership = 'any') => {
  const permission = getPermission(role, action, resource, ownership);
  return permission.granted;
};

/**
 * Express middleware factory for permission checking
 * @param {string} action - Action (create, read, update, delete)
 * @param {string} resource - Resource name
 * @param {string} ownership - 'own' or 'any' (default: 'any')
 * @returns {Function} Express middleware
 */
const requirePermission = (action, resource, ownership = 'any') => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        message: 'Authentication required',
        code: 'NO_AUTH'
      });
    }

    const userRole = req.user.role;
    const permission = getPermission(userRole, action, resource, ownership);

    if (!permission.granted) {
      return res.status(403).json({
        message: 'Insufficient permissions',
        code: 'INSUFFICIENT_PERMISSIONS',
        required: { action, resource, ownership },
        userRole
      });
    }

    // Attach permission object to request for use in route handlers
    req.permission = permission;
    next();
  };
};

/**
 * Get all permissions for a role
 * @param {string} role - User role
 * @returns {Object} All permissions for the role
 */
const getRolePermissions = (role) => {
  const roleMap = {
    'admin': 'aru',
    'course-coordinator': 'acc',
    'moderator': 'aru'
  };
  
  const normalizedRole = roleMap[role] || role;
  const grants = ac.getGrants();
  return grants[normalizedRole] || {};
};

/**
 * Get all resources in the system
 * Filters out internal resources (those starting with '$') used by accesscontrol library
 * @returns {string[]} Array of resource names
 */
const getResourcesList = () => {
  const grants = ac.getGrants();
  const resources = new Set();
  
  // Extract all resources from all roles
  Object.values(grants).forEach(roleGrants => {
    Object.keys(roleGrants).forEach(resource => {
      // Filter out internal resources (e.g., '$extend' used for role inheritance)
      if (!resource.startsWith('$')) {
        resources.add(resource);
      }
    });
  });
  
  return Array.from(resources).sort();
};

/**
 * Get structured permissions for all roles
 * @returns {Object} Permissions organized by role and resource
 */
const getAllRolePermissions = () => {
  const roles = ['aru', 'acc', 'alumni'];
  const actions = ['create', 'read', 'update', 'delete'];
  const resources = getResourcesList();
  const permissions = {};
  
  roles.forEach(role => {
    permissions[role] = {};
    
    resources.forEach(resource => {
      permissions[role][resource] = {};
      
      actions.forEach(action => {
        // Check both 'any' and 'own' ownership
        const anyPermission = getPermission(role, action, resource, 'any');
        const ownPermission = getPermission(role, action, resource, 'own');
        
        // Permission is granted if either 'any' or 'own' is granted
        permissions[role][resource][action] = anyPermission.granted || ownPermission.granted;
        
        // Also store ownership type for reference
        if (anyPermission.granted) {
          permissions[role][resource][`${action}_ownership`] = 'any';
        } else if (ownPermission.granted) {
          permissions[role][resource][`${action}_ownership`] = 'own';
        }
      });
    });
  });
  
  return permissions;
};

/**
 * Get structured permissions for a specific role
 * @param {string} role - User role
 * @returns {Object} Permissions for the role organized by resource
 */
const getRolePermissionsStructured = (role) => {
  const roleMap = {
    'admin': 'aru',
    'course-coordinator': 'acc',
    'moderator': 'aru'
  };
  
  const normalizedRole = roleMap[role] || role;
  const actions = ['create', 'read', 'update', 'delete'];
  const resources = getResourcesList();
  const permissions = {};
  
  resources.forEach(resource => {
    permissions[resource] = {};
    
    actions.forEach(action => {
      // Check both 'any' and 'own' ownership
      const anyPermission = getPermission(normalizedRole, action, resource, 'any');
      const ownPermission = getPermission(normalizedRole, action, resource, 'own');
      
      // Permission is granted if either 'any' or 'own' is granted
      permissions[resource][action] = anyPermission.granted || ownPermission.granted;
      
      // Also store ownership type for reference
      if (anyPermission.granted) {
        permissions[resource][`${action}_ownership`] = 'any';
      } else if (ownPermission.granted) {
        permissions[resource][`${action}_ownership`] = 'own';
      }
    });
  });
  
  return permissions;
};

module.exports = {
  ac,
  getPermission,
  hasPermission,
  requirePermission,
  getRolePermissions,
  getResourcesList,
  getAllRolePermissions,
  getRolePermissionsStructured
};

