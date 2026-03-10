const mongoose = require('mongoose');

// Generic record-level lock model.
// This lets us implement simple 2PL-style exclusive locks at the application level.
// A lock is uniquely identified by (resourceType, resourceId).

const lockSchema = new mongoose.Schema({
  resourceType: {
    type: String,
    required: true,
    trim: true,
  },
  resourceId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
  },
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  acquiredAt: {
    type: Date,
    default: Date.now,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  lastHeartbeat: {
    type: Date,
    default: Date.now,
  },
});

// Only one lock per resource at a time.
lockSchema.index({ resourceType: 1, resourceId: 1 }, { unique: true });

module.exports = mongoose.model('Lock', lockSchema);


