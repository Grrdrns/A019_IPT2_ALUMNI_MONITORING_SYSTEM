const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema({
  alumniId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Alumni',
    required: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  action: {
    type: String,
    enum: [
      'profile_updated',
      'job_applied',
      'event_registered',
      'event_attended',
      'job_posted',
      'login',
      'logout',
      'password_changed',
      'contact_updated',
      'employment_updated',
      'document_approved',
      'document_blocked',
      'document_deleted',
      'account_archived',
      'account_unarchived',
      'role_changed'
    ],
    required: true,
  },
  description: {
    type: String,
    required: true,
  },
  details: {
    type: String,
    default: '',
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  ipAddress: String,
  userAgent: String,
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

// create index for efficient querying
activityLogSchema.index({ alumniId: 1, timestamp: -1 });
activityLogSchema.index({ action: 1, timestamp: -1 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
