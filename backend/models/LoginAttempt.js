const mongoose = require('mongoose');

const loginAttemptSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
  },
  success: {
    type: Boolean,
    required: true,
  },
  ipAddress: {
    type: String,
    required: true,
  },
  userAgent: {
    type: String,
    required: true,
  },
  timestamp: {
    type: Date,
    default: Date.now,
  },
  failureReason: {
    type: String,
    required: false,
  }
});

module.exports = mongoose.model('LoginAttempt', loginAttemptSchema);