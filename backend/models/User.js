const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
  },
  password: {
    type: String,
    required: true,
  },
  firstName: {
    type: String,
    default: null,
  },
  lastName: {
    type: String,
    default: null,
  },
  middleInitial: {
    type: String,
    default: null,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  lastLoginAt: {
    type: Date,
  },
  roles: {
    type: [String],
    default: ['alumni'],
    enum: ['alumni', 'admin', 'moderator', 'aru', 'course-coordinator', 'acc'],
  },
  role: {
    type: String,
    enum: ['aru', 'acc', 'alumni', 'admin', 'course-coordinator'], // Standardized: aru, acc, alumni (keeping old for migration)
    default: 'alumni',
  },
  permissions: {
    type: [String],
    default: function() {
      // Permissions are now managed by AccessControl
      // This field is kept for backward compatibility and can store permission strings
      // AccessControl checks are done at the middleware level
      const rolePermissions = {
        'aru': ['manage_users', 'manage_roles', 'view_all_alumni', 'manage_documents', 'manage_courses', 'view_analytics'],
        'acc': ['view_assigned_alumni', 'edit_assigned_alumni', 'manage_documents'],
        'alumni': ['view_own_profile', 'edit_own_profile', 'request_documents'],
        'admin': ['manage_users', 'manage_roles', 'view_all_alumni', 'manage_documents', 'manage_courses', 'view_analytics'],
        'course-coordinator': ['view_assigned_alumni', 'edit_assigned_alumni', 'manage_documents']
      };
      return rolePermissions[this.role] || [];
    }
  },
  roleModifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  roleModifiedAt: {
    type: Date,
    default: null,
  },
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    default: null,
  },
  courses: {
    type: [mongoose.Schema.Types.ObjectId],
    ref: 'Course',
    default: [],
  },
  resetPasswordToken: {
    type: String,
    default: null,
  },
  resetPasswordExpires: {
    type: Date,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  requirePasswordChange: {
    type: Boolean,
    default: false,
  },
  firstLoginCompleted: {
    type: Boolean,
    default: false,
  },
  notificationsMuted: {
    type: Boolean,
    default: false,
  },
  removedAt: {
    type: Date,
    default: null,
  },
  removedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
});

// hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    // If role changed, sync roles array and update permissions
    if (this.isModified('role')) {
      // Sync roles array with role field
      this.roles = [this.role];
      
      // Update permissions based on new role only if permissions haven't been customized
      // If permissions array contains custom format (resource.action), preserve them
      // Otherwise, set default role-based permissions
      const hasCustomPermissions = this.permissions && this.permissions.some(perm => 
        typeof perm === 'string' && perm.includes('.')
      );
      
      if (!hasCustomPermissions) {
        // Permissions are managed by AccessControl at middleware level
        // This is for backward compatibility only
        const rolePermissions = {
          'aru': ['manage_users', 'manage_roles', 'view_all_alumni', 'manage_documents', 'manage_courses', 'view_analytics'],
          'acc': ['view_assigned_alumni', 'edit_assigned_alumni', 'manage_documents'],
          'alumni': ['view_own_profile', 'edit_own_profile', 'request_documents'],
          'admin': ['manage_users', 'manage_roles', 'view_all_alumni', 'manage_documents', 'manage_courses', 'view_analytics'],
          'course-coordinator': ['view_assigned_alumni', 'edit_assigned_alumni', 'manage_documents']
        };
        this.permissions = rolePermissions[this.role] || [];
      }
      this.roleModifiedAt = new Date();
    }
    return next();
  }

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// compare password method
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// generate password reset token
userSchema.methods.generatePasswordResetToken = function () {
  const resetToken = crypto.randomBytes(32).toString('hex');

  // hash the token and set to resetPasswordToken field
  this.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');

  // set expire time (1 hour from now)
  this.resetPasswordExpires = Date.now() + 60 * 60 * 1000;

  return resetToken;
};

// clear password reset token
userSchema.methods.clearPasswordResetToken = function () {
  this.resetPasswordToken = undefined;
  this.resetPasswordExpires = undefined;
};

module.exports = mongoose.model('User', userSchema);
