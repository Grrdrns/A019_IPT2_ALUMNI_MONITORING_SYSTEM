const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Alumni = require('../models/Alumni');
const Course = require('../models/Course');
const ActivityLog = require('../models/ActivityLog');
// Using AccessControl via requirePermission middleware
// AccessControl package: https://www.npmjs.com/package/accesscontrol
const { auth, requirePermission } = require('../middleware/auth');
const { getAllRolePermissions, getResourcesList, getRolePermissionsStructured } = require('../config/accessControl');
const validateObjectId = require('../middleware/validateId');

const router = express.Router();

/**
 * Get all users with pagination and filtering
 * ARU only - Protected by AccessControl (accesscontrol npm package)
 * Requires: 'read' permission on 'user' resource
 */
router.get('/users', auth, requirePermission('read', 'user'), async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search = '',
      roleFilter = 'all',
      statusFilter = 'all',
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Build query
    let query = {};

    // Role filter - support both new and old role names
    if (roleFilter !== 'all') {
      // Map filter to support both old and new role names
      const roleMap = {
        'aru': ['aru', 'admin'],
        'acc': ['acc', 'course-coordinator'],
        'alumni': ['alumni']
      };
      const rolesToMatch = roleMap[roleFilter] || [roleFilter];
      query.role = { $in: rolesToMatch };
    }

    // Status filter
    if (statusFilter === 'active') {
      query.isActive = true;
    } else if (statusFilter === 'inactive') {
      query.isActive = false;
    }

    // Search filter
    if (search) {
      const searchRegex = { $regex: search, $options: 'i' };
      query.$or = [
        { email: searchRegex },
        { firstName: searchRegex },
        { lastName: searchRegex }
      ];
    }

    // Sorting
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Execute query
    const users = await User.find(query)
      .select('-password -resetPasswordToken -resetPasswordExpires')
      .populate('course', 'courseName collegeName')
      .populate('courses', 'courseName collegeName')
      .populate('roleModifiedBy', 'email firstName lastName')
      .sort(sort)
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await User.countDocuments(query);

    // Get additional info for each user
    const usersWithDetails = await Promise.all(
      users.map(async (user) => {
        const userObj = user.toObject();
        
        // Get alumni profile if exists
        if (user.role === 'alumni' || user.role === 'acc' || user.role === 'course-coordinator') {
          const alumni = await Alumni.findOne({ userId: user._id })
            .populate('course', 'courseName collegeName');
          if (alumni) {
            userObj.alumniProfile = {
              id: alumni._id,
              firstName: alumni.personalInfo?.firstName,
              lastName: alumni.personalInfo?.lastName,
              studentId: alumni.academicInfo?.studentId,
              course: alumni.course ? {
                courseName: alumni.course.courseName,
                collegeName: alumni.course.collegeName
              } : null
            };
          }
        }

        return userObj;
      })
    );

    res.json({
      success: true,
      users: usersWithDetails,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / parseInt(limit)),
        limit: parseInt(limit)
      }
    });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({
      message: 'Failed to fetch users',
      error: error.message
    });
  }
});

/**
 * Get single user details
 * ARU only - Protected by AccessControl (accesscontrol npm package)
 * Requires: 'read' permission on 'user' resource
 */
router.get('/users/:id', auth, requirePermission('read', 'user'), validateObjectId('id'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select('-password -resetPasswordToken -resetPasswordExpires')
      .populate('course', 'courseName collegeName level')
      .populate('courses', 'courseName collegeName level')
      .populate('roleModifiedBy', 'email firstName lastName');

    if (!user) {
      return res.status(404).json({
        message: 'User not found',
        error: 'USER_NOT_FOUND'
      });
    }

    // Get alumni profile if exists
    let alumniProfile = null;
    if (user.role === 'alumni' || user.role === 'acc' || user.role === 'course-coordinator') {
      const alumni = await Alumni.findOne({ userId: user._id });
      if (alumni) {
        alumniProfile = {
          id: alumni._id,
          personalInfo: alumni.personalInfo,
          academicInfo: alumni.academicInfo
        };
      }
    }

    res.json({
      success: true,
      user: {
        ...user.toObject(),
        alumniProfile
      }
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      message: 'Failed to fetch user',
      error: error.message
    });
  }
});

/**
 * Update user role and access level
 * ARU only - Protected by AccessControl (accesscontrol npm package)
 * Requires: 'update' permission on 'role' resource
 */
router.put('/users/:id/role', [
  auth,
  requirePermission('update', 'role'),
  validateObjectId('id'),
  body('role').isIn(['aru', 'acc', 'alumni', 'course-coordinator']).withMessage('Invalid role'),
  body('courseId').optional().isMongoId().withMessage('Invalid course ID'),
  body('courseIds').optional().isArray().withMessage('courseIds must be an array'),
  body('courseIds.*').optional().isMongoId().withMessage('Each courseId must be a valid MongoDB ObjectId'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { role, courseId, courseIds } = req.body;
    const modifiedBy = req.user._id;

    // Find user
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        message: 'User not found',
        error: 'USER_NOT_FOUND'
      });
    }

    // Prevent ARU from changing their own role
    if (id === modifiedBy.toString()) {
      return res.status(400).json({
        message: 'You cannot change your own role',
        error: 'SELF_ROLE_CHANGE_DENIED'
      });
    }

    const oldRole = user.role;
    const oldCourseId = user.course;
    const oldCourseIds = user.courses || [];

    // Determine which courses to assign
    let coursesToAssign = [];
    if (courseIds && Array.isArray(courseIds) && courseIds.length > 0) {
      coursesToAssign = courseIds;
    } else if (courseId) {
      coursesToAssign = [courseId];
    }

    // Validate course assignment for ACC and course-coordinator roles
    if (role === 'acc' || role === 'course-coordinator') {
      if (coursesToAssign.length === 0) {
        return res.status(400).json({
          message: `Course ID is required for ${role === 'acc' ? 'ACC' : 'Course Coordinator'} role`,
          error: 'COURSE_REQUIRED'
        });
      }

      // Validate all courses exist
      const courses = await Course.find({ _id: { $in: coursesToAssign } });
      if (courses.length !== coursesToAssign.length) {
        return res.status(404).json({
          message: 'One or more courses not found',
          error: 'COURSE_NOT_FOUND'
        });
      }

      // Validate that all courses belong to the same collegeName (for multiple courses)
      if (courses.length > 1) {
        const collegeNames = [...new Set(courses.map(c => c.collegeName))];
        if (collegeNames.length > 1) {
          return res.status(400).json({
            message: 'All courses must belong to the same college/department',
            error: 'INVALID_COURSE_COMBINATION'
          });
        }
      }
    }

    // Update user role
    user.role = role;
    user.roles = [role]; // Sync roles array
    user.roleModifiedBy = modifiedBy;
    user.roleModifiedAt = new Date();

    // Update course assignment
    if (role === 'acc' || role === 'course-coordinator') {
      user.course = coursesToAssign[0]; // Set first course for backward compatibility
      user.courses = coursesToAssign; // Set courses array
    } else {
      // Clear course assignment if not ACC or course-coordinator
      user.course = null;
      user.courses = [];
    }

    // Permissions will be auto-updated by pre-save hook
    await user.save();

    // Log activity
    try {
      // Find alumni record if exists for logging
      const alumni = await Alumni.findOne({ userId: user._id });
      const alumniId = alumni ? alumni._id : null;

      await ActivityLog.create({
        alumniId: alumniId || user._id, // Use user ID as fallback if no alumni record
        userId: modifiedBy,
        action: 'role_changed',
        description: `Changed user role from ${oldRole} to ${role}`,
        details: `User ${user.email} role changed from ${oldRole} to ${role}`,
        metadata: {
          targetUserId: user._id,
          targetUserEmail: user.email,
          oldRole,
          newRole: role,
          oldCourseId: oldCourseId ? oldCourseId.toString() : null,
          newCourseId: coursesToAssign.length > 0 ? coursesToAssign[0].toString() : null,
          oldCourseIds: oldCourseIds.map(id => id.toString()),
          newCourseIds: coursesToAssign.map(id => id.toString())
        }
      });
    } catch (logError) {
      console.error('Error logging role change:', logError);
      // Don't fail the request if logging fails
    }

    // Get updated user with populated fields
    const updatedUser = await User.findById(id)
      .select('-password -resetPasswordToken -resetPasswordExpires')
      .populate('course', 'courseName collegeName level')
      .populate('courses', 'courseName collegeName level')
      .populate('roleModifiedBy', 'email firstName lastName');

    res.json({
      success: true,
      message: `User role updated from ${oldRole} to ${role}`,
      user: updatedUser,
      changes: {
        role: { from: oldRole, to: role },
        course: { from: oldCourseId ? oldCourseId.toString() : null, to: coursesToAssign.length > 0 ? coursesToAssign[0].toString() : null },
        courses: { from: oldCourseIds.map(id => id.toString()), to: coursesToAssign.map(id => id.toString()) }
      }
    });
  } catch (error) {
    console.error('Update user role error:', error);
    res.status(500).json({
      message: 'Failed to update user role',
      error: error.message
    });
  }
});

/**
 * Update user status (active/inactive)
 * ARU only - Protected by AccessControl (accesscontrol npm package)
 * Requires: 'update' permission on 'user' resource
 */
router.put('/users/:id/status', [
  auth,
  requirePermission('update', 'user'),
  validateObjectId('id'),
  body('isActive').isBoolean(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { isActive } = req.body;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        message: 'User not found',
        error: 'USER_NOT_FOUND'
      });
    }

    user.isActive = isActive;
    await user.save();

    res.json({
      success: true,
      message: `User ${isActive ? 'activated' : 'deactivated'} successfully`,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        isActive: user.isActive
      }
    });
  } catch (error) {
    console.error('Update user status error:', error);
    res.status(500).json({
      message: 'Failed to update user status',
      error: error.message
    });
  }
});

/**
 * Get user role change history
 * ARU only - Protected by AccessControl (accesscontrol npm package)
 * Requires: 'read' permission on 'user' resource
 */
router.get('/users/:id/role-history', auth, requirePermission('read', 'user'), validateObjectId('id'), async (req, res) => {
  try {
    const logs = await ActivityLog.find({
      action: 'role_changed',
      'metadata.targetUserId': req.params.id
    })
      .populate('userId', 'email firstName lastName')
      .sort({ timestamp: -1 })
      .limit(50);

    res.json({
      success: true,
      history: logs
    });
  } catch (error) {
    console.error('Get role history error:', error);
    res.status(500).json({
      message: 'Failed to fetch role history',
      error: error.message
    });
  }
});

/**
 * Get all permissions for all roles
 * ARU only - Protected by AccessControl (accesscontrol npm package)
 * Requires: 'read' permission on 'user' resource
 */
router.get('/permissions', auth, requirePermission('read', 'user'), async (req, res) => {
  try {
    const permissions = getAllRolePermissions();
    const resources = getResourcesList();
    const actions = ['create', 'read', 'update', 'delete'];

    res.json({
      success: true,
      permissions,
      resources,
      actions
    });
  } catch (error) {
    console.error('Get permissions error:', error);
    res.status(500).json({
      message: 'Failed to fetch permissions',
      error: error.message
    });
  }
});

/**
 * Get permissions for a specific role
 * ARU only - Protected by AccessControl (accesscontrol npm package)
 * Requires: 'read' permission on 'user' resource
 */
router.get('/permissions/:role', auth, requirePermission('read', 'user'), async (req, res) => {
  try {
    const { role } = req.params;
    
    // Validate role
    const validRoles = ['aru', 'acc', 'alumni', 'admin', 'course-coordinator', 'moderator'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        message: 'Invalid role',
        error: 'INVALID_ROLE',
        validRoles
      });
    }

    const permissions = getRolePermissionsStructured(role);
    const resources = getResourcesList();
    const actions = ['create', 'read', 'update', 'delete'];

    res.json({
      success: true,
      role,
      permissions,
      resources,
      actions
    });
  } catch (error) {
    console.error('Get role permissions error:', error);
    res.status(500).json({
      message: 'Failed to fetch role permissions',
      error: error.message
    });
  }
});

/**
 * Update user permissions
 * ARU only - Protected by AccessControl (accesscontrol npm package)
 * Requires: 'update' permission on 'user' resource
 */
router.put('/users/:id/permissions', [
  auth,
  requirePermission('update', 'user'),
  validateObjectId('id'),
  body('permissions').isArray().withMessage('Permissions must be an array'),
  body('permissions.*').isString().withMessage('Each permission must be a string'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { permissions } = req.body;
    const modifiedBy = req.user._id;

    // Find user
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        message: 'User not found',
        error: 'USER_NOT_FOUND'
      });
    }

    // Prevent ARU from changing their own permissions
    if (id === modifiedBy.toString()) {
      return res.status(400).json({
        message: 'You cannot change your own permissions',
        error: 'SELF_PERMISSION_CHANGE_DENIED'
      });
    }

    // Update permissions
    user.permissions = permissions;
    await user.save();

    // Log activity
    try {
      const alumni = await Alumni.findOne({ userId: user._id });
      const alumniId = alumni ? alumni._id : null;

      await ActivityLog.create({
        alumniId: alumniId || user._id,
        userId: modifiedBy,
        action: 'permissions_updated',
        description: `Updated permissions for user ${user.email}`,
        details: `Custom permissions assigned to ${user.email}`,
        metadata: {
          targetUserId: user._id,
          targetUserEmail: user.email,
          permissions: permissions
        }
      });
    } catch (logError) {
      console.error('Error logging permission update:', logError);
    }

    res.json({
      success: true,
      message: 'User permissions updated successfully',
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        permissions: user.permissions
      }
    });
  } catch (error) {
    console.error('Update user permissions error:', error);
    res.status(500).json({
      message: 'Failed to update user permissions',
      error: error.message
    });
  }
});

module.exports = router;

